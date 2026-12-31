// src/components/QuickCommandOverlay.jsx
// Barra Flutuante estilo Spotlight / J.A.R.V.I.S. (?mode=quickbar) para ajudar Yuri
// fora do aplicativo principal: Clipboard, Captura de Tela, IA Multimodal, Mídia e Apps do PC.

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Camera,
  ClipboardPaste,
  Copy,
  Check,
  ExternalLink,
  FolderDown,
  Loader2,
  Pin,
  PinOff,
  Play,
  SkipBack,
  SkipForward,
  Sparkles,
  Volume1,
  Volume2,
  VolumeX,
  X,
  Send,
  Zap,
  Globe,
  Terminal,
  Lock
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useAuthStore } from '../store/useAuthStore';
import { enviarMensagemTextoBastian } from '../services/bastian/textAiService';
import { parseTextCommand } from '../services/bastian/textCommands';
import { executarFerramenta } from '../services/bastian/executiveTools';
import {
  captureDesktopScreen,
  controlPcMedia,
  hideQuickBar,
  isDesktopApp,
  openDesktopExternalUrl,
  openDesktopLocalApp,
  readDesktopClipboard,
  setQuickBarPinned,
  showMainDesktopWindow,
  subscribeQuickBarActions,
  writeDesktopClipboard
} from '../services/desktopBridge';
import { playHudActivate, playHudConfirm } from '../services/hudAudio';
import MarkdownMessage from './MarkdownMessage';

const QUICK_CLIPBOARD_PROMPTS = [
  { id: 'resumir', label: 'Resumir', prefix: 'Resuma de forma direta e executiva o texto abaixo:' },
  { id: 'traduzir', label: 'Traduzir', prefix: 'Traduza o texto abaixo para português natural (ou inglês se já estiver em português):' },
  { id: 'explicar', label: 'Explicar / Corrigir', prefix: 'Explique o que significa este conteúdo ou identifique/corrija o erro abaixo de forma objetiva:' },
  { id: 'registrar', label: 'Registrar no Bastian', prefix: 'Analise o texto abaixo e, se for gasto, receita, tarefa ou compromisso, registre no Bastian:' }
];

export default function QuickCommandOverlay() {
  const user = useAuthStore((s) => s.user);
  const inputRef = useRef(null);

  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [statusText, setStatusText] = useState('');
  const [pinned, setPinned] = useState(false);
  const [clipboardText, setClipboardText] = useState('');
  const [screenshot, setScreenshot] = useState(null); // { base64, mimeType, width, height }
  const [answer, setAnswer] = useState('');
  const [copiedAnswer, setCopiedAnswer] = useState(false);
  const [history, setHistory] = useState([]);

  const desktopNative = isDesktopApp();

  // Garante fundo transparente real na janela Quick Bar sem alterar o app principal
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

  const focusInput = useCallback(() => {
    setTimeout(() => {
      inputRef.current?.focus();
    }, 30);
  }, []);

  const handleClose = useCallback(async () => {
    if (desktopNative) {
      await hideQuickBar().catch(() => {});
    }
  }, [desktopNative]);

  const handleTogglePin = useCallback(async () => {
    const next = !pinned;
    setPinned(next);
    if (desktopNative) {
      await setQuickBarPinned(next).catch(() => {});
    }
  }, [desktopNative, pinned]);

  const handleReadClipboard = useCallback(async () => {
    try {
      const text = await readDesktopClipboard();
      if (!text || !text.trim()) {
        toast('Área de transferência vazia no momento.', { icon: '📋' });
        return;
      }
      setClipboardText(text.trim());
      setPinned(true);
      if (desktopNative) await setQuickBarPinned(true).catch(() => {});
      playHudActivate();
      focusInput();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível ler o Clipboard.');
    }
  }, [desktopNative, focusInput]);

  const handleCaptureScreen = useCallback(async () => {
    if (!desktopNative) {
      toast.error('Captura instantânea de tela exige o Bastian Desktop.');
      return;
    }
    try {
      setStatusText('Capturando sua tela...');
      const snap = await captureDesktopScreen();
      setScreenshot(snap);
      setPinned(true);
      await setQuickBarPinned(true).catch(() => {});
      setStatusText('');
      playHudActivate();
      focusInput();
    } catch (err) {
      setStatusText('');
      toast.error(err?.message || 'Não foi possível capturar a tela.');
    }
  }, [desktopNative, focusInput]);

  // Escuta comandos globais vindos do Rust (Alt+Espaço, Ctrl+Alt+C, Ctrl+Alt+S)
  useEffect(() => {
    focusInput();
    return subscribeQuickBarActions((action) => {
      if (action === 'focus') {
        focusInput();
      } else if (action === 'clipboard') {
        handleReadClipboard();
      } else if (action === 'screen') {
        handleCaptureScreen();
      }
    });
  }, [focusInput, handleReadClipboard, handleCaptureScreen]);

  // Tecla Esc oculta a Quick Bar instantaneamente
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        handleClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleClose]);

  const runPrompt = useCallback(
    async (rawText, { attachedClipboard = clipboardText, attachedImage = screenshot } = {}) => {
      const trimmed = String(rawText || '').trim();
      if (!trimmed && !attachedImage && !attachedClipboard) return;

      // 1. Atalhos instantâneos fora do app: g <busca> (Google) ou yt <busca> (YouTube)
      if (!attachedImage && /^g\s+.+/i.test(trimmed)) {
        const term = trimmed.slice(2).trim();
        await openDesktopExternalUrl(`https://www.google.com/search?q=${encodeURIComponent(term)}`);
        setQuery('');
        playHudConfirm();
        if (!pinned) await handleClose();
        return;
      }
      if (!attachedImage && /^yt\s+.+/i.test(trimmed)) {
        const term = trimmed.slice(3).trim();
        await openDesktopExternalUrl(
          `https://www.youtube.com/results?search_query=${encodeURIComponent(term)}`
        );
        setQuery('');
        playHudConfirm();
        if (!pinned) await handleClose();
        return;
      }

      // 2. Comandos locais imediatos (apps, mídia, volume, travar tela) funcionam até sem aguardar IA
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
            if (res?.status !== 'erro' && !pinned) {
              setTimeout(() => handleClose(), 550);
            }
          } finally {
            setLoading(false);
          }
          return;
        }
      }

      // 3. Fluxo completo do Bastian IA (com suporte a Clipboard + Captura de Tela)
      const finalPrompt = attachedClipboard
        ? `${trimmed || 'Analise este conteúdo copiado do computador e me ajude:'}\n\n---\nConteúdo copiado:\n${attachedClipboard.slice(0, 6000)}`
        : trimmed || 'Analise o que está na minha tela agora e me ajude de forma direta e prática.';

      setLoading(true);
      setStatusText(attachedImage ? 'Analisando sua tela...' : 'Bastian pensando...');
      setPinned(true);
      if (desktopNative) await setQuickBarPinned(true).catch(() => {});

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

        const replyText = res?.text || 'Concluído.';
        setAnswer(replyText);
        setHistory((prev) =>
          [
            ...prev,
            { role: 'user', text: trimmed || '[Contexto do PC]' },
            { role: 'assistant', text: replyText, status: res?.status || 'sucesso' }
          ].slice(-8)
        );
        setQuery('');
        setClipboardText('');
        setScreenshot(null);
        playHudConfirm();
      } catch (err) {
        setAnswer(`⚠️ ${err?.message || 'Falha ao consultar o Bastian agora.'}`);
      } finally {
        setLoading(false);
        setStatusText('');
      }
    },
    [clipboardText, screenshot, desktopNative, handleClose, history, pinned]
  );

  const handleCopyAnswer = async () => {
    if (!answer) return;
    try {
      await writeDesktopClipboard(answer);
      setCopiedAnswer(true);
      toast.success('Resposta copiada! Cole com Ctrl+V em qualquer app.');
      setTimeout(() => setCopiedAnswer(false), 1800);
    } catch {
      toast.error('Não foi possível copiar.');
    }
  };

  const handleQuickMedia = async (action) => {
    try {
      const res = await controlPcMedia(action);
      toast.success(res.label, { duration: 1500 });
    } catch (err) {
      toast.error(err?.message || 'Erro no controle do PC.');
    }
  };

  const handleQuickApp = async (appKey) => {
    try {
      const res = await openDesktopLocalApp(appKey);
      toast.success(`Abrindo ${res.label}...`, { duration: 1400 });
      if (!pinned) await handleClose();
    } catch (err) {
      toast.error(err?.message || 'Não foi possível abrir o app.');
    }
  };

  return (
    <div className="min-h-screen w-full p-2.5 bg-transparent select-none flex flex-col justify-start">
      <div className="w-full rounded-2xl bg-[#070b14]/95 backdrop-blur-2xl border border-cyan-500/35 shadow-[0_24px_70px_rgba(0,0,0,0.85)] overflow-hidden flex flex-col max-h-[516px]">
        {/* Header arrastável */}
        <div
          data-tauri-drag-region
          className="px-3.5 py-2 border-b border-white/10 bg-slate-950/75 flex items-center justify-between gap-2 cursor-move"
        >
          <div className="flex items-center gap-2 pointer-events-none">
            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 shadow-[0_0_10px_#22d3ee]" />
            <span className="text-[11px] font-mono font-bold tracking-widest uppercase text-cyan-300">
              Bastian Quick
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Alt+Espaço · Esc fecha
            </span>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleTogglePin}
              title={pinned ? 'Desafixar (fecha ao clicar fora)' : 'Fixar barra aberta'}
              className={`p-1.5 rounded-lg border text-xs transition-colors ${
                pinned
                  ? 'bg-cyan-500/20 border-cyan-400/40 text-cyan-300'
                  : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
              }`}
            >
              {pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => showMainDesktopWindow().catch(() => {})}
              title="Abrir painel completo do Bastian (Ctrl+Alt+B)"
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 hover:text-white flex items-center gap-1 transition-colors"
            >
              <ExternalLink className="w-3 h-3" />
              <span>Painel</span>
            </button>
            <button
              type="button"
              onClick={handleClose}
              title="Ocultar (Esc)"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-rose-500/20 border border-white/10 text-slate-400 hover:text-rose-300 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Input principal */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            runPrompt(query);
          }}
          className="px-3.5 py-2.5 flex items-center gap-2.5 border-b border-white/10 bg-slate-900/40"
        >
          <Sparkles className="w-4 h-4 text-cyan-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              screenshot
                ? 'Pergunte algo sobre a tela capturada...'
                : clipboardText
                ? 'O que fazer com o texto copiado? (Enter analisa)'
                : 'Pergunte algo, "abrir spotify", "g react", "pausar musica" ou gasto/tarefa...'
            }
            disabled={loading}
            className="flex-1 bg-transparent text-sm text-white placeholder-slate-500 focus:outline-none select-text"
          />
          <button
            type="submit"
            disabled={loading}
            className="px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-50 text-slate-950 font-bold text-xs flex items-center gap-1.5 transition-colors shrink-0"
          >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
            <span>{loading ? 'Indo...' : 'Enviar'}</span>
          </button>
        </form>

        {/* Anexos de contexto fora do app: Captura de Tela / Clipboard */}
        {(screenshot || clipboardText) && (
          <div className="px-3.5 py-2 bg-cyan-950/30 border-b border-cyan-500/20 space-y-2">
            {screenshot && (
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <img
                    src={`data:${screenshot.mimeType};base64,${screenshot.base64}`}
                    alt="Captura da tela"
                    className="w-16 h-10 object-cover rounded-lg border border-cyan-400/40 shrink-0"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-cyan-200">Tela capturada pronta para análise</p>
                    <p className="text-[10px] text-slate-400 font-mono">
                      {screenshot.width}×{screenshot.height} · Digite sua dúvida ou aperte Enter
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setScreenshot(null)}
                  className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white"
                  title="Remover captura"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {clipboardText && (
              <div className="space-y-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] text-slate-300 line-clamp-2 select-text">
                    <span className="text-cyan-300 font-mono font-bold mr-1.5">CLIPBOARD:</span>
                    {clipboardText}
                  </p>
                  <button
                    type="button"
                    onClick={() => setClipboardText('')}
                    className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white shrink-0"
                    title="Limpar clipboard anexado"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_CLIPBOARD_PROMPTS.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={loading}
                      onClick={() => runPrompt(item.prefix, { attachedClipboard: clipboardText })}
                      className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[11px] font-medium text-cyan-200 transition-colors"
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Barra de ações rápidas do computador (fora do app) */}
        <div className="px-3.5 py-2 border-b border-white/10 bg-slate-950/50 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleCaptureScreen}
              disabled={loading}
              title="Capturar o que está na sua tela agora (Ctrl+Alt+S)"
              className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-[11px] font-medium text-cyan-200 flex items-center gap-1.5 transition-colors"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Ver Tela</span>
            </button>
            <button
              type="button"
              onClick={handleReadClipboard}
              disabled={loading}
              title="Ler texto copiado com Ctrl+C (Ctrl+Alt+C)"
              className="px-2.5 py-1 rounded-lg bg-indigo-500/15 hover:bg-indigo-500/25 border border-indigo-500/30 text-[11px] font-medium text-indigo-200 flex items-center gap-1.5 transition-colors"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>Clipboard</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickApp('vscode')}
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 flex items-center gap-1 transition-colors"
              title="Abrir VS Code"
            >
              <Terminal className="w-3 h-3 text-sky-400" />
              <span>Code</span>
            </button>
            <button
              type="button"
              onClick={() => handleQuickApp('downloads')}
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 flex items-center gap-1 transition-colors"
              title="Abrir pasta Downloads"
            >
              <FolderDown className="w-3 h-3 text-amber-400" />
              <span>Downloads</span>
            </button>
            <button
              type="button"
              onClick={() => runPrompt('iniciar protocolo foco')}
              disabled={loading}
              className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-slate-300 flex items-center gap-1 transition-colors"
              title="Ativar protocolo Foco (25m)"
            >
              <Zap className="w-3 h-3 text-emerald-400" />
              <span>Foco</span>
            </button>
          </div>

          {/* Controles rápidos de mídia/volume do Windows */}
          <div className="flex items-center gap-0.5 bg-black/30 rounded-lg p-0.5 border border-white/10">
            <button
              type="button"
              onClick={() => handleQuickMedia('prev')}
              title="Faixa anterior"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <SkipBack className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleQuickMedia('play_pause')}
              title="Play / Pause"
              className="p-1.5 rounded-md hover:bg-white/10 text-cyan-300 hover:text-white"
            >
              <Play className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleQuickMedia('next')}
              title="Próxima faixa"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <SkipForward className="w-3 h-3" />
            </button>
            <span className="w-px h-3.5 bg-white/10 mx-0.5" />
            <button
              type="button"
              onClick={() => handleQuickMedia('volume_down')}
              title="Abaixar volume"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <Volume1 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleQuickMedia('volume_up')}
              title="Aumentar volume"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-white"
            >
              <Volume2 className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleQuickMedia('mute')}
              title="Mutar PC"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-rose-300"
            >
              <VolumeX className="w-3 h-3" />
            </button>
            <button
              type="button"
              onClick={() => handleQuickMedia('lock_screen')}
              title="Bloquear tela do Windows"
              className="p-1.5 rounded-md hover:bg-white/10 text-slate-400 hover:text-amber-300"
            >
              <Lock className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Status ou resposta da IA */}
        <div className="flex-1 overflow-y-auto px-3.5 py-2.5 space-y-2 select-text">
          {!user && (
            <div className="px-3 py-2 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between gap-2 text-xs text-amber-200">
              <span>Faça login no Painel Principal para liberar a IA completa. Atalhos de PC já funcionam!</span>
              <button
                type="button"
                onClick={() => showMainDesktopWindow().catch(() => {})}
                className="px-2.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 font-semibold shrink-0"
              >
                Abrir Login
              </button>
            </div>
          )}

          {statusText && (
            <div className="flex items-center gap-2 text-xs text-cyan-300 font-mono py-1">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{statusText}</span>
            </div>
          )}

          {answer ? (
            <div className="rounded-xl bg-slate-900/75 border border-white/10 p-3 space-y-2.5">
              <div className="text-xs text-slate-100 leading-relaxed">
                <MarkdownMessage text={answer} />
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={handleCopyAnswer}
                  className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/30 text-[11px] font-medium text-cyan-200 flex items-center gap-1.5 transition-colors"
                >
                  {copiedAnswer ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedAnswer ? 'Copiado!' : 'Copiar resposta'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnswer('');
                    setHistory([]);
                    focusInput();
                  }}
                  className="text-[11px] text-slate-400 hover:text-slate-200"
                >
                  Limpar
                </button>
              </div>
            </div>
          ) : (
            !statusText && (
              <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-400">
                <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2">
                  <Globe className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
                  <span>
                    <strong className="text-slate-200 font-mono">g termo</strong> ou{' '}
                    <strong className="text-slate-200 font-mono">yt vídeo</strong> busca direto no navegador
                  </span>
                </div>
                <div className="px-2.5 py-2 rounded-xl bg-white/[0.03] border border-white/5 flex items-center gap-2">
                  <Camera className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
                  <span>
                    <strong className="text-slate-200 font-mono">Ctrl+Alt+S</strong> captura sua tela atual para a IA
                  </span>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}
