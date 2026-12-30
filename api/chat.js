// api/chat.js
// Endpoint serverless na Vercel para o modo Chat Silencioso (texto 24/7) do Bastian.
// Mantém a GEMINI_API_KEY protegida no servidor e exige usuário autenticado no Supabase.
import { createClient } from '@supabase/supabase-js';

const DEFAULT_MODEL = 'gemini-2.5-flash';
const TIMEOUT_MS = 28000;
const MAX_TURNS = 24;

export const parseGeminiCandidate = (data) => {
  const candidate = data?.candidates?.[0];
  const modelContent = candidate?.content || null;
  const parts = Array.isArray(modelContent?.parts) ? modelContent.parts : [];

  const textParts = [];
  const functionCalls = [];

  parts.forEach((part, idx) => {
    if (typeof part?.text === 'string' && part.text.trim()) {
      textParts.push(part.text);
    }
    if (part?.functionCall?.name) {
      functionCalls.push({
        id: part.functionCall.id || `call-${idx}`,
        name: part.functionCall.name,
        args: part.functionCall.args || {}
      });
    }
  });

  return {
    text: textParts.join('\n').trim(),
    functionCalls,
    modelContent
  };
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
    const apiKey = process.env.GEMINI_API_KEY;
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

    const model = process.env.GEMINI_CHAT_MODEL || DEFAULT_MODEL;
    const payload = {
      contents,
      generationConfig: {
        temperature: 0.35
      }
    };

    if (systemInstruction) {
      payload.systemInstruction = { parts: [{ text: systemInstruction }] };
    }
    if (functionDeclarations.length > 0) {
      payload.tools = [{ functionDeclarations }];
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    let geminiRes;
    try {
      geminiRes = await fetch(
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

    if (geminiRes.status === 429) {
      return res.status(200).json({
        status: 'rate_limit',
        mensagem: 'Limite temporário da API Gemini atingido. Tente novamente em instantes.'
      });
    }

    if (!geminiRes.ok) {
      const errText = await geminiRes.text().catch(() => '');
      console.error('[Bastian Chat API] Gemini erro:', geminiRes.status, errText.slice(0, 400));
      return res.status(200).json({
        status: 'erro',
        mensagem: 'Falha ao consultar o cérebro IA neste momento.'
      });
    }

    const data = await geminiRes.json();
    const parsed = parseGeminiCandidate(data);

    return res.status(200).json({
      status: 'sucesso',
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
