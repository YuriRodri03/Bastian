import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import handler, {
  getAgoraFortaleza,
  extrairPushSubscription,
  janelaResumoAtiva,
  isPermanentPushSubscriptionError
} from '../cron';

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

describe('api/cron helpers', () => {
  it('converte UTC para America/Fortaleza (UTC-3) corretamente incluindo virada de dia', () => {
    // 2026-12-30T10:05:00Z = 07:05 em Fortaleza
    const manha = getAgoraFortaleza(0, Date.UTC(2026, 11, 30, 10, 5, 0));
    expect(manha).toEqual({
      dataISO: '2026-12-30',
      hora: 7,
      minuto: 5,
      hhmm: '07:05'
    });

    // 2026-12-31T02:45:00Z = 23:45 em Fortaleza (dia 30) -> +30 min = 00:15 do dia 31
    const baseVirada = Date.UTC(2026, 11, 31, 2, 45, 0);
    expect(getAgoraFortaleza(0, baseVirada)).toEqual({
      dataISO: '2026-12-30',
      hora: 23,
      minuto: 45,
      hhmm: '23:45'
    });
    expect(getAgoraFortaleza(30, baseVirada)).toEqual({
      dataISO: '2026-12-31',
      hora: 0,
      minuto: 15,
      hhmm: '00:15'
    });
  });

  it('extrairPushSubscription aceita formato JSON novo, formato legado e rejeita inválidos', () => {
    const novo = {
      subscription: {
        endpoint: 'https://push.example/1',
        keys: { p256dh: 'pub', auth: 'sec' }
      }
    };
    expect(extrairPushSubscription(novo)).toEqual(novo.subscription);

    const legado = {
      endpoint: 'https://push.example/2',
      p256dh_key: 'pub2',
      auth_key: 'sec2'
    };
    expect(extrairPushSubscription(legado)).toEqual({
      endpoint: 'https://push.example/2',
      keys: { p256dh: 'pub2', auth: 'sec2' }
    });

    expect(extrairPushSubscription({ endpoint: 'https://incompleto' })).toBeNull();
    expect(extrairPushSubscription(null)).toBeNull();
  });

  it('janelaResumoAtiva respeita janela de 45 min com deduplicação e 15 min no fallback', () => {
    expect(janelaResumoAtiva({ hora: 7, minuto: 35 }, 7, true)).toBe(true);
    expect(janelaResumoAtiva({ hora: 7, minuto: 35 }, 7, false)).toBe(false);
    expect(janelaResumoAtiva({ hora: 7, minuto: 10 }, 7, false)).toBe(true);
    expect(janelaResumoAtiva({ hora: 18, minuto: 44 }, 18, true)).toBe(true);
    expect(janelaResumoAtiva({ hora: 18, minuto: 45 }, 18, true)).toBe(false);
    expect(janelaResumoAtiva({ hora: 8, minuto: 5 }, 7, true)).toBe(false);
  });

  it('isPermanentPushSubscriptionError classifica 403/404/410 como permanentes e ignora erros transitórios', () => {
    expect(isPermanentPushSubscriptionError(403)).toBe(true);
    expect(isPermanentPushSubscriptionError(404)).toBe(true);
    expect(isPermanentPushSubscriptionError(410)).toBe(true);
    expect(isPermanentPushSubscriptionError(429)).toBe(false);
    expect(isPermanentPushSubscriptionError(500)).toBe(false);
    expect(isPermanentPushSubscriptionError(503)).toBe(false);
    expect(isPermanentPushSubscriptionError(undefined)).toBe(false);
  });
});

describe('api/cron handler auth', () => {
  const originalSecret = process.env.CRON_SECRET;

  beforeEach(() => {
    process.env.CRON_SECRET = 'segredo-de-teste';
  });

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = originalSecret;
  });

  it('retorna 401 quando Authorization está ausente ou incorreto', async () => {
    const res1 = createMockRes();
    await handler({ headers: {} }, res1);
    expect(res1.statusCode).toBe(401);

    const res2 = createMockRes();
    await handler({ headers: { authorization: 'Bearer errado' } }, res2);
    expect(res2.statusCode).toBe(401);
  });
});
