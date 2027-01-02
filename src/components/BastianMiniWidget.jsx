// src/components/BastianMiniWidget.jsx
// Mini-Janela flutuante minimalista do Bastian Desktop (?mode=mini).
// Aparece automaticamente ao minimizar o Bastian:
// - Modo Compacto (344x124): Pomodoro ao vivo + Play/Pause/Reset + 3 ações (Perguntar, Ver Tela, Mídia).
// - Modo Expandido (460x470): Perguntar à IA, Analisar Tela (xcap), Ler Clipboard (Ctrl+C) e Copiar Resposta.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  Check,
  ChevronDown,
  ClipboardPaste,
  Copy,
  Loader2,
  Maximize2,
  Pause,
  Play,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  X
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '../store/useAuthStore';
import {
  computePomodoroTimeLeft,
  formatPomodoroTime,
  parsePomodoroDurationInput
} from '../store/usePomodoroStore';
import { enviarMensagemTextoBastian } from '../services/bastian/textAiService';
import { parseTextCommand } from '../services/bastian/textCommands';
import { executarFerramenta } from '../services/bastian/executiveTools';
import {
  captureDesktopScreen,
  controlPcMedia,
  getDesktopPomodoroState,
  hideMiniWindow,
  isDesktopApp,
  openDesktopExternalUrl,
  readDesktopClipboard,
  sendDesktopPomodoroControl,
  setMiniWindowSize,
  showMainDesktopWindow,
  subscribeDesktopPomodoroState,
  subscribeMiniActions,
  writeDesktopClipboard
} from '../services/desktopBridge';
import { playHudActivate, playHudConfirm } from '../services/hudAudio';
import MarkdownMessage from './MarkdownMessage';

const COMPACT_SIZE = { w: 344, h: 124 };
const EXPANDED_SIZE = { w: 460, h: 470 };

const CLIPBOARD_ACTIONS = [
  { id: 'resumir', label: 'Resumir', prefix: 'Resuma de forma direta o texto abaixo:' },
  { id: 'traduzir', label: 'Traduzir', prefix: 'Traduza naturalmente para português (ou inglês se já estiver em português):' },
  { id: 'explicar', label: 'Explicar', prefix: 'Explique ou ajude a corrigir o conteúdo abaixo:' }
];

export default function BastianMiniWidget() {
  const user = useAuthStore((s) => s.user);
  const inputRef = useRef(null);
  const syncTickSentForRef = useRef(null);

  const [expanded, setExpanded] = useState(false);
  const [pomodoro, setPomodoro] = useState({
    timeLeft: 25 * 60,
    isRunning: false,
    targetEndTime: null,
    pomodoroMode: 'foco',
    focusTag: 'Geral'
  });
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [isEditingTime, setIsEditingTime] = useState(false);
  const [editMins, setEditMins] = useState('25');
  const [editSecs, setEditSecs] = useState('00');

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [clipboardText, setClipboardText] = useState('');
  const [screenshot, setScreenshot] = useState(null);
  const [answer, setAnswer] = useState('');
  const [copiedAnswer, setCopiedAnswer] = useState(false);
  const [history, setHistory] = useState([]);

  const desktopNative = isDesktopApp();

  // Fundo 100% transparente para o widget flutuar limpo sobre o Windows
  useEffect(() => {
    const prevHtmlBg = document.documentElement.style.background;
    const prevBodyBg = document.body.style.background;
    document.documentElement.style.background = 'transparent';
    document.body.style.background = 'transparent';
    return () => {
      document.documentElement.style.background = prevHtmlBg;
      document.body.style.background = prevBodyBg;
    };
  }, []);

  // Sincroniza estado inicial e em tempo real do Pomodoro vindo da janela principal
  useEffect(() => {
    const applyState = (st) => {
      if (st && typeof st.timeLeft === 'number') {
        setPomodoro(st);
        setNowMs(Date.now());
      }
    };
    getDesktopPomodoroState().then(applyState);
    if (desktopNative) {
      sendDesktopPomodoroControl('request_sync').catch(() => {});
    }
    return subscribeDesktopPomodoroState(applyState);
  }, [desktopNative]);

  // Mantém a contagem fluindo 100% ao vivo via targetEndTime mesmo quando a janela principal está minimizada
  useEffect(() => {
    if (!pomodoro.isRunning || !Number.isFinite(pomodoro.targetEndTime)) {
      syncTickSentForRef.current = null;
      return undefined;
    }

    const updateClock = () => {
      const now = Date.now();
      setNowMs(now);
      const remaining = computePomodoroTimeLeft(pomodoro, now);
      if (remaining <= 0 && syncTickSentForRef.current !== pomodoro.targetEndTime) {
        syncTickSentForRef.current = pomodoro.targetEndTime;
        if (desktopNative) {
          sendDesktopPomodoroControl('sync_tick').catch(() => {});
        }
      }
    };

    updateClock();
    const id = setInterval(updateClock, 250);
    return () => clearInterval(id);
  }, [pomodoro, desktopNative]);

  const applyExpanded = useCallback(
    async (nextExpanded) => {
      setExpanded(nextExpanded);
      if (desktopNative) {
        const size = nextExpanded ? EXPANDED_SIZE : COMPACT_SIZE;
        await setMiniWindowSize(size.w, size.h).catch(() => {});
      }
      if (nextExpanded) {
        setTimeout(() => inputRef.current?.focus(), 60);
      }
    },
    [desktopNative]
  );

  const handleReadClipboard = useCallback(async () => {
    await applyExpanded(true);
    try {
      const text = await readDesktopClipboard();
      if (!text || !text.trim()) {
        toast('Nada copiado no momento (use Ctrl+C antes).', { icon: '📋' });
        return;
      }
      setClipboardText(text.trim());
      playHudActivate();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível ler o Clipboard.');
    }
  }, [applyExpanded]);

  const handleCaptureScreen = useCallback(async () => {
    if (!desktopNative) {
      toast.error('Captura de tela disponível no Bastian Desktop.');
      return;
    }
    try {
      setStatusText('Capturando tela...');
      const snap = await captureDesktopScreen();
      setScreenshot(snap);
      setStatusText('');
      await applyExpanded(true);
      playHudActivate();
    } catch (err) {
      setStatusText('');
      toast.error(err?.message || 'Não foi possível capturar a tela.');
    }
  }, [applyExpanded, desktopNative]);

  // Escuta eventos vindos do Rust (minimizar -> compact, Alt+Espaço -> expand, Ctrl+Alt+S -> screen)
  useEffect(() => {
    return subscribeMiniActions((action) => {
      if (desktopNative) {
        sendDesktopPomodoroControl('request_sync').catch(() => {});
      }
      if (action === 'compact') {
        setExpanded(false);
      } else if (action === 'expand') {
        applyExpanded(true);
      } else if (action === 'screen') {
        handleCaptureScreen();
      } else if (action === 'clipboard') {
        handleReadClipboard();
      }
    });
  }, [desktopNative, applyExpanded, handleCaptureScreen, handleReadClipboard]);

  // Esc cancela edição do tempo, recolhe para modo compacto (se expandido) ou oculta a mini-janela
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (isEditingTime) setIsEditingTime(false);
        else if (expanded) applyExpanded(false);
        else hideMiniWindow().catch(() => {});
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditingTime, expanded, applyExpanded]);

  const handlePomodoroControl = async (action) => {
    try {
      await sendDesktopPomodoroControl(action);
      playHudActivate();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível controlar o Pomodoro.');
    }
  };

  const handleStartEditTime = async () => {
    const currentSeconds = computePomodoroTimeLeft(pomodoro, Date.now());
    if (pomodoro.isRunning && desktopNative) {
      await sendDesktopPomodoroControl('toggle').catch(() => {});
    }
    setEditMins(String(Math.floor(currentSeconds / 60)).padStart(2, '0'));
    setEditSecs(String(currentSeconds % 60).padStart(2, '0'));
    setIsEditingTime(true);
  };

  const handleSaveEditedTime = async () => {
    const totalSeconds = parsePomodoroDurationInput(editMins, editSecs);
    setIsEditingTime(false);
    setPomodoro((prev) => ({
      ...prev,
      timeLeft: totalSeconds,
      isRunning: false,
      targetEndTime: null
    }));
    if (desktopNative) {
      try {
        await sendDesktopPomodoroControl(`set_duration:${totalSeconds}`);
        playHudActivate();
      } catch (err) {
        toast.error(err?.message || 'Não foi possível atualizar o tempo do Pomodoro.');
      }
    }
  };

  const handleMediaToggle = async () => {
    try {
      const res = await controlPcMedia('play_pause');
      toast.success(res.label, { duration: 1200 });
    } catch (err) {
      toast.error(err?.message || 'Erro no controle de mídia.');
    }
  };

  const runPrompt = useCallback(
    async (rawText, { attachedClipboard = clipboardText, attachedImage = screenshot } = {}) => {
      const trimmed = String(rawText || '').trim();
      if (!trimmed && !attachedImage && !attachedClipboard) return;

      if (!attachedImage && /^g\s+.+/i.test(trimmed)) {
        await openDesktopExternalUrl(
          `https://www.google.com/search?q=${encodeURIComponent(trimmed.slice(2).trim())}`
        );
        setQuery('');
        playHudConfirm();
        return;
      }
      if (!attachedImage && /^yt\s+.+/i.test(trimmed)) {
        await openDesktopExternalUrl(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(trimmed.slice(3).trim())}`
        );
        setQuery('');
        playHudConfirm();
        return;
      }

      if (!attachedImage && !attachedClipboard) {
        const localCmd = parseTextCommand(trimmed);
        if (
          localCmd &&
          (localCmd.toolName === 'abrir_app_pc' || localCmd.toolName === 'controlar_pc_midia')
        ) {
          setLoading(true);
          try {
            let msg = '';
            const res = await executarFerramenta(localCmd.toolName, localCmd.args, {
              exibirMensagem: (m) => {
                msg = m;
              }
            });
            setAnswer(res?.status === 'erro' ? res.mensagem : msg || localCmd.label);
            setQuery('');
          } finally {
            setLoading(false);
          }
          return;
        }
      }

      const finalPrompt = attachedClipboard
        ? `${trimmed || 'Analise este conteúdo copiado do computador:'}\n\n---\n${attachedClipboard.slice(0, 6000)}`
        : trimmed || 'Analise o que está na minha tela agora e me ajude de forma direta.';

      setLoading(true);
      setStatusText(attachedImage ? 'Analisando sua tela...' : 'Bastian pensando...');
      try {
        const res = await enviarMensagemTextoBastian(finalPrompt, {
          history,
          image: attachedImage
            ? { base64: attachedImage.base64, mimeType: attachedImage.mimeType }
            : null,
          onToolStatus: (st) => {
            if (st?.label) setStatusText(st.label);
          }
        });
        const replyText = res?.text || 'Pronto!';
        setAnswer(replyText);
        setHistory((prev) =>
          [
            ...prev,
            { role: 'user', text: trimmed || '[Tela / Clipboard]' },
            { role: 'assistant', text: replyText, status: res?.status || 'sucesso' }
          ].slice(-6)
        );
        setQuery('');
        setClipboardText('');
        setScreenshot(null);
        playHudConfirm();
      } catch (err) {
        setAnswer(`⚠️ ${err?.message || 'Erro ao falar com o Bastian.'}`);
      } finally {
        setLoading(false);
        setStatusText('');
      }
    },
    [clipboardText, screenshot, history]
  );

  const handleCopyAnswer = async () => {
    if (!answer) return;
    try {
      await writeDesktopClipboard(answer);
      setCopiedAnswer(true);
      toast.success('Copiado! Cole com Ctrl+V.', { duration: 1500 });
      setTimeout(() => setCopiedAnswer(false), 1600);
    } catch {
      toast.error('Não foi possível copiar.');
    }
  };

  const modeLabel =
    pomodoro.pomodoroMode === 'foco'
      ? pomodoro.isRunning
        ? `FOCO · ${pomodoro.focusTag || 'Geral'}`
        : 'FOCO'
      : 'PAUSA';

  return (
    <div className="min-h-screen w-full p-1.5 bg-transparent select-none flex flex-col">
      <div className="w-full rounded-2xl bg-[#070b14]/95 backdrop-blur-2xl border border-cyan-500/40 shadow-[0_16px_44px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col flex-1">
        {/* Barra superior arrastável */}
        <div
          data-tauri-drag-region
          className="px-3 py-1.5 border-b border-white/10 bg-slate-950/80 flex items-center justify-between gap-2 cursor-move"
        >
          <div className="flex items-center gap-2 pointer-events-none min-w-0">
            <span
              className={`w-2 h-2 rounded-full shrink-0 ${
                pomodoro.isRunning
                  ? 'bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse'
                  : 'bg-cyan-400 shadow-[0_0_8px_#22d3ee]'
              }`}
            />
            <span className="text-[10px] font-mono font-bold tracking-widest uppercase text-cyan-300 truncate">
              Bastian · {modeLabel}
            </span>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {expanded && (
              <button
                type="button"
                onClick={() => applyExpanded(false)}
                title="Voltar para mini-barra"
                className="p-1 rounded-md hover:bg-white/10 text-slate-400 hover:text-white transition-colors"
              >
                <ChevronDown className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => showMainDesktopWindow().catch(() => {})}
              title="Voltar para o Bastian completo"
              className="p-1 rounded-md hover:bg-cyan-500/20 text-slate-300 hover:text-cyan-200 transition-colors"
            >
              <Maximize2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => hideMiniWindow().catch(() => {})}
              title="Ocultar mini-janela"
              className="p-1 rounded-md hover:bg-rose-500/20 text-slate-400 hover:text-rose-300 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Faixa principal: Pomodoro ao vivo + 3 botões diretos */}
        <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-slate-900/50">
          <div className="flex items-center gap-2 min-w-0">
            {isEditingTime ? (
              <div
                className="flex items-center gap-1 select-text"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget)) {
                    handleSaveEditedTime();
                  }
                }}
              >
                <input
                  autoFocus
                  type="text"
                  inputMode="numeric"
                  aria-label="Minutos do Pomodoro"
                  maxLength={3}
                  value={editMins}
                  onChange={(e) => setEditMins(e.target.value.replace(/\D/g, ''))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveEditedTime();
                    else if (e.key === 'Escape') {
                      e.stopPropagation();
                      setIsEditingTime(false);
                    }
                  }}
                  className="w-10 py-0.5 rounded-lg bg-black/60 border border-cyan-400/60 font-mono text-base font-bold text-center text-cyan-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  placeholder="25"
                />
                <span className="font-mono text-base font-bold text-cyan-400/70">:</span>
                <input
                  type="text"
                  inputMode="numeric"
                  aria-label="Segundos do Pomodoro"
                  maxLength={2}
                  value={editSecs}
                  onChange={(e) => {
                    let val = e.target.value.replace(/\D/g, '');
                    if (parseInt(val, 10) > 59) val = '59';
                    setEditSecs(val);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveEditedTime();
                    else if (e.key === 'Escape') {
                      e.stopPropagation();
                      setIsEditingTime(false);
                    }
                  }}
                  className="w-9 py-0.5 rounded-lg bg-black/60 border border-cyan-400/60 font-mono text-base font-bold text-center text-cyan-200 focus:outline-none focus:ring-1 focus:ring-cyan-400"
                  placeholder="00"
                />
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={handleSaveEditedTime}
                  title="Confirmar tempo"
                  className="p-1.5 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-cyan-200 transition-colors"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleStartEditTime}
                title="Clique para editar o tempo do Pomodoro"
                className={`font-mono text-2xl font-black tracking-tight tabular-nums cursor-pointer hover:text-cyan-300 transition-colors ${
                  pomodoro.isRunning ? 'text-white' : 'text-slate-300'
                }`}
              >
                {formatPomodoroTime(computePomodoroTimeLeft(pomodoro, nowMs))}
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                if (isEditingTime) await handleSaveEditedTime();
                await handlePomodoroControl('toggle');
              }}
              title={pomodoro.isRunning ? 'Pausar Pomodoro' : 'Iniciar Pomodoro'}
              className={`p-2 rounded-xl border transition-colors ${
                pomodoro.isRunning
                  ? 'bg-amber-500/20 border-amber-400/40 text-amber-300 hover:bg-amber-500/30'
                  : 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30'
              }`}
            >
              {pomodoro.isRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditingTime(false);
                handlePomodoroControl('reset');
              }}
              title="Resetar Pomodoro"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-400 hover:text-white transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyExpanded(!expanded)}
              title="Perguntar ao Bastian (Alt+Espaço)"
              className={`p-2 rounded-xl border transition-colors ${
                expanded
                  ? 'bg-cyan-500 text-slate-950 border-cyan-400'
                  : 'bg-cyan-500/15 hover:bg-cyan-500/25 border-cyan-500/30 text-cyan-300'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleCaptureScreen}
              title="Capturar minha tela para a IA"
              className="p-2 rounded-xl bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-indigo-300 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleMediaToggle}
              title="Play / Pause na música do PC"
              className="p-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-colors"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Área Expandida (só aparece quando você clica em ✨ Perguntar, 📷 Tela ou Alt+Espaço) */}
        {expanded && (
          <div className="flex-1 flex flex-col border-t border-white/10 min-h-0">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runPrompt(query);
              }}
              className="px-3 py-2 flex items-center gap-2 border-b border-white/10 bg-slate-950/50"
            >
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={
                  screenshot
                    ? 'Pergunte sobre sua tela...'
                    : clipboardText
                    ? 'O que fazer com o texto copiado?'
                    : 'Pergunte algo, "abrir spotify", "g tema"...'
                }
                disabled={loading}
                className="flex-1 bg-transparent text-xs text-white placeholder-slate-500 focus:outline-none select-text"
              />
              <button
                type="button"
                onClick={handleReadClipboard}
                title="Ler texto que copiei (Ctrl+C)"
                className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-indigo-300"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
              </button>
              <button
                type="submit"
                disabled={loading}
                className="px-2.5 py-1.5 rounded-lg bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1"
              >
                {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
              </button>
            </form>

            {/* Anexos de Tela ou Clipboard */}
            {(screenshot || clipboardText) && (
              <div className="px-3 py-2 bg-cyan-950/30 border-b border-cyan-500/20 space-y-1.5">
                {screenshot && (
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <img
                        src={`data:${screenshot.mimeType};base64,${screenshot.base64}`}
                        alt="Tela capturada"
                        className="w-12 h-8 object-cover rounded border border-cyan-400/40 shrink-0"
                      />
                      <span className="text-[11px] text-cyan-200 truncate">
                        Tela capturada · Aperte Enter para analisar
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setScreenshot(null)}
                      className="p-1 text-slate-400 hover:text-white"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {clipboardText && (
                  <div className="space-y-1.5">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-[11px] text-slate-300 line-clamp-2 select-text">
                        <span className="text-indigo-300 font-mono font-bold mr-1">COPIADO:</span>
                        {clipboardText}
                      </p>
                      <button
                        type="button"
                        onClick={() => setClipboardText('')}
                        className="p-1 text-slate-400 hover:text-white shrink-0"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {CLIPBOARD_ACTIONS.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          disabled={loading}
                          onClick={() => runPrompt(item.prefix, { attachedClipboard: clipboardText })}
                          className="px-2 py-0.5 rounded-md bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[10px] font-medium text-cyan-200"
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Resposta / Status */}
            <div className="flex-1 overflow-y-auto px-3 py-2 space-y-2 select-text">
              {!user && (
                <div className="px-2.5 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 flex items-center justify-between gap-2">
                  <span>Faça login no painel para usar a IA.</span>
                  <button
                    type="button"
                    onClick={() => showMainDesktopWindow().catch(() => {})}
                    className="px-2 py-1 rounded-md bg-amber-500/20 font-semibold shrink-0"
                  >
                    Login
                  </button>
                </div>
              )}

              {statusText && (
                <div className="flex items-center gap-2 text-[11px] text-cyan-300 font-mono">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  <span>{statusText}</span>
                </div>
              )}

              {answer ? (
                <div className="rounded-xl bg-slate-900/75 border border-white/10 p-2.5 space-y-2">
                  <div className="text-xs text-slate-100 leading-relaxed">
                    <MarkdownMessage text={answer} />
                  </div>
                  <div className="flex items-center justify-between pt-1.5 border-t border-white/10">
                    <button
                      type="button"
                      onClick={handleCopyAnswer}
                      className="px-2 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[10px] font-medium text-cyan-200 flex items-center gap-1"
                    >
                      {copiedAnswer ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                      <span>{copiedAnswer ? 'Copiado!' : 'Copiar'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setAnswer('');
                        setHistory([]);
                      }}
                      className="text-[10px] text-slate-400 hover:text-slate-200"
                    >
                      Limpar
                    </button>
                  </div>
                </div>
              ) : (
                !statusText && (
                  <p className="text-[11px] text-slate-500 text-center pt-4">
                    Pergunte qualquer coisa, clique em <strong className="text-slate-300">📷</strong> para analisar sua tela ou{' '}
                    <strong className="text-slate-300">📋</strong> para ler o que você copiou.
                  </p>
                )
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
