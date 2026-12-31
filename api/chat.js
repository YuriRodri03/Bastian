// api/chat.js
// Endpoint serverless na Vercel para o modo Chat Silencioso (texto 24/7) do Bastian.
// Mantém a GEMINI_API_KEY protegida no servidor e exige usuário autenticado no Supabase.
import { createClient } from '@supabase/supabase-js';

const DEFAULT_MODEL = 'gemini-3.5-flash-lite';
const FALLBACK_MODELS = ['gemini-3.5-flash-lite', 'gemini-helium', 'gemini-4-hydrogen'];
const TIMEOUT_MS = 28000;
const MAX_TURNS = 24;

export const parseGeminiCandidate = (data) => {
  const candidate = data?.candidates?.[0];
  const modelContent = candidate?.content || null;
  const parts = Array.isArray(modelContent?.parts) ? modelContent.parts : [];

  const textParts = [];
  const functionCalls = [];

  parts.forEach((part, idx) => {
    if (typeof part?.text === 'string' && part.text.trim() && !part.thought) {
      textParts.push(part.text);
    }
    if (part?.functionCall?.name) {
      const rawId = typeof part.functionCall.id === 'string' && part.functionCall.id ? part.functionCall.id : null;
      const entry = {
        id: rawId || `call-${idx}`,
        name: part.functionCall.name,
        args: part.functionCall.args || {}
      };
      if (rawId) {
        entry.rawId = rawId;
      }
      functionCalls.push(entry);
    }
  });

  return {
    text: textParts.join('\n').trim(),
    functionCalls,
    modelContent
  };
};

export const formatGeminiError = (status, rawText = '', model = DEFAULT_MODEL) => {
  let apiMessage = '';
  let apiStatus = '';
  try {
    const parsed = JSON.parse(rawText);
    apiMessage = String(parsed?.error?.message || '').trim();
    apiStatus = String(parsed?.error?.status || '').trim();
  } catch {
    apiMessage = String(rawText || '').trim();
  }

  const lower = `${apiStatus} ${apiMessage}`.toLowerCase();

  if (status === 401 || lower.includes('api_key_invalid') || lower.includes('api key not valid')) {
    return 'A chave GEMINI_API_KEY configurada na Vercel é inválida. Verifique e faça um novo deploy.';
  }
  if (status === 403 || apiStatus === 'PERMISSION_DENIED') {
    return 'A chave GEMINI_API_KEY não tem permissão para acessar a Gemini API neste projeto.';
  }
  if (status === 404 || apiStatus === 'NOT_FOUND') {
    return `Modelo Gemini (${model}) indisponível na API. Configure GEMINI_CHAT_MODEL ou tente novamente.`;
  }

  const detalheCurto = apiMessage ? ` (${apiMessage.slice(0, 140)})` : '';
  return `Falha ao consultar o cérebro IA [HTTP ${status}]${detalheCurto}`;
};

const buildModelCandidates = (envModel) => {
  const configured = String(envModel || '').trim();
  const list = configured ? [configured, ...FALLBACK_MODELS] : [...FALLBACK_MODELS];
  return [...new Set(list.filter(Boolean))];
};

const requestGeminiModel = async ({ model, apiKey, payload }) => {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    return await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey
        },
        body: JSON.stringify(payload)
      }
    );
  } finally {
    clearTimeout(timer);
  }
};

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ status: 'erro', mensagem: 'Método não permitido. Use POST.' });
  }

  try {
    // 1. Autenticação via JWT do Supabase (impede uso não autenticado da chave Gemini)
    const authHeader = String(req.headers.authorization || '');
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
    if (!token) {
      return res.status(401).json({ status: 'erro', mensagem: 'Não autenticado.' });
    }

    const supabaseUrl = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL;
    const supabaseAnonKey =
      process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

    if (!supabaseUrl || !supabaseAnonKey) {
      return res.status(500).json({
        status: 'erro',
        mensagem: 'Variáveis do Supabase não configuradas no servidor.'
      });
    }

    const supabase = createClient(supabaseUrl, supabaseAnonKey, {
      auth: { persistSession: false, autoRefreshToken: false }
    });
    const { data: userData, error: authError } = await supabase.auth.getUser(token);
    if (authError || !userData?.user) {
      return res.status(401).json({ status: 'erro', mensagem: 'Sessão inválida ou expirada.' });
    }

    // 2. Valida chave Gemini no servidor
    const apiKey = String(process.env.GEMINI_API_KEY || '').trim();
    if (!apiKey) {
      return res.status(200).json({
        status: 'missing_api_key',
        mensagem:
          'Configure GEMINI_API_KEY nas Environment Variables da Vercel para ativar o cérebro IA por texto.'
      });
    }

    const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const rawContents = Array.isArray(body.contents) ? body.contents : [];
    const contents = rawContents.slice(-MAX_TURNS);
    const systemInstruction = String(body.systemInstruction || '').trim();
    const functionDeclarations = Array.isArray(body.functionDeclarations) ? body.functionDeclarations : [];

    if (contents.length === 0) {
      return res.status(400).json({ status: 'erro', mensagem: 'Nenhuma mensagem enviada.' });
    }

    // Valida tamanho total de imagens inlineData (máx. ~4MB base64 para proteger o limite serverless)
    let totalInlineChars = 0;
    for (const turn of contents) {
      for (const part of turn?.parts || []) {
        if (part?.inlineData?.data) {
          totalInlineChars += String(part.inlineData.data).length;
        }
      }
    }
    if (totalInlineChars > 4_000_000) {
      return res.status(413).json({
        status: 'erro',
        mensagem: 'Imagem muito grande. Envie uma imagem menor ou aguarde a compressão.'
      });
    }

    const payload = { contents };
    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    if (functionDeclarations.length > 0) {
      payload.tools = [{ functionDeclarations }];
    }

    const candidates = buildModelCandidates(process.env.GEMINI_CHAT_MODEL);
    let geminiRes = null;
    let activeModel = candidates[0];
    let lastErrText = '';

    for (let i = 0; i < candidates.length; i++) {
      activeModel = candidates[i];
      geminiRes = await requestGeminiModel({ model: activeModel, apiKey, payload });

      if (geminiRes.ok || geminiRes.status === 429) {
        break;
      }

      lastErrText = await geminiRes.text().catch(() => '');
      console.error(`[Bastian Chat API] Gemini erro (${activeModel}):`, geminiRes.status, lastErrText.slice(0, 400));

      // Apenas 404 (modelo indisponível/descontinuado) justifica tentar o próximo modelo de fallback
      if (geminiRes.status !== 404) {
        break;
      }
    }

    if (geminiRes.status === 429) {
      return res.status(200).json({
        status: 'rate_limit',
        mensagem: 'Limite temporário da API Gemini atingido. Tente novamente em instantes.'
      });
    }

    if (!geminiRes.ok) {
      return res.status(200).json({
        status: 'erro',
        mensagem: formatGeminiError(geminiRes.status, lastErrText, activeModel)
      });
    }

    const data = await geminiRes.json();
    const parsed = parseGeminiCandidate(data);

    return res.status(200).json({
      status: 'sucesso',
      model: activeModel,
      text: parsed.text,
      functionCalls: parsed.functionCalls,
      modelContent: parsed.modelContent
    });
  } catch (err) {
    console.error('[Bastian Chat API] Erro interno:', err);
    return res.status(500).json({
      status: 'erro',
      mensagem: err?.name === 'AbortError' ? 'Tempo esgotado aguardando resposta da IA.' : 'Erro interno no chat IA.'
    });
  }
}
