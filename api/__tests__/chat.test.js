import { describe, it, expect } from 'vitest';
import handler, { parseGeminiCandidate } from '../chat';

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
