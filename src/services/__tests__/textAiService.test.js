import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../lib/supabase', () => ({
  supabase: {
    from: () => ({}),
    functions: { invoke: async () => ({ data: null, error: null }) },
    auth: {
      getSession: async () => ({ data: { session: null } }),
      getUser: async () => ({ data: { user: null } })
    }
  }
}));

import { buildGeminiHistory, enviarMensagemTextoBastian } from '../bastian/textAiService';
import { usePomodoroStore } from '../../store/usePomodoroStore';
import { useMemoryStore } from '../../store/useMemoryStore';
import { useUiStore } from '../../store/useUiStore';

describe('Jarvis 3 — Cérebro IA por Texto (textAiService)', () => {
  beforeEach(() => {
    usePomodoroStore.getState().switchMode('foco');
    usePomodoroStore.getState().setCustomDuration(25 * 60);
    useUiStore.getState().setPrivacyMode(false);
    useMemoryStore.getState().reset();
    useMemoryStore.setState({ storageMode: 'local' });
  });

  it('converte histórico de UI para formato Gemini preservando papéis e ignorando avisos de erro', () => {
    const out = buildGeminiHistory([
      { role: 'assistant', text: 'Mensagem inicial órfã' },
      { role: 'user', text: 'Oi Bastian' },
      { role: 'assistant', text: 'Falha ao consultar o cérebro IA.', status: 'erro' },
      { role: 'user', text: 'Tenta de novo' },
      { role: 'assistant', text: 'Pois não, senhor.', status: 'sucesso' },
      { role: 'user', text: '   ' }
    ]);
    expect(out).toEqual([
      { role: 'user', parts: [{ text: 'Oi Bastian' }, { text: 'Tenta de novo' }] },
      { role: 'model', parts: [{ text: 'Pois não, senhor.' }] }
    ]);
  });

  it('executa loop agêntico de function calling e devolve resposta final do Gemini', async () => {
    let callCount = 0;
    const mockFetch = vi.fn(async (_url, init) => {
      callCount += 1;
      const body = JSON.parse(init.body);

      if (callCount === 1) {
        return {
          ok: true,
          json: async () => ({
            status: 'sucesso',
            text: '',
            functionCalls: [
              { id: 'c1', name: 'controlar_sistema', args: { acao: 'pomodoro_iniciar', modo: 'foco', minutos: 45 } }
            ],
            modelContent: {
              role: 'model',
              parts: [{ functionCall: { name: 'controlar_sistema', args: { acao: 'pomodoro_iniciar', modo: 'foco', minutos: 45 } } }]
            }
          })
        };
      }

      // Garante que a resposta da ferramenta foi enviada no turno 2
      const lastTurn = body.contents[body.contents.length - 1];
      expect(lastTurn.parts[0].functionResponse.name).toBe('controlar_sistema');
      expect(lastTurn.parts[0].functionResponse.response.tempo_restante).toBe('45:00');

      return {
        ok: true,
        json: async () => ({
          status: 'sucesso',
          text: 'Foco de 45 minutos iniciado, senhor.',
          functionCalls: []
        })
      };
    });

    const statuses = [];
    const res = await enviarMensagemTextoBastian('Inicia um foco de 45 minutos', {
      fetchImpl: mockFetch,
      onToolStatus: (s) => statuses.push(s.name)
    });

    expect(res.status).toBe('sucesso');
    expect(res.mode).toBe('gemini');
    expect(res.text).toBe('Foco de 45 minutos iniciado, senhor.');
    expect(res.executedTools).toHaveLength(1);
    expect(res.executedTools[0].name).toBe('controlar_sistema');
    expect(usePomodoroStore.getState().isRunning).toBe(true);
    expect(statuses).toContain('controlar_sistema');
  });

  it('usa fallback local automático para atalhos diretos quando falta GEMINI_API_KEY', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        status: 'missing_api_key',
        mensagem: 'Configure GEMINI_API_KEY na Vercel.'
      })
    }));

    const res = await enviarMensagemTextoBastian('memorizar meta de reserva 15 mil', {
      fetchImpl: mockFetch
    });

    expect(res.status).toBe('sucesso');
    expect(res.mode).toBe('local_fallback');
    expect(useMemoryStore.getState().memories).toHaveLength(1);
  });

  it('retorna aviso claro para perguntas abertas quando GEMINI_API_KEY não está configurada', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        status: 'missing_api_key',
        mensagem: 'Configure GEMINI_API_KEY na Vercel.'
      })
    }));

    const res = await enviarMensagemTextoBastian('Quanto posso economizar se cortar delivery?', {
      fetchImpl: mockFetch
    });

    expect(res.status).toBe('missing_api_key');
    expect(res.text).toContain('GEMINI_API_KEY');
  });

  it('envia inlineData e prompt padrão de comprovante quando recebe imagem sem texto', async () => {
    let capturedBody = null;
    const mockFetch = vi.fn(async (_url, init) => {
      capturedBody = JSON.parse(init.body);
      return {
        ok: true,
        json: async () => ({
          status: 'sucesso',
          text: 'Comprovante PIX de R$ 42,50 analisado.',
          functionCalls: []
        })
      };
    });

    const res = await enviarMensagemTextoBastian('', {
      image: { mimeType: 'image/jpeg', base64: 'dGVzdGU=' },
      fetchImpl: mockFetch
    });

    expect(res.status).toBe('sucesso');
    const lastTurn = capturedBody.contents[capturedBody.contents.length - 1];
    expect(lastTurn.parts[0]).toEqual({
      inlineData: { mimeType: 'image/jpeg', data: 'dGVzdGU=' }
    });
    expect(lastTurn.parts[1].text).toContain('comprovante PIX');
  });
});
