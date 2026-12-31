// src/services/bastian/textAiService.js
// Cérebro IA por texto do Bastian (Modo Silencioso 24/7).
// Usa /api/chat (Gemini com function calling) + as mesmas executiveTools da voz,
// com fallback automático para parseTextCommand caso esteja offline ou sem GEMINI_API_KEY na Vercel.

import { useAuthStore } from '../../store/useAuthStore';
import { BASTIAN_TOOL_DECLARATIONS, buildBastianSystemPrompt } from './toolSchemas';
import {
  executarFerramenta,
  gerarRelatorioExecutivo,
  hidratarStoresSeNecessario
} from './executiveTools';
import { parseTextCommand } from './textCommands';

const MAX_TOOL_ROUNDS = 4;

const chamarApiChat = async ({ contents, systemInstruction, accessToken, fetchImpl = fetch }) => {
  const res = await fetchImpl('/api/chat', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {})
    },
    body: JSON.stringify({
      contents,
      systemInstruction,
      functionDeclarations: BASTIAN_TOOL_DECLARATIONS
    })
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    return {
      status: 'erro',
      mensagem: data?.mensagem || `Erro HTTP ${res.status} ao consultar o chat IA.`
    };
  }
  return data || { status: 'erro', mensagem: 'Resposta inválida do servidor.' };
};

const tentarFallbackLocal = async (userText, onToolStatus) => {
  const cmd = parseTextCommand(userText);
  if (!cmd) return null;

  let ultimaMsg = '';
  const resultado = await executarFerramenta(cmd.toolName, cmd.args, {
    exibirMensagem: (msg) => {
      ultimaMsg = msg;
      onToolStatus?.({ name: cmd.toolName, label: msg });
    }
  });

  const texto =
    resultado?.status === 'erro'
      ? resultado.mensagem || 'Não foi possível executar o comando.'
      : ultimaMsg || cmd.label || 'Comando executado!';

  return {
    status: 'sucesso',
    text: texto,
    executedTools: [{ name: cmd.toolName, status: resultado?.status || 'sucesso', summary: ultimaMsg || cmd.label }],
    mode: 'local_fallback'
  };
};

/**
 * Converte o histórico simples de UI ({ role: 'user'|'assistant', text, status? }) para o formato Gemini `contents`.
 * Ignora avisos de erro do sistema para não poluir turnos futuros e garante alternância válida de papéis.
 */
export const buildGeminiHistory = (messages = []) => {
  const valid = (messages || [])
    .filter((m) => {
      if (!m || typeof m.text !== 'string' || !m.text.trim()) return false;
      if (m.role !== 'user' && m.status && m.status !== 'sucesso') return false;
      return true;
    })
    .slice(-14);

  const normalized = [];
  for (const m of valid) {
    const role = m.role === 'user' ? 'user' : 'model';
    if (normalized.length === 0 && role !== 'user') continue;
    if (normalized.length > 0 && normalized[normalized.length - 1].role === role) {
      normalized[normalized.length - 1].parts.push({ text: m.text });
    } else {
      normalized.push({ role, parts: [{ text: m.text }] });
    }
  }
  return normalized;
};

const DEFAULT_IMAGE_PROMPT =
  'Analise esta imagem. Se for comprovante PIX, nota fiscal, recibo ou boleto, extraia os dados (valor, descrição, data, categoria e status) e registre no Financeiro usando registrar_dado. Caso contrário, explique e me ajude de forma executiva.';

/**
 * Envia uma mensagem do usuário (texto e/ou imagem) ao cérebro IA por texto do Bastian,
 * executa ferramentas localmente em loop quando a IA pedir e retorna a resposta final + log das ações.
 */
export const enviarMensagemTextoBastian = async (
  userText,
  { history = [], image = null, onToolStatus, fetchImpl = fetch } = {}
) => {
  const textoLimpo = String(userText || '').trim();
  const temImagem = Boolean(image?.base64);

  if (!textoLimpo && !temImagem) {
    return { status: 'erro', text: 'Digite uma mensagem ou anexe uma imagem para o Bastian.', executedTools: [] };
  }

  await hidratarStoresSeNecessario();

  const agora = new Date();
  const fusoLocal = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const horaLocal = agora.toLocaleString('pt-BR');
  const dataIsoHoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(
    agora.getDate()
  ).padStart(2, '0')}`;

  const systemInstruction = buildBastianSystemPrompt({
    horaLocal,
    dataIsoHoje,
    fusoLocal,
    contextoDoSistema: JSON.stringify(gerarRelatorioExecutivo(), null, 2),
    modo: 'texto'
  });

  const accessToken = useAuthStore.getState().session?.access_token || '';
  const userParts = [];
  if (temImagem) {
    userParts.push({
      inlineData: {
        mimeType: image.mimeType || 'image/jpeg',
        data: image.base64
      }
    });
  }
  userParts.push({ text: textoLimpo || DEFAULT_IMAGE_PROMPT });

  const priorHistory = buildGeminiHistory(history);
  // Evita dois turnos 'user' consecutivos caso a última resposta da IA tenha falhado e sido filtrada
  const contents = [...priorHistory];
  if (contents.length > 0 && contents[contents.length - 1].role === 'user') {
    contents[contents.length - 1] = {
      role: 'user',
      parts: [...contents[contents.length - 1].parts, ...userParts]
    };
  } else {
    contents.push({ role: 'user', parts: userParts });
  }
  const executedTools = [];

  try {
    for (let round = 0; round < MAX_TOOL_ROUNDS; round++) {
      const resposta = await chamarApiChat({ contents, systemInstruction, accessToken, fetchImpl });

      if (resposta.status === 'missing_api_key' || resposta.status === 'erro' || resposta.status === 'rate_limit') {
        // Se for um atalho direto sem imagem (ex.: "despesa 30 uber", "foco 50", "briefing"), executa localmente!
        if (round === 0 && !temImagem) {
          const fallback = await tentarFallbackLocal(textoLimpo, onToolStatus);
          if (fallback) return fallback;
        }
        return {
          status: resposta.status,
          text: resposta.mensagem || 'Não consegui falar com o servidor IA agora.',
          executedTools
        };
      }

      const calls = Array.isArray(resposta.functionCalls) ? resposta.functionCalls : [];

      if (calls.length === 0) {
        return {
          status: 'sucesso',
          text: resposta.text || 'Pronto, senhor. Tudo atualizado.',
          executedTools,
          mode: 'gemini'
        };
      }

      // Registra o turno do modelo (com as chamadas de ferramenta e thoughtSignature intactos) antes das respostas
      if (resposta.modelContent) {
        contents.push(resposta.modelContent);
      } else {
        contents.push({
          role: 'model',
          parts: calls.map((c) => ({ functionCall: { name: c.name, args: c.args || {} } }))
        });
      }

      // Executa cada ferramenta nos stores locais / Supabase / Stage
      const responseParts = [];
      for (const call of calls) {
        let lastLabel = '';
        let toolResult;
        try {
          onToolStatus?.({ name: call.name, label: `Executando ${call.name}...` });
          toolResult = await executarFerramenta(call.name, call.args || {}, {
            exibirMensagem: (msg) => {
              lastLabel = msg;
              onToolStatus?.({ name: call.name, label: msg });
            }
          });
        } catch (err) {
          toolResult = { status: 'erro', mensagem: err?.message || 'Falha ao executar ferramenta.' };
        }

        const safeObj =
          toolResult && typeof toolResult === 'object' && !Array.isArray(toolResult)
            ? toolResult
            : { result: toolResult };

        executedTools.push({
          name: call.name,
          status: safeObj.status || 'sucesso',
          summary: lastLabel || call.name
        });

        const functionResponse = {
          name: call.name,
          response: safeObj
        };
        if (call.rawId) {
          functionResponse.id = call.rawId;
        }
        responseParts.push({ functionResponse });
      }

      contents.push({ role: 'user', parts: responseParts });
    }

    return {
      status: 'sucesso',
      text: 'Ações concluídas, senhor. Confira os dados atualizados no sistema.',
      executedTools,
      mode: 'gemini'
    };
  } catch (err) {
    console.error('[Bastian Text AI] Erro de comunicação:', err);
    const fallback = await tentarFallbackLocal(textoLimpo, onToolStatus);
    if (fallback) return fallback;
    return {
      status: 'erro',
      text: 'Sem conexão com o cérebro IA agora. Você ainda pode usar atalhos diretos como "despesa 30 almoço", "foco 25" ou "briefing".',
      executedTools
    };
  }
};
