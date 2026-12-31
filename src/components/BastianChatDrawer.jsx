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
  Wrench,
  ImagePlus,
  Camera,
  Copy,
  Check,
  RotateCw
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { useChatStore } from '../store/useChatStore';
import { useUiStore } from '../store/useUiStore';
import { enviarMensagemTextoBastian } from '../services/bastian/textAiService';
import { extractImageFromClipboard, fileToCompressedBase64 } from '../utils/imageUtils';
import MarkdownMessage from './MarkdownMessage';

const SUGESTOES_INICIAIS = [
  'Me dá o briefing do dia',
  'Quanto posso gastar até o fim do mês?',
  'Inicia um foco de 45 minutos',
  'Qual treino devo fazer hoje?'
];

export default function BastianChatDrawer() {
  const closeChatDrawer = useUiStore((s) => s.closeChatDrawer);
  const chatInitialPrompt = useUiStore((s) => s.chatInitialPrompt);
  const chatInitialImage = useUiStore((s) => s.chatInitialImage);
  const clearChatInitialPrompt = useUiStore((s) => s.clearChatInitialPrompt);

  const silentMessages = useChatStore((s) => s.silentMessages);
  const appendSilentMessage = useChatStore((s) => s.appendSilentMessage);
  const clearSilentMessages = useChatStore((s) => s.clearSilentMessages);

  const [input, setInput] = useState('');
  const [attachedImage, setAttachedImage] = useState(null); // { mimeType, base64, previewUrl, name }
  const [dragging, setDragging] = useState(false);
  const [sending, setSending] = useState(false);
  const [toolStatus, setToolStatus] = useState(null);
  const [copiedId, setCopiedId] = useState(null);

  const scrollRef = useRef(null);
  const inputRef = useRef(null);
  const fileInputRef = useRef(null);
  const sendingRef = useRef(false);

  const anexarArquivoImagem = async (file) => {
    if (!file) return;
    try {
      const compressed = await fileToCompressedBase64(file);
      setAttachedImage(compressed);
      setTimeout(() => inputRef.current?.focus(), 30);
    } catch (err) {
      toast.error(err?.message || 'Não foi possível processar a imagem.');
    }
  };

  const handleSend = async (rawText, overrideImage = undefined) => {
    const texto = String(rawText ?? input).trim();
    const imgToSend = overrideImage !== undefined ? overrideImage : attachedImage;
    if ((!texto && !imgToSend?.base64) || sendingRef.current) return;

    sendingRef.current = true;
    setSending(true);
    setToolStatus(null);
    setInput('');
    setAttachedImage(null);

    const historyBefore = useChatStore.getState().silentMessages;
    appendSilentMessage({
      role: 'user',
      text: texto || '📸 Imagem enviada para análise',
      imagePreview: imgToSend?.previewUrl || null
    });

    try {
      const res = await enviarMensagemTextoBastian(texto, {
        history: historyBefore,
        image: imgToSend,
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

  // Dispara prompt/imagem inicial se veio do CommandPalette ou do scanner de comprovante no Financeiro
  useEffect(() => {
    if (chatInitialPrompt || chatInitialImage) {
      const prompt = chatInitialPrompt;
      const img = chatInitialImage;
      clearChatInitialPrompt();
      handleSend(prompt, img);
    } else {
      setTimeout(() => inputRef.current?.focus(), 40);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatInitialPrompt, chatInitialImage]);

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

  const handlePaste = (e) => {
    const file = extractImageFromClipboard(e.clipboardData);
    if (file) {
      e.preventDefault();
      anexarArquivoImagem(file);
    }
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    const file = e.dataTransfer?.files?.[0];
    if (file) anexarArquivoImagem(file);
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
      <div
        onPaste={handlePaste}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={handleDrop}
        className={`w-full sm:w-[440px] h-[88vh] sm:h-[82vh] max-h-[760px] bg-slate-900/95 border rounded-t-3xl sm:rounded-3xl shadow-2xl shadow-black/70 flex flex-col overflow-hidden transition-colors ${
          dragging ? 'border-cyan-400 ring-2 ring-cyan-400/40' : 'border-slate-700/80'
        }`}
      >
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-800 bg-slate-950/70 flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/20 to-indigo-500/20 border border-cyan-500/35 text-cyan-300 shrink-0">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-white truncate">Bastian · Modo Silencioso</h2>
              <p className="text-[11px] text-slate-400 truncate">
                Texto, ferramentas e visão (prints, PIX & notas)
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
                  Converse, controle o sistema ou <span className="text-cyan-300 font-medium">cole um print (Ctrl+V)</span> / anexe foto de PIX ou nota fiscal para lançar automaticamente.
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
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex items-center justify-center gap-2 text-xs font-semibold text-cyan-200 bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 rounded-xl px-3.5 py-2.5 transition-colors"
                >
                  <Camera className="w-3.5 h-3.5 text-cyan-300" />
                  Enviar comprovante PIX / nota fiscal / print
                </button>
              </div>
            </div>
          ) : (
            silentMessages.map((msg) => {
              const isUser = msg.role === 'user';
              const isWarn = !isUser && msg.status && msg.status !== 'sucesso';
              return (
                <div key={msg.id} className={`flex flex-col ${isUser ? 'items-end' : 'items-start'}`}>
                  <div
                    className={`max-w-[88%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed break-words ${
                      isUser
                        ? 'whitespace-pre-wrap bg-gradient-to-br from-cyan-600 to-indigo-600 text-white rounded-br-sm shadow-md'
                        : isWarn
                          ? 'bg-amber-500/10 border border-amber-500/30 text-amber-100 rounded-bl-sm'
                          : 'bg-slate-950/85 border border-slate-800 text-slate-100 rounded-bl-sm'
                    }`}
                  >
                    {msg.imagePreview && (
                      <img
                        src={msg.imagePreview}
                        alt="Imagem enviada"
                        className="mb-2 max-h-44 w-auto rounded-xl border border-white/20 object-contain bg-black/20"
                      />
                    )}
                    {isWarn && (
                      <div className="flex items-center gap-1.5 text-[11px] font-bold text-amber-300 mb-1">
                        <AlertCircle className="w-3.5 h-3.5" /> Aviso do sistema
                      </div>
                    )}
                    {isUser ? msg.text : <MarkdownMessage text={msg.text} />}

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
                  <div className="flex items-center gap-2 mt-1 px-1">
                    <span className="text-[10px] text-slate-500 font-mono">{msg.createdAt}</span>
                    {!isUser && msg.text && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard?.writeText(msg.text);
                            setCopiedId(msg.id);
                            setTimeout(() => setCopiedId((cur) => (cur === msg.id ? null : cur)), 1800);
                          } catch {
                            toast.error('Não foi possível copiar.');
                          }
                        }}
                        title="Copiar resposta"
                        className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-300 transition-colors"
                      >
                        {copiedId === msg.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-400" />
                            <span className="text-emerald-400">Copiado</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copiar</span>
                          </>
                        )}
                      </button>
                    )}
                    {isUser && msg.text && !sending && !msg.imagePreview && !msg.hadImage && (
                      <button
                        type="button"
                        onClick={() => handleSend(msg.text, null)}
                        title="Reenviar mensagem"
                        className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-cyan-300 transition-colors"
                      >
                        <RotateCw className="w-3 h-3" />
                        <span>Reenviar</span>
                      </button>
                    )}
                  </div>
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
                    <span>Analisando com Bastian IA...</span>
                  </>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Preview da imagem anexada */}
        {attachedImage && (
          <div className="px-3 pt-2.5 bg-slate-950/80 border-t border-slate-800/80 flex items-center gap-3">
            <div className="relative shrink-0">
              <img
                src={attachedImage.previewUrl}
                alt="Prévia anexada"
                className="w-14 h-14 rounded-xl object-cover border border-cyan-500/40"
              />
              <button
                type="button"
                onClick={() => setAttachedImage(null)}
                aria-label="Remover imagem anexada"
                className="absolute -top-1.5 -right-1.5 p-0.5 rounded-full bg-slate-900 border border-slate-600 text-slate-200 hover:text-rose-400"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-cyan-200 truncate">{attachedImage.name}</p>
              <p className="text-[11px] text-slate-400">
                Envie direto para ler/lançar ou digite uma instrução.
              </p>
            </div>
          </div>
        )}

        {/* Input inferior */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="p-3 border-t border-slate-800 bg-slate-950/80 flex items-end gap-2 shrink-0"
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) anexarArquivoImagem(file);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={sending}
            title="Anexar imagem, foto ou comprovante (ou cole com Ctrl+V)"
            aria-label="Anexar imagem ou comprovante"
            className="p-2.5 rounded-2xl bg-slate-900 hover:bg-slate-800 border border-slate-700/80 text-slate-300 hover:text-cyan-300 disabled:opacity-40 transition-colors shrink-0"
          >
            <ImagePlus className="w-4 h-4" />
          </button>

          <textarea
            ref={inputRef}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            disabled={sending}
            placeholder={attachedImage ? 'O que fazer com esta imagem? (opcional)' : 'Digite ou cole um print (Ctrl+V)...'}
            className="flex-1 resize-none max-h-28 bg-slate-900 border border-slate-700/80 focus:border-cyan-500 rounded-2xl px-3.5 py-2.5 text-sm text-white placeholder-slate-500 focus:outline-none custom-scrollbar"
          />
          <button
            type="submit"
            disabled={(!input.trim() && !attachedImage) || sending}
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
