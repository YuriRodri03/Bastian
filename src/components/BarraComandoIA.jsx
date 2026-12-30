// src/components/BarraComandoIA.jsx
import React, { useState, useEffect, useRef } from 'react';
import { Activity, MessageSquare, Mic, Users, RefreshCw } from 'lucide-react';

import { useChatStore } from '../store/useChatStore';
import { limparMarkdown, limparConfirmacoesPendentes } from '../services/bastian/helpers';
import {
  MUTACOES,
  gerarRelatorioExecutivo,
  hidratarStoresSeNecessario,
  executarFerramenta
} from '../services/bastian/executiveTools';

const PROCESSING_TIMEOUT_MS = 25000; // se a IA não responder, volta a ouvir

export default function BarraComandoIA() {
  const [aiState, setAiState] = useState('idle');
  const aiStateRef = useRef('idle');

  const [isIntercomActive, setIsIntercomActive] = useState(false);
  const [ultimaMensagem, setUltimaMensagem] = useState(null);

  // Locutor identificado pela biometria vocal: { locutor: 'Yuri' | 'Visitante', confianca, pitchHz }
  const [speakerInfo, setSpeakerInfo] = useState(null);

  const liveConnectionRef = useRef(null);
  const audioManagerRef = useRef(null);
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

  const ligarSistema = async () => {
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

        try {
          if (MUTACOES.has(name) && ultimoLocutorRef.current === 'Visitante') {
            exibirMensagem('🔒 Comando bloqueado: voz não reconhecida como a do Yuri.');
            resposta = {
              status: 'erro',
              mensagem: 'Bloqueado: a última fala veio de uma voz externa. Peça ao Yuri para repetir o comando por voz.'
            };
          } else {
            resposta = await executarFerramenta(name, args, { exibirMensagem });
          }
        } catch (erro) {
          console.error('[Bastian] Erro ao executar ferramenta:', erro);
          exibirMensagem(`⚠️ ${erro.message || 'Falha ao processar comando'}`);
          resposta = { status: 'erro', mensagem: erro.message || 'Falha ao executar comando.' };
        }

        if (ativa()) liveConnectionRef.current?.enviarRespostaDeFuncao(id, name, resposta);
      };

      const conexao = new GeminiLiveConnection(aoReceberAudioDaIA, aoReceberTextoDaIA, aoReceberChamadaDeFuncao, {
        onInterrupted: () => {
          if (ativa()) audioManagerRef.current?.pararAudioAtual();
        },
        onToolCancelled: () => {
          if (ativa() && aiStateRef.current === 'processing') updateAiState('listening');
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

      await audio.inicializar(aoCaptarSom, aoDetectarSilencio, aoComecarFalar);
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

  const desligarSistema = () => {
    sessaoRef.current += 1;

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
    aiStateRef.current = 'idle';
    setAiState('idle');
    setUltimaMensagem(null);
  };

  const toggleIntercom = () => {
    if (isIntercomActive) desligarSistema();
    else ligarSistema();
  };

  useEffect(() => () => desligarSistema(), []); // eslint-disable-line react-hooks/exhaustive-deps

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
    if (!isIntercomActive) return 'border-slate-700/80 shadow-[0_0_15px_rgba(0,0,0,0.5)] bg-slate-900/90';
    switch (aiState) {
      case 'listening': return 'border-cyan-400 shadow-[0_0_30px_rgba(34,211,238,0.5)] bg-slate-900 scale-105';
      case 'processing': return 'border-amber-400 shadow-[0_0_30px_rgba(251,191,36,0.5)] bg-slate-900 animate-pulse';
      case 'speaking': return 'border-emerald-400 shadow-[0_0_40px_rgba(52,211,153,0.6)] bg-slate-900';
      default: return 'border-cyan-700/50 bg-slate-900';
    }
  };

  return (
    <div className="fixed bottom-6 right-4 sm:right-8 z-50 flex flex-col items-end gap-2.5 pointer-events-none">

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

      {/* BIOMETRIA VOCAL + RECALIBRAÇÃO */}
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
            onClick={handleRecalibrarVoz}
            title="Recalibrar minha assinatura de voz"
            className="text-[10px] font-bold text-slate-400 hover:text-white flex items-center gap-1 transition-colors"
          >
            <RefreshCw size={10} /> Calibrar
          </button>
        </div>
      )}

      {/* ORBE PRINCIPAL */}
      <div className="pointer-events-auto relative flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 transition-all duration-300">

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
          className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full flex items-center justify-center backdrop-blur-md border-2 z-20 cursor-pointer active:scale-95 transition-all duration-300 ${getCoreStyles()}`}
          title={!isIntercomActive ? 'Ativar Bastian' : 'Desativar Bastian'}
        >
          <div className={`w-3 h-3 sm:w-4 sm:h-4 rounded-full transition-colors duration-300 ${!isIntercomActive ? 'bg-slate-500' : aiState === 'processing' ? 'bg-amber-400 animate-ping' : aiState === 'speaking' ? 'bg-emerald-400 animate-bounce' : 'bg-cyan-400 animate-pulse shadow-[0_0_15px_rgba(34,211,238,0.8)]'}`}></div>
          {isIntercomActive && <div className="absolute w-1.5 h-1.5 bg-white/90 rounded-full shadow-[0_0_5px_rgba(255,255,255,1)]"></div>}
        </button>
      </div>
    </div>
  );
}