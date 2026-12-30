// src/components/BastianChatDrawer.jsx
import React, { useEffect, useRef, useState } from 'react';
import {
  Sparkles,
  Send,
  X,
  Trash2,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Wrench
} from 'lucide-react';
import { useChatStore } from '../store/useChatStore';
import { useUiStore } from '../store/useUiStore';
import { enviarMensagemTextoBastian } from '../services/bastian/textAiService';

const SUGESTOES_INICIAIS = [
  'Me dá o briefing do dia',
  'Quanto posso gastar até o fim do mês?',
  'Inicia um foco de 45 minutos',
  'Qual treino devo fazer hoje?'
];

export default function BastianChatDrawer() {
  const closeChatDrawer = useUiStore((s) => s.closeChatDrawer);
  const chatInitialPrompt = useUiStore((s) => s.chatInitialPrompt);
  const clearChatInitialPrompt = useUiStore((s) => s.clearChatInitialPrompt);

  const silentMessages = useChatStore((s) => s.silentMessages);
  const appendSilentMessage = useChatStore((s) => s.appendSilentMessage);
  const clearSilentMessages = useChatStore((s) => s.clearSilentMessages);

  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [toolStatus, setToolStatus] = useState(null);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const sendingRef = useRef(false);

  const handleSend = async (rawText) => {
    const texto = String(rawText ?? input).trim();
    if (!texto || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setToolStatus(null);
    setInput('');

    const historyBefore = useChatStore.getState().silentMessages;
    appendSilentMessage({ role: 'user', text: texto });

    try {
      const res = await enviarMensagemTextoBastian(texto, {
        history: historyBefore,
        onToolStatus: (info) => setToolStatus(info)
      });

      appendSilentMessage({
        role: 'assistant',
        text: res.text,
        status: res.status,
        executedTools: res.executedTools || [],
        mode: res.mode || 'gemini'
      });
    } finally {
      sendingRef.current = false;
      setSending(false);
      setToolStatus(null);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  };

  // Dispara prompt inicial se veio do CommandPalette (Ctrl+K)
  useEffect(() => {
    if (chatInitialPrompt) {
      const prompt = chatInitialPrompt;
      clearChatInitialPrompt();
      handleSend(prompt);
    } else {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatInitialPrompt]);

  // Rola suavemente para a última mensagem
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [silentMessages, sending, toolStatus]);

  // Fecha com Escape
  useEffect(() => {
    const onKeyDown = (e) => {
      if (e.key === 'Escape') closeChatDrawer();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [closeChatDrawer]);

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-end sm:p-6 bg-black/55 backdrop-blur-xs animate-in fade-in duration-150"
      role="dialog"
      aria-modal="true"
      aria-label="Chat silencioso com Bastian"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeChatDrawer();
      }}
    >
      <div className="w-full sm:w-[440px] h-[88vh] sm:h-[82vh] max-h-[760px] bg-slate-900/95 border border-slate-700/80 rounded-t-3xl sm:rounded-3xl shadow-2xl shadow-black/70 flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-cyan-500/35 text-cyan-300 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">Bastian · Modo Silencioso</h2>
              <p className="text-[11px] text-slate-400 truncate">
                Mesmo cérebro e ferramentas da voz, 100% por texto
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {silentMessages.length > 0 && (
              <button
                type="button"
                onClick={clearSilentMessages}
                title="Limpar conversa"
                aria-label="Limpar conversa"
                className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={closeChatDrawer}
              title="Fechar chat (Esc)"
              aria-label="Fechar chat"
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Corpo de mensagens */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
          {silentMessages.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center px-3 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-cyan-500/10 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
                <Sparkles className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-bold text-white">Pronto, senhor.</p>
                <p className="text-xs text-slate-400 max-w-xs">
                  Pergunte sobre finanças, peça análises, remodele treinos, controle o Pomodoro ou grave memórias em silêncio.
                </p>
              </div>
              <div className="w-full grid grid-cols-1 gap-2 pt-1">
                {SUGESTOES_INICIAIS.map((sug) => (
                  <button
                    key={sug}
                    type="button"
                    onClick={() => handleSend(sug)}
                    className="text-left text-xs text-slate-200 hover:text-cyan-200 bg-slate-950/70 hover:bg-cyan-500/10 border border-slate-800 hover:border-cyan-500/30 rounded-xl px-3.5 py-2.5 transition-colors"
                  >
                    {sug}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            silentMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isWarn = !isUser && msg.status && msg.status !== 'sucesso';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap break-words ${
                      isUser
                        ? 'bg-gradient-to-br from-cyan-600 to-indigo-600 text-white rounded-br-sm shadow-md'
                        : isWarn
                          ? 'bg-amber-500/10 border border-amber-500/30 text-amber-100 rounded-bl-sm'
                          : 'bg-slate-950/85 border border-slate-800 text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {isWarn && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 mb-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Aviso do sistema
                      </div>
                    )}
                    {msg.text}

                    {Array.isArray(msg.executedTools) && msg.executedTools.length > 0 && (
                      <div className="mt-2 pt-2 border-t border-white/10 flex flex-wrap gap-1.5">
                        {msg.executedTools.map((t, idx) => (
                          <span
                            key={`${t.name}-${idx}`}
                            className="inline-flex items-center gap-1 text-[10px] font-mono px-2 py-0.5 rounded-md bg-cyan-500/10 text-cyan-300 border border-cyan-500/25"
                          >
                            <CheckCircle2 className="w-3 h-3 text-emerald-400" />
                            {t.name}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[10px] text-slate-500 mt-1 px-1 font-mono">{msg.createdAt}</span>
                </div>
              );
            })
          )}

          {sending && (
            <div className="flex items-start">
              <div className="bg-slate-950/85 border border-cyan-500/30 rounded-2xl rounded-bl-sm px-3.5 py-2.5 text-xs text-cyan-200 flex items-center gap-2">
                {toolStatus ? (
                  <>
                    <Wrench className="w-3.5 h-3.5 text-amber-400 animate-spin shrink-0" />
                    <span>{toolStatus.label}</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-3.5 h-3.5 text-cyan-400 animate-spin shrink-0" />
                    <span>Processando com Bastian IA...</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Input inferior */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-slate-800 bg-slate-950/80 flex items-end gap-2 shrink-0"
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder="Fale com o Bastian por texto..."
            className="flex-1 resize-none max-h-28 bg-slate-900 border border-slate-700/80 focus:border-cyan-500 rounded-2xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none custom-scrollbar"
          />
          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Enviar mensagem"
            className="p-2.5 rounded-2xl bg-cyan-500 hover:bg-cyan-400 disabled:opacity-40 text-slate-950 font-bold transition-colors shrink-0"
          >
            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
          </button>
        </form>
      </div>
    </div>
  );
}
