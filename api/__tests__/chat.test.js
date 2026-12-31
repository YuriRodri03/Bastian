import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const mockGetUser = vi.fn();

vi.mock('@supabase/supabase-js', () => ({
  createClient: vi.fn(() => ({
    auth: {
      getUser: mockGetUser
    }
  }))
}));

import handler, { formatGeminiError, parseGeminiCandidate } from '../chat';

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    }
  };
  return res;
};

describe('api/chat.js', () => {
  const originalEnv = { ...process.env };
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
    process.env = {
      ...originalEnv,
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_ANON_KEY: 'anon-key',
      GEMINI_API_KEY: '  fake-key-123  '
    };
    delete process.env.GEMINI_CHAT_MODEL;
    mockGetUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
    globalThis.fetch = originalFetch;
  });

  it('extrai texto e functionCalls de uma resposta do Gemini', () => {
    const parsed = parseGeminiCandidate({
      candidates: [
        {
          content: {
            role: 'model',
            parts: [
              { text: 'Vou consultar suas finanças agora.' },
              { functionCall: { name: 'consultar_dados', args: { entidade: 'financas' } } }
            ]
          }
        }
      ]
    });

    expect(parsed.text).toBe('Vou consultar suas finanças agora.');
    expect(parsed.functionCalls).toEqual([
      { id: 'call-1', name: 'consultar_dados', args: { entidade: 'financas' } }
    ]);
    expect(parsed.modelContent.role).toBe('model');
  });

  it('filtra partes thought=true do texto visível, mas preserva modelContent intacto com thoughtSignature', () => {
    const candidate = {
      role: 'model',
      parts: [
        { text: 'Raciocínio interno secreto...', thought: true, thoughtSignature: 'sig-abc' },
        { functionCall: { id: 'fc-99', name: 'consultar_dados', args: { entidade: 'financas' } } },
        { text: 'Consultando suas finanças, senhor.' }
      ]
    };
    const parsed = parseGeminiCandidate({ candidates: [{ content: candidate }] });

    expect(parsed.text).toBe('Consultando suas finanças, senhor.');
    expect(parsed.functionCalls).toEqual([
      { id: 'fc-99', rawId: 'fc-99', name: 'consultar_dados', args: { entidade: 'financas' } }
    ]);
    expect(parsed.modelContent).toBe(candidate);
  });

  it('formata erros da Gemini API em diagnósticos claros sem expor segredos', () => {
    const err401 = formatGeminiError(
      400,
      JSON.stringify({ error: { code: 400, message: 'API key not valid.', status: 'INVALID_ARGUMENT' } }),
      'gemini-3.5-flash-lite'
    );
    expect(err401).toContain('GEMINI_API_KEY');
    expect(err401).toContain('inválida');

    const err404 = formatGeminiError(
      404,
      JSON.stringify({ error: { code: 404, message: 'Model not found', status: 'NOT_FOUND' } }),
      'gemini-2.5-flash'
    );
    expect(err404).toContain('gemini-2.5-flash');
    expect(err404).toContain('indisponível');
  });

  it('usa gemini-3.5-flash-lite por padrão com chave sanitizada e faz fallback automático em 404', async () => {
    const calledUrls = [];
    const calledHeaders = [];
    globalThis.fetch = vi.fn(async (url, init) => {
      calledUrls.push(String(url));
      calledHeaders.push(init.headers);

      if (calledUrls.length === 1) {
        return {
          ok: false,
          status: 404,
          text: async () => JSON.stringify({ error: { code: 404, status: 'NOT_FOUND', message: 'Not found' } })
        };
      }

      return {
        ok: true,
        status: 200,
        json: async () => ({
          candidates: [{ content: { role: 'model', parts: [{ text: 'Olá, senhor!' }] } }]
        })
      };
    });

    const req = {
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: { contents: [{ role: 'user', parts: [{ text: 'Oi' }] }] }
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('sucesso');
    expect(res.body.model).toBe('gemini-helium');
    expect(res.body.text).toBe('Olá, senhor!');
    expect(calledUrls[0]).toContain('/models/gemini-3.5-flash-lite:generateContent');
    expect(calledUrls[1]).toContain('/models/gemini-helium:generateContent');
    expect(calledHeaders[0]['x-goog-api-key']).toBe('fake-key-123');
  });

  it('retorna missing_api_key quando GEMINI_API_KEY está vazia ou só com espaços', async () => {
    process.env.GEMINI_API_KEY = '   ';
    const req = {
      method: 'POST',
      headers: { authorization: 'Bearer valid-jwt' },
      body: { contents: [{ role: 'user', parts: [{ text: 'Oi' }] }] }
    };
    const res = createMockRes();

    await handler(req, res);

    expect(res.statusCode).toBe(200);
    expect(res.body.status).toBe('missing_api_key');
  });

  it('rejeita métodos diferentes de POST com 405', async () => {
    const res = createMockRes();
    await handler({ method: 'GET', headers: {} }, res);
    expect(res.statusCode).toBe(405);
    expect(res.body.status).toBe('erro');
  });

  it('rejeita requisições sem token Bearer com 401', async () => {
    const res = createMockRes();
    await handler({ method: 'POST', headers: {}, body: {} }, res);
    expect(res.statusCode).toBe(401);
    expect(res.body.status).toBe('erro');
  });
});
