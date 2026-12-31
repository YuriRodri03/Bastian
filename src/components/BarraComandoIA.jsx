// src/components/BarraComandoIA.jsx
import React, { useState, useEffect, useRef } from 'react';
import {
  Activity,
  MessageSquare,
  Mic,
  Users,
  RefreshCw,
  Camera,
  Monitor,
  X,
  Radio,
  Wrench
} from 'lucide-react';

import { useChatStore } from '../store/useChatStore';
import { limparMarkdown, limparConfirmacoesPendentes } from '../services/bastian/helpers';
import {
  MUTACOES,
  gerarRelatorioExecutivo,
  hidratarStoresSeNecessario,
  executarFerramenta
} from '../services/bastian/executiveTools';
import { captureVideoFrameBase64 } from '../utils/imageUtils';
import { WakeWordListener, isWakeWordSupported } from '../services/wakeWordService';
import { playHudActivate } from '../services/hudAudio';

const PROCESSING_TIMEOUT_MS = 25000; // se a IA não responder, volta a ouvir
const VISION_FRAME_INTERVAL_MS = 2000;
const WAKEWORD_STORAGE_KEY = 'bastian:wakeword_enabled';

const TOOL_TELEMETRY_LABELS = {
  pesquisar_internet: 'Consultando fontes na web...',
  gerar_briefing_dia: 'Compilando Briefing Executivo...',
  gerar_revisao_semanal: 'Compilando Revisão Semanal...',
  consultar_dados: 'Analisando base de dados...',
  registrar_dado: 'Gravando registro no sistema...',
  alterar_dado: 'Atualizando registro...',
  controlar_sistema: 'Executando controle de interface...',
  memorizar_fato: 'Gravando memória de longo prazo...',
  esquecer_fato: 'Atualizando memória...',
  gerenciar_ficha_treino: 'Ajustando ficha de treino...',
  gerenciar_habito: 'Atualizando hábito diário...',
  executar_protocolo: 'Executando protocolo J.A.R.V.I.S....',
  simular_cenario: 'Rodando simulação preditiva...',
  abrir_app_pc: 'Abrindo aplicativo no computador...',
  controlar_pc_midia: 'Controlando mídia/sistema do PC...',
  gerenciar_clipboard: 'Acessando área de transferência...'
};

const readWakeWordPref = () => {
  try {
    return localStorage.getItem(WAKEWORD_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
};

export default function BarraComandoIA() {
  const [aiState, setAiState] = useState('idle');
  const aiStateRef = useRef('idle');

  const [isIntercomActive, setIsIntercomActive] = useState(false);
  const [ultimaMensagem, setUltimaMensagem] = useState(null);
  const [visionMode, setVisionMode] = useState(null); // null | 'camera' | 'screen'

  // Telemetria ao vivo da ferramenta em execução
  const [activeTool, setActiveTool] = useState(null); // { name, label } | null

  // Medidor de amplitude em tempo real (microfone + voz da IA)
  const [audioMeter, setAudioMeter] = useState({
    level: 0,
    bars: [0.15, 0.2, 0.25, 0.2, 0.15],
    source: 'mic'
  });

  // Wake Word local ("Ei Bastian") em standby
  const wakeSupported = isWakeWordSupported();
  const [wakeEnabled, setWakeEnabled] = useState(() => wakeSupported && readWakeWordPref());
  const [wakeStatus, setWakeStatus] = useState('off'); // 'off' | 'standby' | 'triggered'

  // Locutor identificado pela biometria vocal: { locutor: 'Yuri' | 'Visitante', confianca, pitchHz }
  const [speakerInfo, setSpeakerInfo] = useState(null);

  const liveConnectionRef = useRef(null);
  const audioManagerRef = useRef(null);
  const wakeListenerRef = useRef(null);
  const visionStreamRef = useRef(null);
  const visionVideoRef = useRef(null);
  const visionIntervalRef = useRef(null);
  const speakingTimeoutRef = useRef(null);
  const mensagemTimeoutRef = useRef(null);
  const processingTimeoutRef = useRef(null);
  const saudacaoTimeoutRef = useRef(null);
  const hasGreetedRef = useRef(false);
  const sessaoRef = useRef(0); // invalida callbacks e inicializações de sessões já encerradas
  const ultimoLocutorRef = useRef(null);

  const updateAiState = (newState) => {
    aiStateRef.current = newState;
    setAiState(newState);

    // Se a IA decidir não responder (ex.: conversa paralela), não fica "processando" para sempre
    clearTimeout(processingTimeoutRef.current);
    if (newState === 'processing') {
      processingTimeoutRef.current = setTimeout(() => {
        if (aiStateRef.current === 'processing') updateAiState('listening');
      }, PROCESSING_TIMEOUT_MS);
    }
  };

  useEffect(() => {
    useChatStore.getState().fetchMemoria?.();
  }, []);

  const exibirMensagem = (texto) => {
    setUltimaMensagem(texto);
    clearTimeout(mensagemTimeoutRef.current);
    mensagemTimeoutRef.current = setTimeout(() => setUltimaMensagem(null), 8000);
  };

  const obterSaudacaoTemporal = () => {
    const hora = new Date().getHours();
    if (hora >= 5 && hora < 12) return 'Bom dia';
    if (hora >= 12 && hora < 18) return 'Boa tarde';
    return 'Boa noite';
  };

  const handleRecalibrarVoz = () => {
    if (audioManagerRef.current?.resetarPerfilVocal) {
      audioManagerRef.current.resetarPerfilVocal();
      setSpeakerInfo(null);
      ultimoLocutorRef.current = null;
      exibirMensagem('🎙️ Perfil resetado! Fale uma frase normalmente para calibrar sua voz.');
    }
  };

  const toggleWakeWord = () => {
    if (!wakeSupported) {
      exibirMensagem('⚠️ Modo "Ei Bastian" não é suportado neste navegador.');
      return;
    }
    setWakeEnabled((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(WAKEWORD_STORAGE_KEY, next ? '1' : '0');
      } catch {
        /* storage indisponível */
      }
      exibirMensagem(
        next
          ? '👂 Standby "Ei Bastian" ativado (escuta local sem gastar API).'
          : '🔇 Standby "Ei Bastian" desativado.'
      );
      return next;
    });
  };

  const ligarSistema = async () => {
    playHudActivate();
    // Pausa o listener local antes de abrir o microfone da Gemini Live
    wakeListenerRef.current?.stop();

    const sessao = ++sessaoRef.current;
    const ativa = () => sessaoRef.current === sessao;

    updateAiState('starting');
    setIsIntercomActive(true);

    try {
      const [, { GeminiLiveConnection }, { GerenciadorDeAudio }] = await Promise.all([
        hidratarStoresSeNecessario(),
        import('../services/liveAiService'),
        import('../services/audioManager')
      ]);
      if (!ativa()) return;

      const audio = new GerenciadorDeAudio();
      audioManagerRef.current = audio;

      const aoCaptarSom = (base64Pcm) => {
        if (ativa()) liveConnectionRef.current?.enviarAudioVoz(base64Pcm);
      };

      const aoAtualizarNivelAudio = (meter) => {
        if (ativa()) {
          setAudioMeter(meter);
          window.dispatchEvent(new CustomEvent('bastian:audio-meter', { detail: meter }));
        }
      };

      // Silêncio detectado + biometria vocal (Yuri vs. Visitante)
      const aoDetectarSilencio = (analiseLocutor) => {
        if (!ativa() || !liveConnectionRef.current || aiStateRef.current !== 'listening') return;

        ultimoLocutorRef.current = analiseLocutor?.locutor ?? null;

        if (analiseLocutor) {
          setSpeakerInfo(analiseLocutor);
          if (analiseLocutor.recemCalibrado) {
            exibirMensagem(`🎙️ Biometria vocal do Yuri calibrada (${analiseLocutor.pitchHz} Hz)`);
          }
        }

        if (analiseLocutor?.locutor === 'Visitante') {
          exibirMensagem(`👥 Voz externa detectada (${analiseLocutor.confianca}% similaridade)`);
          liveConnectionRef.current.enviarComandoSilencioso(
            `[AVISO DO SENSOR ACÚSTICO: A fala anterior partiu de uma VOZ EXTERNA/VISITANTE (timbre ${analiseLocutor.pitchHz}Hz vs perfil do Yuri ${analiseLocutor.perfilPitchHz}Hz). Se a pessoa estiver falando com você, responda cordialmente como a um convidado do Yuri. O sistema BLOQUEIA registrar, alterar ou apagar dados por voz externa; apenas consultas e pesquisas funcionam. Se for conversa paralela que não é com você, ignore.]`
          );
        } else {
          liveConnectionRef.current.forcarResposta();
        }

        updateAiState('processing');
      };

      const aoComecarFalar = () => {
        if (!ativa()) return;
        if (aiStateRef.current === 'speaking') {
          audioManagerRef.current?.pararAudioAtual();
          liveConnectionRef.current?.interromperGeracao();
        }
        if (aiStateRef.current !== 'processing') updateAiState('listening');
      };

      const aoReceberAudioDaIA = (base64Audio) => {
        if (!ativa()) return;
        updateAiState('speaking');
        audioManagerRef.current?.tocarAudio(base64Audio);
        clearTimeout(speakingTimeoutRef.current);
        speakingTimeoutRef.current = setTimeout(() => {
          if (aiStateRef.current === 'speaking') updateAiState('listening');
        }, 1500);
      };

      const aoReceberTextoDaIA = (textoBruto) => {
        if (!ativa()) return;
        const textoLimpo = limparMarkdown(textoBruto);
        if (/^(Complying|Prioritizing|I've|I will|I am|Thinking|Understood|Processing)/i.test(textoLimpo)) return;
        if (textoLimpo.length > 0) {
          exibirMensagem(textoLimpo);
          useChatStore.getState().adicionarMemoria?.(textoLimpo);
        }
      };

      // Roteador: toda chamada recebe exatamente UMA resposta (sucesso ou erro)
      const aoReceberChamadaDeFuncao = async (info) => {
        if (!ativa()) return;
        updateAiState('processing');
        const { id, name } = info;
        const args = info.args || {};
        let resposta;

        setActiveTool({
          name,
          label: TOOL_TELEMETRY_LABELS[name] || `Executando ${name}...`
        });

        try {
          if (MUTACOES.has(name) && ultimoLocutorRef.current === 'Visitante') {
            exibirMensagem('🔒 Comando bloqueado: voz não reconhecida como a do Yuri.');
            resposta = {
              status: 'erro',
              mensagem: 'Bloqueado: a última fala veio de uma voz externa. Peça ao Yuri para repetir o comando por voz.'
            };
          } else {
            resposta = await executarFerramenta(name, args, {
              exibirMensagem: (msg) => {
                exibirMensagem(msg);
                if (ativa()) setActiveTool({ name, label: msg });
              }
            });
          }
        } catch (erro) {
          console.error('[Bastian] Erro ao executar ferramenta:', erro);
          exibirMensagem(`⚠️ ${erro.message || 'Falha ao processar comando'}`);
          resposta = { status: 'erro', mensagem: erro.message || 'Falha ao executar comando.' };
        } finally {
          if (ativa()) setActiveTool(null);
        }

        if (ativa()) liveConnectionRef.current?.enviarRespostaDeFuncao(id, name, resposta);
      };

      const conexao = new GeminiLiveConnection(aoReceberAudioDaIA, aoReceberTextoDaIA, aoReceberChamadaDeFuncao, {
        onInterrupted: () => {
          if (ativa()) audioManagerRef.current?.pararAudioAtual();
        },
        onToolCancelled: () => {
          if (ativa()) {
            setActiveTool(null);
            if (aiStateRef.current === 'processing') updateAiState('listening');
          }
        },
        onClose: () => {
          if (!ativa()) return;
          desligarSistema();
          exibirMensagem('⚠️ A conexão com a IA caiu. Toque no orbe para reativar.');
        }
      });
      liveConnectionRef.current = conexao;
      await conexao.conectar(() => JSON.stringify(gerarRelatorioExecutivo(), null, 2));
      if (!ativa()) return;

      await audio.inicializar(aoCaptarSom, aoDetectarSilencio, aoComecarFalar, aoAtualizarNivelAudio);
      if (!ativa()) {
        audio.parar();
        return;
      }

      const saudacao = obterSaudacaoTemporal();
      saudacaoTimeoutRef.current = setTimeout(() => {
        if (!ativa() || !liveConnectionRef.current) return;
        if (!hasGreetedRef.current) {
          liveConnectionRef.current.enviarComandoSilencioso(
            `Responda apenas com esta frase exata: "${saudacao}, senhor. Como posso ajudar?"`
          );
          hasGreetedRef.current = true;
        } else {
          liveConnectionRef.current.enviarComandoSilencioso("Responda apenas com a frase: 'Pois não?'");
        }
      }, 1000);

      updateAiState('listening');
    } catch (erro) {
      if (!ativa()) return;
      console.error('[Bastian] Erro crítico ao ligar sistema:', erro);
      desligarSistema();
      exibirMensagem('⚠️ Não foi possível ativar o Bastian. Verifique a conexão e a permissão do microfone.');
    }
  };

  // Gerencia o listener de Wake Word ("Ei Bastian") quando o intercom está desligado
  useEffect(() => {
    if (!wakeSupported || !wakeEnabled || isIntercomActive) {
      wakeListenerRef.current?.stop();
      setWakeStatus('off');
      return undefined;
    }

    if (!wakeListenerRef.current) {
      wakeListenerRef.current = new WakeWordListener();
    }

    const timer = setTimeout(() => {
      wakeListenerRef.current?.start({
        onStatusChange: (st) => setWakeStatus(st),
        onWake: () => {
          exibirMensagem('🎙️ "Ei Bastian" detectado — ativando intercom...');
          ligarSistema();
        },
        onError: (msg) => {
          setWakeEnabled(false);
          try {
            localStorage.setItem(WAKEWORD_STORAGE_KEY, '0');
          } catch {
            /* ignora */
          }
          exibirMensagem(`⚠️ ${msg}`);
        }
      });
    }, 450);

    return () => {
      clearTimeout(timer);
      wakeListenerRef.current?.stop();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wakeEnabled, isIntercomActive, wakeSupported]);

  // Permite que o Modo HUD, Janela PiP ou Deep Links (?voice=1) ativem/alternem o orbe de voz
  useEffect(() => {
    const onStartVoice = () => {
      if (!isIntercomActive) ligarSistema();
    };
    const onToggleVoice = () => {
      if (isIntercomActive) desligarSistema();
      else ligarSistema();
    };
    window.addEventListener('bastian:start-voice', onStartVoice);
    window.addEventListener('bastian:toggle-voice', onToggleVoice);
    return () => {
      window.removeEventListener('bastian:start-voice', onStartVoice);
      window.removeEventListener('bastian:toggle-voice', onToggleVoice);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isIntercomActive]);

  const pararVisao = () => {
    clearInterval(visionIntervalRef.current);
    visionIntervalRef.current = null;
    if (visionStreamRef.current) {
      visionStreamRef.current.getTracks().forEach((t) => t.stop());
      visionStreamRef.current = null;
    }
    if (visionVideoRef.current) {
      visionVideoRef.current.srcObject = null;
    }
    setVisionMode(null);
  };

  const toggleVisao = async (modo) => {
    if (visionMode === modo) {
      pararVisao();
      exibirMensagem(modo === 'camera' ? '📷 Câmera desativada.' : '🖥️ Compartilhamento de tela encerrado.');
      return;
    }

    pararVisao();

    if (!navigator.mediaDevices) {
      exibirMensagem('⚠️ Captura de vídeo não suportada neste navegador.');
      return;
    }

    try {
      const stream =
        modo === 'camera'
          ? await navigator.mediaDevices.getUserMedia({
              video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } },
              audio: false
            })
          : await navigator.mediaDevices.getDisplayMedia({
              video: { frameRate: { ideal: 2, max: 5 } },
              audio: false
            });

      visionStreamRef.current = stream;
      const [track] = stream.getVideoTracks();
      if (track) {
        track.onended = () => pararVisao();
      }

      setVisionMode(modo);
      exibirMensagem(
        modo === 'camera'
          ? '📷 Visão ativa: Bastian está enxergando pela câmera.'
          : '🖥️ Visão ativa: Bastian está vendo sua tela.'
      );
    } catch (err) {
      console.warn('[Bastian Visão] Captura cancelada ou negada:', err);
      pararVisao();
    }
  };

  useEffect(() => {
    if (!visionMode || !visionStreamRef.current) return undefined;
    const videoEl = visionVideoRef.current;
    if (!videoEl) return undefined;

    videoEl.srcObject = visionStreamRef.current;
    videoEl.play?.().catch(() => {});

    const enviarFrameAtual = () => {
      const frame = captureVideoFrameBase64(visionVideoRef.current);
      if (frame) liveConnectionRef.current?.enviarFrameVideo(frame);
    };

    const onLoaded = () => enviarFrameAtual();
    videoEl.addEventListener('loadeddata', onLoaded);
    visionIntervalRef.current = setInterval(enviarFrameAtual, VISION_FRAME_INTERVAL_MS);

    return () => {
      videoEl.removeEventListener('loadeddata', onLoaded);
      clearInterval(visionIntervalRef.current);
      visionIntervalRef.current = null;
    };
  }, [visionMode]);

  const desligarSistema = () => {
    sessaoRef.current += 1;

    pararVisao();
    if (audioManagerRef.current) { audioManagerRef.current.parar(); audioManagerRef.current = null; }
    if (liveConnectionRef.current) { liveConnectionRef.current.desconectar(); liveConnectionRef.current = null; }

    clearTimeout(speakingTimeoutRef.current);
    clearTimeout(processingTimeoutRef.current);
    clearTimeout(saudacaoTimeoutRef.current);
    clearTimeout(mensagemTimeoutRef.current);
    limparConfirmacoesPendentes();
    ultimoLocutorRef.current = null;

    setIsIntercomActive(false);
    setSpeakerInfo(null);
    setActiveTool(null);
    setAudioMeter({ level: 0, bars: [0.15, 0.2, 0.25, 0.2, 0.15], source: 'mic' });
    aiStateRef.current = 'idle';
    setAiState('idle');
    setUltimaMensagem(null);
  };

  const toggleIntercom = () => {
    if (isIntercomActive) desligarSistema();
    else ligarSistema();
  };

  useEffect(
    () => () => {
      wakeListenerRef.current?.stop();
      desligarSistema();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const getRingColorClass = () => {
    if (!isIntercomActive) return 'text-slate-600/40 drop-shadow-none';
    switch (aiState) {
      case 'listening': return 'text-cyan-400 drop-shadow-[0_0_15px_rgba(34,211,238,0.8)]';
      case 'processing': return 'text-amber-400 drop-shadow-[0_0_15px_rgba(251,191,36,0.8)]';
      case 'speaking': return 'text-emerald-400 drop-shadow-[0_0_15px_rgba(52,211,153,0.8)]';
      default: return 'text-cyan-700/60';
    }
  };

  const getCoreStyles = () => {
    if (!isIntercomActive) {
      return wakeStatus === 'standby'
        ? 'border-cyan-500/50 shadow-[0_0_20px_rgba(34,211,238,0.22)] bg-slate-900/90'
        : 'border-slate-700/80 shadow-[0_0_15px_rgba(0,0,0,0.5)] bg-slate-900/90';
    }
    switch (aiState) {
      case 'listening': return 'border-cyan-400 shadow-[0_0_30px_rgba(34,211,238,0.5)] bg-slate-900';
      case 'processing': return 'border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.5)] bg-slate-900 animate-pulse';
      case 'speaking': return 'border-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.6)] bg-slate-900';
      default: return 'border-cyan-700/50 bg-slate-900';
    }
  };

  const supportsScreenShare =
    typeof navigator !== 'undefined' && typeof navigator.mediaDevices?.getDisplayMedia === 'function';

  const haloScale = isIntercomActive ? 1 + Math.min(0.32, audioMeter.level * 0.35) : 1;
  const barColorClass =
    aiState === 'speaking' || audioMeter.source === 'ai'
      ? 'bg-emerald-400'
      : aiState === 'processing'
        ? 'bg-amber-400'
        : 'bg-cyan-400';

  return (
    <div className="fixed bottom-20 md:bottom-6 right-4 sm:right-8 z-50 flex flex-col items-end gap-2.5 pointer-events-none">

      {/* TELEMETRIA AO VIVO DE EXECUÇÃO DE FERRAMENTAS */}
      {isIntercomActive && activeTool && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto flex items-center gap-2 bg-slate-950/95 border border-amber-400/40 px-3 py-1.5 rounded-full shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <Wrench size={12} className="text-amber-400 animate-spin shrink-0" />
          <span className="text-[11px] font-mono font-semibold text-amber-200 max-w-[240px] truncate">
            {activeTool.label}
          </span>
        </div>
      )}

      {/* MINI PREVIEW DE VISÃO AO VIVO (CÂMERA / TELA) */}
      {isIntercomActive && visionMode && (
        <div className="pointer-events-auto relative w-40 h-24 rounded-2xl overflow-hidden border border-cyan-400/50 bg-black shadow-2xl animate-in fade-in zoom-in-95 duration-150">
          <video
            ref={visionVideoRef}
            autoPlay
            playsInline
            muted
            className="w-full h-full object-cover"
          />
          <div className="absolute top-1.5 left-1.5 flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-black/70 text-[9px] font-bold uppercase tracking-wider text-cyan-300">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse" />
            {visionMode === 'camera' ? 'Câmera' : 'Tela'}
          </div>
          <button
            type="button"
            onClick={pararVisao}
            aria-label="Desativar visão ao vivo"
            className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-slate-200 hover:text-rose-400"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {/* BALÃO DE FALA E FEEDBACK DA IA */}
      {ultimaMensagem && (
        <div
          role="status"
          aria-live="polite"
          className="pointer-events-auto max-w-[280px] sm:max-w-xs bg-slate-900/95 backdrop-blur-md border border-slate-700 p-3.5 rounded-2xl rounded-br-sm shadow-2xl animate-in fade-in slide-in-from-bottom-5"
        >
          <div className="flex items-start gap-3">
            <div className={`mt-0.5 w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${aiState === 'speaking' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-cyan-500/20 text-cyan-400'}`}>
              {aiState === 'speaking' ? <Activity size={12} /> : <MessageSquare size={12} />}
            </div>
            <p className="text-sm text-slate-200 leading-relaxed font-medium">{ultimaMensagem}</p>
          </div>
        </div>
      )}

      {/* CONTROLE STANDBY "EI BASTIAN" (QUANDO ORBE ESTÁ DESLIGADO) */}
      {!isIntercomActive && wakeSupported && (
        <button
          type="button"
          onClick={toggleWakeWord}
          title={
            wakeEnabled
              ? 'Standby "Ei Bastian" ligado — diga "Ei Bastian" para ativar por voz'
              : 'Ativar modo standby por voz ("Ei Bastian")'
          }
          aria-pressed={wakeEnabled}
          className={`pointer-events-auto flex items-center gap-1.5 px-2.5 py-1 rounded-full border backdrop-blur-md text-[10px] font-bold tracking-wide shadow-lg transition-all ${
            wakeEnabled
              ? 'bg-cyan-500/15 border-cyan-500/40 text-cyan-300'
              : 'bg-slate-900/80 border-white/10 text-slate-400 hover:text-slate-200'
          }`}
        >
          <Radio size={11} className={wakeStatus === 'standby' ? 'text-cyan-400 animate-pulse' : ''} />
          <span>{wakeEnabled ? 'Ei Bastian: ON' : 'Ei Bastian'}</span>
        </button>
      )}

      {/* BIOMETRIA VOCAL + VISÃO AO VIVO + RECALIBRAÇÃO */}
      {isIntercomActive && (
        <div className="pointer-events-auto flex items-center gap-1.5 bg-slate-900/90 backdrop-blur-md border border-white/10 px-2.5 py-1 rounded-full shadow-lg animate-in fade-in duration-200">
          {speakerInfo ? (
            <span className={`flex items-center gap-1 text-[10px] font-bold tracking-wide ${speakerInfo.locutor === 'Yuri' ? 'text-cyan-300' : 'text-amber-300'}`}>
              {speakerInfo.locutor === 'Yuri' ? <Mic size={11} className="text-cyan-400" /> : <Users size={11} className="text-amber-400" />}
              {speakerInfo.locutor} ({speakerInfo.inconclusivo && !speakerInfo.confianca ? '?' : `${speakerInfo.confianca}%`})
            </span>
          ) : (
            <span className="flex items-center gap-1 text-[10px] font-medium text-slate-400">
              <Mic size={11} className="text-cyan-400 animate-pulse" /> Escuta Biométrica
            </span>
          )}

          <div className="w-px h-3 bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={() => toggleVisao('camera')}
            title={visionMode === 'camera' ? 'Desligar câmera' : 'Mostrar câmera ao Bastian'}
            aria-label={visionMode === 'camera' ? 'Desligar câmera' : 'Mostrar câmera ao Bastian'}
            className={`p-1 rounded-full transition-colors ${
              visionMode === 'camera' ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-cyan-300'
            }`}
          >
            <Camera size={11} />
          </button>

          {supportsScreenShare && (
            <button
              type="button"
              onClick={() => toggleVisao('screen')}
              title={visionMode === 'screen' ? 'Parar compartilhamento de tela' : 'Compartilhar tela com o Bastian'}
              aria-label={visionMode === 'screen' ? 'Parar compartilhamento de tela' : 'Compartilhar tela com o Bastian'}
              className={`p-1 rounded-full transition-colors ${
                visionMode === 'screen' ? 'bg-cyan-500/25 text-cyan-300' : 'text-slate-400 hover:text-cyan-300'
              }`}
            >
              <Monitor size={11} />
            </button>
          )}

          <div className="w-px h-3 bg-white/10 mx-0.5" />

          <button
            type="button"
            onClick={handleRecalibrarVoz}
            title="Recalibrar minha assinatura de voz"
            className="text-[10px] font-bold text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
          >
            <RefreshCw size={10} /> Calibrar
          </button>
        </div>
      )}

      {/* ORBE PRINCIPAL REATIVO AO ÁUDIO */}
      <div className="pointer-events-auto relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 transition-all duration-300">

        {/* Halo reativo à amplitude real da voz */}
        {isIntercomActive && (
          <div
            className={`absolute inset-1 rounded-full pointer-events-none transition-transform duration-75 ${
              aiState === 'speaking'
                ? 'bg-emerald-400/20'
                : aiState === 'processing'
                  ? 'bg-amber-400/20'
                  : 'bg-cyan-400/20'
            } blur-md`}
            style={{ transform: `scale(${haloScale})` }}
          />
        )}

        {isIntercomActive && (
          <div className="absolute inset-0 pointer-events-none">
            <div className={`absolute inset-[-10%] border border-transparent border-t-current border-r-current rounded-full transition-colors duration-500 opacity-50 ${getRingColorClass()} ${aiState === 'processing' ? 'animate-[spin_1s_linear_infinite]' : 'animate-[spin_4s_linear_infinite]'}`}></div>
            <div className={`absolute inset-[5%] border-2 border-transparent border-b-current border-l-current rounded-full transition-colors duration-500 ${getRingColorClass()} ${aiState === 'processing' ? 'animate-[spin_1.5s_linear_reverse_infinite]' : 'animate-[spin_5s_linear_reverse_infinite]'}`}></div>
          </div>
        )}

        <button
          type="button"
          onClick={toggleIntercom}
          aria-pressed={isIntercomActive}
          aria-label={isIntercomActive ? 'Desativar Bastian' : 'Ativar Bastian'}
          className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center backdrop-blur-md border-2 z-20 cursor-pointer active:scale-95 transition-all duration-200 ${getCoreStyles()}`}
          title={!isIntercomActive ? 'Ativar Bastian' : 'Desativar Bastian'}
        >
          {!isIntercomActive ? (
            <div className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full transition-colors duration-300 ${wakeStatus === 'standby' ? 'bg-cyan-400/70 animate-pulse' : 'bg-slate-500'}`} />
          ) : (
            <div className="flex items-center justify-center gap-[3px] h-6">
              {(audioMeter.bars || [0.2, 0.3, 0.4, 0.3, 0.2]).map((val, idx) => {
                const alturaPx = Math.max(5, Math.min(22, Math.round(5 + val * 18)));
                return (
                  <span
                    key={idx}
                    className={`w-[3px] rounded-full transition-all duration-75 ${barColorClass}`}
                    style={{ height: `${alturaPx}px` }}
                  />
                );
              })}
            </div>
          )}
        </button>
      </div>
    </div>
  );
}