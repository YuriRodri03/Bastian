// src/services/pipService.js
// Mini-Janela Flutuante "Sempre no Topo" (Document Picture-in-Picture API — Chrome/Edge Desktop).
// Permite usar o Bastian por cima de qualquer outro programa no PC (VS Code, PDF, navegador, etc.).

import { usePomodoroStore, formatPomodoroTime } from '../store/usePomodoroStore';
import { useUiStore } from '../store/useUiStore';
import { useTelemetryStore } from '../store/useTelemetryStore';
import { executeProtocol } from './bastian/protocolEngine';
import { playHudActivate } from './hudAudio';

let activePipWindow = null;
let pipInterval = null;

export const isDocumentPiPSupported = () =>
  typeof window !== 'undefined' &&
  'documentPictureInPicture' in window &&
  typeof window.documentPictureInPicture?.requestWindow === 'function';

export const isPiPOpen = () => Boolean(activePipWindow && !activePipWindow.closed);

export const closeFloatingPiP = () => {
  if (pipInterval) {
    clearInterval(pipInterval);
    pipInterval = null;
  }
  if (activePipWindow && !activePipWindow.closed) {
    activePipWindow.close();
  }
  activePipWindow = null;
};

const el = (doc, tag, props = {}, children = []) => {
  const node = doc.createElement(tag);
  Object.entries(props).forEach(([k, v]) => {
    if (k === 'style' && typeof v === 'object') {
      Object.assign(node.style, v);
    } else if (k === 'text') {
      node.textContent = v;
    } else if (k.startsWith('on') && typeof v === 'function') {
      node.addEventListener(k.slice(2).toLowerCase(), v);
    } else {
      node.setAttribute(k, String(v));
    }
  });
  children.forEach((child) => {
    if (typeof child === 'string') node.appendChild(doc.createTextNode(child));
    else if (child) node.appendChild(child);
  });
  return node;
};

/**
 * Abre a Mini-Janela Flutuante Always-on-Top do Bastian via Document Picture-in-Picture.
 */
export async function openFloatingPiP() {
  if (!isDocumentPiPSupported()) {
    return {
      ok: false,
      reason: 'unsupported',
      message: 'Janela flutuante sempre-no-topo requer Chrome ou Edge no desktop.'
    };
  }

  if (isPiPOpen()) {
    activePipWindow.focus();
    return { ok: true, alreadyOpen: true };
  }

  try {
    const pipWin = await window.documentPictureInPicture.requestWindow({
      width: 348,
      height: 278
    });
    activePipWindow = pipWin;
    playHudActivate();

    const doc = pipWin.document;
    doc.title = 'Bastian · HUD Flutuante';

    // Estilo minimalista inline (totalmente isolado e sem innerHTML inseguro)
    const style = doc.createElement('style');
    style.textContent = `
      * { box-sizing: border-box; margin: 0; padding: 0; font-family: Inter, system-ui, -apple-system, sans-serif; }
      body {
        background: radial-gradient(circle at 50% 0%, #172554 0%, #020617 75%);
        color: #f8fafc;
        padding: 12px;
        height: 100vh;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 10px;
        overflow: hidden;
      }
      button {
        cursor: pointer;
        border: 1px solid rgba(255,255,255,0.12);
        background: rgba(255,255,255,0.06);
        color: #e2e8f0;
        border-radius: 10px;
        font-size: 11px;
        font-weight: 700;
        padding: 6px 9px;
        transition: background 0.15s, border-color 0.15s;
      }
      button:hover { background: rgba(6,182,212,0.22); border-color: rgba(34,211,238,0.45); color: #fff; }
      input {
        width: 100%;
        background: rgba(0,0,0,0.45);
        border: 1px solid rgba(255,255,255,0.14);
        border-radius: 10px;
        color: #f8fafc;
        padding: 7px 10px;
        font-size: 12px;
        outline: none;
      }
      input:focus { border-color: rgba(34,211,238,0.65); }
      .mono { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
    `;
    doc.head.appendChild(style);

    // 1. Cabeçalho: marca + relógio + botão focar app
    const clockSpan = el(doc, 'span', {
      class: 'mono',
      style: { fontSize: '12px', fontWeight: '700', color: '#67e8f9' },
      text: '--:--'
    });

    const header = el(
      doc,
      'div',
      { style: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' } },
      [
        el(doc, 'div', { style: { display: 'flex', alignItems: 'center', gap: '7px' } }, [
          el(doc, 'span', {
            style: {
              width: '8px',
              height: '8px',
              borderRadius: '999px',
              background: '#22d3ee',
              boxShadow: '0 0 10px #22d3ee'
            }
          }),
          el(doc, 'span', {
            style: { fontSize: '11px', fontWeight: '800', letterSpacing: '0.16em', color: '#e2e8f0' },
            text: 'BASTIAN OS'
          })
        ]),
        el(doc, 'div', { style: { display: 'flex', alignItems: 'center', gap: '6px' } }, [
          clockSpan,
          el(doc, 'button', {
            text: 'Abrir',
            title: 'Trazer janela principal do Bastian para frente',
            style: { padding: '4px 8px', fontSize: '10px' },
            onClick: () => window.focus()
          })
        ])
      ]
    );

    // 2. Cartão central: Pomodoro ao vivo + Voz / Chat
    const pomTimeEl = el(doc, 'div', {
      class: 'mono',
      style: { fontSize: '22px', fontWeight: '800', color: '#fff', lineHeight: '1' },
      text: '25:00'
    });
    const pomLabelEl = el(doc, 'div', {
      style: { fontSize: '10px', color: '#94a3b8', marginTop: '3px' },
      text: 'Deep Work · Pronto'
    });
    const pomToggleBtn = el(doc, 'button', {
      text: '▶ Foco',
      style: { background: 'rgba(99,102,241,0.22)', borderColor: 'rgba(129,140,248,0.4)' },
      onClick: () => usePomodoroStore.getState().toggleRunning()
    });

    const voiceBtn = el(doc, 'button', {
      text: '🎙️ Voz',
      style: {
        background: 'linear-gradient(135deg, rgba(6,182,212,0.32), rgba(79,70,229,0.32))',
        borderColor: 'rgba(34,211,238,0.5)',
        color: '#cffafe'
      },
      onClick: () => window.dispatchEvent(new CustomEvent('bastian:toggle-voice'))
    });

    const centerCard = el(
      doc,
      'div',
      {
        style: {
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          padding: '10px 12px',
          borderRadius: '14px',
          background: 'rgba(255,255,255,0.05)',
          border: '1px solid rgba(255,255,255,0.1)'
        }
      },
      [
        el(doc, 'div', {}, [pomTimeEl, pomLabelEl]),
        el(doc, 'div', { style: { display: 'flex', gap: '6px' } }, [pomToggleBtn, voiceBtn])
      ]
    );

    // 3. Protocolos 1-clique
    const statusLine = el(doc, 'div', {
      style: { fontSize: '10px', color: '#67e8f9', minHeight: '14px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' },
      text: 'Pronto para comandos em qualquer app.'
    });

    const runProto = async (id, label) => {
      statusLine.textContent = `Executando ${label}...`;
      const res = await executeProtocol(id);
      statusLine.textContent = res?.mensagem || `${label} concluído.`;
      if (id === 'manha' || id === 'treino' || id === 'encerrar_dia') {
        window.focus();
      }
    };

    const protoRow = el(
      doc,
      'div',
      { style: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' } },
      [
        el(doc, 'button', { text: '☀️ Manhã', onClick: () => runProto('manha', 'Protocolo Manhã') }),
        el(doc, 'button', { text: '⚡ Foco', onClick: () => runProto('foco', 'Protocolo Foco') }),
        el(doc, 'button', { text: '💪 Treino', onClick: () => runProto('treino', 'Protocolo Treino') }),
        el(doc, 'button', { text: '🌙 Noite', onClick: () => runProto('encerrar_dia', 'Encerrar Dia') })
      ]
    );

    // 4. Campo de comando rápido (abre o Chat Silencioso com o prompt)
    const cmdInput = el(doc, 'input', {
      type: 'text',
      placeholder: 'Enviar comando ao Bastian (Enter)...'
    });
    const form = el(
      doc,
      'form',
      {
        style: { display: 'flex', gap: '6px' },
        onSubmit: (e) => {
          e.preventDefault();
          const text = cmdInput.value.trim();
          if (!text) return;
          cmdInput.value = '';
          useUiStore.getState().openChatDrawer(text);
          statusLine.textContent = `Enviado ao Chat: "${text}"`;
          window.focus();
        }
      },
      [
        cmdInput,
        el(doc, 'button', {
          type: 'submit',
          text: '↵',
          style: { padding: '6px 10px', background: 'rgba(6,182,212,0.25)', borderColor: 'rgba(34,211,238,0.45)' }
        })
      ]
    );

    doc.body.appendChild(header);
    doc.body.appendChild(centerCard);
    doc.body.appendChild(protoRow);
    doc.body.appendChild(statusLine);
    doc.body.appendChild(form);

    const refresh = () => {
      if (!activePipWindow || activePipWindow.closed) {
        closeFloatingPiP();
        return;
      }
      const now = new Date();
      clockSpan.textContent = now.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

      const pom = usePomodoroStore.getState();
      pomTimeEl.textContent = formatPomodoroTime(pom.timeLeft);
      const modeName = pom.pomodoroMode === 'foco' ? `Foco · ${pom.focusTag || 'Geral'}` : 'Pausa';
      pomLabelEl.textContent = `${modeName} · ${pom.isRunning ? 'Em andamento' : 'Pausado'}`;
      pomToggleBtn.textContent = pom.isRunning ? '⏸ Pausar' : '▶ Foco';
    };

    refresh();
    pipInterval = setInterval(refresh, 1000);

    pipWin.addEventListener('pagehide', () => {
      closeFloatingPiP();
    });

    useTelemetryStore.getState().recordEvent({
      type: 'system',
      name: 'pip_window',
      status: 'ok',
      summary: 'Mini-janela flutuante (Document PiP) ativada'
    });

    return { ok: true };
  } catch (err) {
    closeFloatingPiP();
    return {
      ok: false,
      reason: 'error',
      message: err?.message || 'Não foi possível abrir a janela flutuante.'
    };
  }
}
