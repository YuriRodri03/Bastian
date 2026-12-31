// src/services/liveAiService.js
import { supabase } from '../lib/supabase';
import { BASTIAN_TOOL_DECLARATIONS, buildBastianSystemPrompt } from './bastian/toolSchemas';

// Modelo estável atual da Gemini Live API (v1beta).
// Pode ser sobrescrito via VITE_GEMINI_LIVE_MODEL.
const ENV_MODEL = (import.meta.env.VITE_GEMINI_LIVE_MODEL || '').trim();
const DEFAULT_V1BETA_MODEL = 'models/gemini-live-1';
const LEGACY_V1ALPHA_MODEL = 'models/gemini-2.5-flash-native-audio-latest';

// Tokens efêmeros só funcionam neste endpoint "Constrained" (ver docs: ephemeral tokens)
const WS_BASE = 'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage';

const CONNECT_TIMEOUT_MS = 10000;
const MAX_RECONEXOES = 3;
const TRANSCRICAO_DEBOUNCE_MS = 700;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// A chave real fica só no servidor (Edge Function); o navegador recebe um token de uso único e curta duração
const obterTokenEfemero = async () => {
  const { data, error } = await supabase.functions.invoke('gemini-live-token');
  if (error || !data?.token) throw new Error('Não foi possível obter o token da Gemini Live.');
  // Edge function atualizada retorna apiVersion='v1beta' e recommendedModel='models/gemini-live-1'.
  // Se o projeto ainda estiver rodando a versão anterior (v1alpha), mantém compatibilidade sem downtime.
  const apiVersion = data.apiVersion || 'v1alpha';
  const model =
    ENV_MODEL ||
    data.recommendedModel ||
    (apiVersion === 'v1beta' ? DEFAULT_V1BETA_MODEL : LEGACY_V1ALPHA_MODEL);
  return { token: data.token, apiVersion, model };
};

const montarConexaoLive = async () => {
  try {
    const { token, apiVersion, model } = await obterTokenEfemero();
    return {
      url: `${WS_BASE}.${apiVersion}.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`,
      apiVersion,
      model
    };
  } catch (erro) {
    // Atalho só para desenvolvimento local. Remova VITE_GEMINI_API_KEY do ambiente de produção:
    // qualquer variável VITE_* pode ir parar no bundle público.
    const chaveDev = import.meta.env.DEV ? import.meta.env.VITE_GEMINI_API_KEY : null;
    if (!chaveDev) throw erro;
    console.warn('[Bastian Core] Usando chave direta (somente desenvolvimento).');
    return {
      url: `${WS_BASE}.v1beta.GenerativeService.BidiGenerateContent?key=${chaveDev}`,
      apiVersion: 'v1beta',
      model: ENV_MODEL || DEFAULT_V1BETA_MODEL
    };
  }
};

export class GeminiLiveConnection {
  /**
   * @param {(base64: string) => void} onAudioChunk
   * @param {(texto: string) => void} onTextChunk  recebe falas completas (transcrição agrupada)
   * @param {(call: {id, name, args}) => void} onFunctionCall
   * @param {{ onInterrupted?: () => void, onClose?: (info: {codigo: number, motivo: string}) => void }} [opcoes]
   */
  constructor(onAudioChunk, onTextChunk, onFunctionCall, opcoes = {}) {
    this.onAudioChunk = onAudioChunk;
    this.onTextChunk = onTextChunk;
    this.onFunctionCall = onFunctionCall;
    this.onInterrupted = opcoes.onInterrupted;
    this.onClose = opcoes.onClose; // só dispara em queda inesperada que não deu para recuperar
    this.onToolCancelled = opcoes.onToolCancelled; // o servidor cancelou uma chamada de ferramenta em andamento
    this.chamadasCanceladas = new Set(); // ids que não devem mais receber resposta

    this.ws = null;
    this.activeModel = ENV_MODEL || DEFAULT_V1BETA_MODEL;
    this.activeApiVersion = 'v1beta';
    this.contexto = ''; // string ou função que devolve o snapshot atual do sistema
    this.encerradoPorMim = false;
    this.reconectando = false;
    this.sessionHandle = null; // permite retomar a sessão depois que a conexão cai
    this.tentativas = 0;
    this.bufferTranscricao = '';
    this.timerTranscricao = null;
    this.resolverSetup = null;
    this.decoder = new TextDecoder();
  }

  /* ------------------------------ Conexão ------------------------------ */

  async conectar(contextoDoSistema = '') {
    this.contexto = contextoDoSistema;
    this.encerradoPorMim = false;
    this.tentativas = 0;
    await this.abrirSocket();
    return true;
  }

  async abrirSocket() {
    const { url, apiVersion, model } = await montarConexaoLive();
    this.activeApiVersion = apiVersion;
    this.activeModel = model;

    await new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      ws.binaryType = 'arraybuffer'; // decodificação síncrona: Blob.text() é assíncrono e embaralhava a ordem do áudio
      this.ws = ws;

      let pronto = false;
      const timer = setTimeout(() => {
        if (pronto) return;
        reject(new Error('Tempo esgotado ao conectar com a Gemini Live.'));
        ws.close();
      }, CONNECT_TIMEOUT_MS);

      // Só considera conectado quando o servidor confirma o setup (antes resolvia já no "open")
      this.resolverSetup = () => {
        pronto = true;
        clearTimeout(timer);
        console.log(`[Bastian Core] Sessão pronta (${this.activeApiVersion} · ${this.activeModel}).`);
        resolve();
      };

      ws.onopen = () => this.enviarConfiguracaoInicial();

      ws.onmessage = (evento) => {
        if (ws !== this.ws || this.encerradoPorMim) return;
        this.processarResposta(evento.data);
      };

      ws.onerror = (erro) => {
        console.error('[Bastian Core] Erro no WebSocket:', erro);
        if (!pronto) {
          clearTimeout(timer);
          reject(new Error('Falha na conexão com a Gemini Live.'));
        }
      };

      ws.onclose = (ev) => {
        clearTimeout(timer);
        console.log(`[Bastian Core] Conexão encerrada (código ${ev.code}${ev.reason ? `: ${ev.reason}` : ''}).`);
        if (!pronto) {
          reject(new Error(`Conexão recusada (código ${ev.code}${ev.reason ? `: ${ev.reason}` : ''}).`));
        }
        this.aoFechar(ev, ws);
      };
    });
  }

  // Queda inesperada: tenta retomar a sessão com o handle; se não der, avisa quem está usando
  async aoFechar(ev, ws) {
    if (ws !== this.ws || this.encerradoPorMim || this.reconectando) return;

    this.descarregarTranscricao();
    this.reconectando = true;
    try {
      while (this.sessionHandle && !this.encerradoPorMim && this.tentativas < MAX_RECONEXOES) {
        this.tentativas += 1;
        await sleep(500 * this.tentativas);
        if (this.encerradoPorMim) return;
        try {
          await this.abrirSocket();
          this.tentativas = 0;
          console.log('[Bastian Core] Sessão retomada.');
          return;
        } catch (erro) {
          console.error(`[Bastian Core] Reconexão ${this.tentativas}/${MAX_RECONEXOES} falhou:`, erro);
        }
      }
    } finally {
      this.reconectando = false;
    }

    if (!this.encerradoPorMim) this.seguro(this.onClose, { codigo: ev.code, motivo: ev.reason || '' });
  }

  desconectar() {
    this.encerradoPorMim = true;
    clearTimeout(this.timerTranscricao);
    this.bufferTranscricao = '';
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
  }

  /* ------------------------------ Envio ------------------------------- */

  enviar(objeto) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(objeto));
      return true;
    }
    return false;
  }

  enviarConfiguracaoInicial() {
    const fusoLocal = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const agora = new Date();
    const horaLocal = agora.toLocaleString('pt-BR');
    const dataIsoHoje = `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;

    // Se foi passada uma função, o snapshot é refeito a cada (re)conexão e não fica velho
    const contextoDoSistema = typeof this.contexto === 'function' ? this.contexto() : this.contexto;
    const voiceName = this.activeModel.includes('gemini-live-1') ? 'Fola' : 'Charon';

    const setupMensagem = {
      setup: {
        model: this.activeModel,

        systemInstruction: {
          parts: [
            {
              text: buildBastianSystemPrompt({
                horaLocal,
                dataIsoHoje,
                fusoLocal,
                contextoDoSistema,
                modo: 'voz'
              })
            }
          ]
        },

        tools: [
          // Google Search nativo do stream Live
          { googleSearch: {} },
          {
            functionDeclarations: BASTIAN_TOOL_DECLARATIONS
          }
        ],

        generationConfig: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: { prebuiltVoiceConfig: { voiceName } }
          }
        },

        // Transcrição do que o Bastian fala: alimenta o balão de texto e a memória do chat
        outputAudioTranscription: {},

        // Sem compressão, sessões só de áudio têm duração limitada; esta janela deslizante evita o corte
        contextWindowCompression: { slidingWindow: {} },

        // Recebe handles para retomar a sessão se a conexão cair (ou for reciclada pelo servidor)
        sessionResumption: this.sessionHandle ? { handle: this.sessionHandle } : {}
      }
    };

    this.enviar(setupMensagem);
  }

  enviarAudioVoz(base64Audio) {
    // "mediaChunks" está obsoleto na API; o campo atual é "audio"
    this.enviar({ realtimeInput: { audio: { mimeType: 'audio/pcm;rate=16000', data: base64Audio } } });
  }

  enviarFrameVideo(base64Jpeg, mimeType = 'image/jpeg') {
    if (!base64Jpeg) return false;
    return this.enviar({ realtimeInput: { video: { mimeType, data: base64Jpeg } } });
  }

  enviarComandoSilencioso(texto) {
    this.enviar({
      clientContent: { turns: [{ role: 'user', parts: [{ text: texto }] }], turnComplete: true }
    });
  }

  forcarResposta() {
    this.enviar({ clientContent: { turnComplete: true } });
  }

  interromperGeracao() {
    this.enviar({ clientContent: { turns: [{ role: 'user', parts: [] }], turnComplete: true } });
  }

  enviarRespostaDeFuncao(idChamada, nomeFuncao, resultadoObj) {
    // Chamada cancelada pelo servidor (o turno foi interrompido): responder agora seria ignorado ou gerar erro
    if (this.chamadasCanceladas.delete(idChamada)) {
      console.log('[Bastian Core] Resposta descartada: a chamada foi cancelada pelo servidor.', nomeFuncao);
      return;
    }
    const safeResponse =
      resultadoObj && typeof resultadoObj === 'object' && !Array.isArray(resultadoObj)
        ? resultadoObj
        : { result: resultadoObj };

    this.enviar({
      toolResponse: {
        functionResponses: [{ id: idChamada, name: nomeFuncao, response: safeResponse }]
      }
    });
  }

  /* ----------------------------- Recepção ------------------------------ */

  // Executa um callback sem deixar uma exceção (ou promise rejeitada) derrubar o resto do processamento
  seguro(fn, ...args) {
    try {
      const retorno = fn?.(...args);
      if (retorno && typeof retorno.catch === 'function') retorno.catch((e) => console.error('[Bastian Core] Erro em callback:', e));
    } catch (e) {
      console.error('[Bastian Core] Erro em callback:', e);
    }
  }

  // A transcrição chega em pedaços e fora de ordem em relação aos outros eventos:
  // junta tudo e entrega uma fala completa depois de uma pequena pausa
  agendarDescarga(ms = TRANSCRICAO_DEBOUNCE_MS) {
    clearTimeout(this.timerTranscricao);
    this.timerTranscricao = setTimeout(() => this.descarregarTranscricao(), ms);
  }

  descarregarTranscricao() {
    clearTimeout(this.timerTranscricao);
    const texto = this.bufferTranscricao.trim();
    this.bufferTranscricao = '';
    if (texto) this.seguro(this.onTextChunk, texto);
  }

  processarResposta(dados) {
    let texto;
    if (typeof dados === 'string') texto = dados;
    else if (dados instanceof ArrayBuffer) texto = this.decoder.decode(dados);
    else return;

    let resposta;
    try {
      resposta = JSON.parse(texto);
    } catch (e) {
      console.error('[Bastian Core] Pacote não é JSON válido:', e);
      return;
    }

    if (resposta.error) {
      console.error('[Bastian Core] Erro retornado pela API:', resposta.error);
      return;
    }

    if (resposta.setupComplete) this.resolverSetup?.();

    const upd = resposta.sessionResumptionUpdate;
    if (upd?.resumable && upd.newHandle) this.sessionHandle = upd.newHandle;

    if (resposta.goAway) {
      console.warn('[Bastian Core] Servidor vai encerrar a conexão em breve:', resposta.goAway.timeLeft);
    }

    const conteudo = resposta.serverContent;
    if (conteudo) {
      // O usuário falou por cima: descarta o que ainda estava tocando
      if (conteudo.interrupted) {
        this.descarregarTranscricao();
        this.seguro(this.onInterrupted);
      }

      (conteudo.modelTurn?.parts || []).forEach((parte) => {
        if (parte.inlineData?.data) this.seguro(this.onAudioChunk, parte.inlineData.data);
        if (parte.text && !parte.thought) this.seguro(this.onTextChunk, parte.text);
        if (parte.functionCall) this.seguro(this.onFunctionCall, parte.functionCall);
      });

      if (conteudo.outputTranscription?.text) {
        this.bufferTranscricao += conteudo.outputTranscription.text;
        this.agendarDescarga();
      }

      if (conteudo.turnComplete) this.agendarDescarga(300);
    }

    if (Array.isArray(resposta.toolCall?.functionCalls)) {
      resposta.toolCall.functionCalls.forEach((fnCall) => {
        console.log('[Bastian Core] ToolCall recebida:', fnCall.name);
        this.seguro(this.onFunctionCall, fnCall);
      });
    }

    if (resposta.toolCallCancellation) {
      const ids = resposta.toolCallCancellation.ids || [];
      console.warn(`[Bastian Core] ${ids.length} chamada(s) cancelada(s) pelo servidor: ${ids.join(', ')}`);
      ids.forEach((id) => this.chamadasCanceladas.add(id));
      this.seguro(this.onToolCancelled, ids);
    }
  }
}