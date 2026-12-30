import { describe, it, expect } from 'vitest';
import {
  EVENT_CATEGORIES,
  MAX_RECORRENCIAS,
  getCategoryStyle,
  sortEventsByTime,
  norm,
  porData,
  somarUmaHora,
  resumirTransacoes,
  gerarDatasRecorrentes
} from '../agendaHelpers';

describe('agendaHelpers', () => {
  describe('getCategoryStyle', () => {
    it('retorna o estilo correspondente para categorias conhecidas', () => {
      expect(getCategoryStyle('reuniao')).toBe(EVENT_CATEGORIES.reuniao);
      expect(getCategoryStyle('saude')).toBe(EVENT_CATEGORIES.saude);
    });

    it('faz fallback para evento quando a categoria é desconhecida', () => {
      expect(getCategoryStyle('desconhecida')).toBe(EVENT_CATEGORIES.evento);
      expect(getCategoryStyle(undefined)).toBe(EVENT_CATEGORIES.evento);
    });
  });

  describe('sortEventsByTime', () => {
    it('ordena eventos por horário crescente e coloca eventos sem hora no final', () => {
      const eventos = [
        { id: 1, time: '18:00' },
        { id: 2, time: '' },
        { id: 3, time: '09:30' },
        { id: 4 },
        { id: 5, time: '14:00' }
      ];
      const ordenados = sortEventsByTime(eventos);
      expect(ordenados.map((e) => e.id)).toEqual([3, 5, 1, 2, 4]);
      // Não muta o array original
      expect(eventos[0].id).toBe(1);
    });
  });

  describe('somarUmaHora', () => {
    it('soma 1 hora corretamente', () => {
      expect(somarUmaHora('09:30')).toBe('10:30');
      expect(somarUmaHora('22:15')).toBe('23:15');
    });

    it('limita o resultado em 23:59 para evitar virada de dia', () => {
      expect(somarUmaHora('23:30')).toBe('23:59');
      expect(somarUmaHora('23:59')).toBe('23:59');
    });

    it('retorna string vazia para entradas inválidas', () => {
      expect(somarUmaHora('')).toBe('');
      expect(somarUmaHora(null)).toBe('');
      expect(somarUmaHora('abc')).toBe('');
    });
  });

  describe('resumirTransacoes', () => {
    it('calcula receitas, despesas, saldo e flag de pendência', () => {
      const lista = [
        { type: 'receita', amount: 1500, status: 'pago' },
        { type: 'despesa', amount: 400.5, status: 'pago' },
        { type: 'despesa', amount: 100, status: 'pendente' }
      ];
      expect(resumirTransacoes(lista)).toEqual({
        receitas: 1500,
        despesas: 500.5,
        saldo: 999.5,
        temPendente: true
      });
    });

    it('lida com lista vazia', () => {
      expect(resumirTransacoes([])).toEqual({
        receitas: 0,
        despesas: 0,
        saldo: 0,
        temPendente: false
      });
    });
  });

  describe('gerarDatasRecorrentes', () => {
    it('gera ocorrências diárias inclusivas', () => {
      const res = gerarDatasRecorrentes('2026-05-01', '2026-05-04', 'daily');
      expect(res).toEqual({
        datas: ['2026-05-01', '2026-05-02', '2026-05-03', '2026-05-04'],
        truncado: false
      });
    });

    it('gera ocorrências semanais e mensais corretamente', () => {
      expect(gerarDatasRecorrentes('2026-05-01', '2026-05-16', 'weekly')).toEqual({
        datas: ['2026-05-01', '2026-05-08', '2026-05-15'],
        truncado: false
      });
      expect(gerarDatasRecorrentes('2026-01-10', '2026-03-10', 'monthly')).toEqual({
        datas: ['2026-01-10', '2026-02-10', '2026-03-10'],
        truncado: false
      });
    });

    it('trunca em MAX_RECORRENCIAS quando o intervalo excede o limite', () => {
      const res = gerarDatasRecorrentes('2026-01-01', '2028-12-31', 'daily');
      expect(res.datas).toHaveLength(MAX_RECORRENCIAS);
      expect(res.truncado).toBe(true);
    });

    it('retorna lista vazia para datas inválidas', () => {
      expect(gerarDatasRecorrentes('invalida', '2026-05-10', 'daily')).toEqual({
        datas: [],
        truncado: false
      });
    });
  });

  describe('norm e porData', () => {
    it('normaliza acentos e maiúsculas', () => {
      expect(norm('  Reunião Estratégica  ')).toBe('reuniao estrategica');
    });

    it('agrupa itens por chave de data ignorando itens sem data', () => {
      const mapa = porData(
        [
          { id: 1, date: '2026-05-01' },
          { id: 2, date: '2026-05-01' },
          { id: 3, date: null }
        ],
        (i) => i.date
      );
      expect(mapa.get('2026-05-01')).toHaveLength(2);
      expect(mapa.size).toBe(1);
    });
  });
});
