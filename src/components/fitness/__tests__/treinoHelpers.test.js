import { describe, it, expect } from 'vitest';
import {
  combinaComMedida,
  parseSleepLog,
  parseMoodLog,
  parseWorkoutLog,
  porDataDesc
} from '../treinoHelpers';

describe('treinoHelpers', () => {
  describe('parseSleepLog', () => {
    it('extrai qualidade entre parênteses e nota após dois pontos', () => {
      expect(parseSleepLog({ title: 'Sono (Reparador): Dormi direto sem acordar' })).toEqual({
        quality: 'Reparador',
        note: 'Dormi direto sem acordar'
      });
    });

    it('extrai qualidade quando não há nota adicional', () => {
      expect(parseSleepLog({ title: 'Sono (Profundo)' })).toEqual({
        quality: 'Profundo',
        note: ''
      });
    });

    it('reconhece qualidade em formato legado sem parênteses', () => {
      expect(parseSleepLog({ title: 'Sono: Leve / Picado' })).toEqual({
        quality: 'Leve / Picado',
        note: ''
      });
      expect(parseSleepLog({ title: 'Sono: Acordei às 4h' })).toEqual({
        quality: null,
        note: 'Acordei às 4h'
      });
    });
  });

  describe('parseMoodLog', () => {
    it('extrai emoji, score, energia, tags e nota de um check-in completo', () => {
      const res = parseMoodLog({
        value: 4,
        title: '🙂 Focado / Produtivo: Energia: Alta • [Foco no Mestrado, Treino Pago] • Dia excelente'
      });
      expect(res.emoji).toBe('🙂');
      expect(res.label).toBe('Focado / Produtivo');
      expect(res.score).toBe(4);
      expect(res.energy).toBe('Alta');
      expect(res.tags).toEqual(['Foco no Mestrado', 'Treino Pago']);
      expect(res.note).toBe('Dia excelente');
    });

    it('usa fallback padrão quando o score é desconhecido e sem corpo', () => {
      const res = parseMoodLog({ value: null, title: '' });
      expect(res.emoji).toBe('🧠');
      expect(res.label).toBe('Check-in Mental');
      expect(res.tags).toEqual([]);
      expect(res.energy).toBeNull();
      expect(res.note).toBe('');
    });
  });

  describe('parseWorkoutLog', () => {
    it('separa título do treino e lista de exercícios', () => {
      expect(
        parseWorkoutLog({
          title: 'Treino A - Peito: Supino Reto 4x10 (60kg) • Crucifixo 3x12'
        })
      ).toEqual({
        title: 'Treino A - Peito',
        exercises: ['Supino Reto 4x10 (60kg)', 'Crucifixo 3x12']
      });
    });

    it('retorna lista vazia quando não há separador', () => {
      expect(parseWorkoutLog({ title: 'Corrida 5km' })).toEqual({
        title: 'Corrida 5km',
        exercises: []
      });
    });
  });

  describe('combinaComMedida e porDataDesc', () => {
    it('identifica logs de peso e medidas ignorando acentos e caixa', () => {
      expect(combinaComMedida({ type: 'peso', title: 'Peso Corporal' }, 'Peso')).toBe(true);
      expect(combinaComMedida({ type: 'medida', title: 'biceps dir.' }, 'Bíceps Dir.')).toBe(true);
      expect(combinaComMedida({ type: 'treino', title: 'Peso' }, 'Peso')).toBe(false);
    });

    it('ordena logs do mais recente para o mais antigo', () => {
      const logs = [
        { id: 'old', created_at: '2026-01-01T10:00:00Z' },
        { id: 'new', created_at: '2026-01-02T10:00:00Z' }
      ];
      expect([...logs].sort(porDataDesc).map((l) => l.id)).toEqual(['new', 'old']);
    });
  });
});
