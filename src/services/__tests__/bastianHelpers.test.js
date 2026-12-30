import { describe, it, expect, beforeEach } from 'vitest';
import {
  norm,
  parseValor,
  normalizarData,
  limparMarkdown,
  resolverRegistro,
  resolverCategoriaFinanceira,
  confirmarAcaoDestrutiva,
  limparConfirmacoesPendentes,
  grupoDe,
  detectarIntencoesWeb,
  extrairCidadeDoClima
} from '../bastian/helpers';

describe('bastian helpers', () => {
  beforeEach(() => {
    limparConfirmacoesPendentes();
  });

  it('norm remove acentos, caixa alta e espaços extras', () => {
    expect(norm('  Finanças & Cartão  ')).toBe('financas & cartao');
  });

  it('parseValor aceita números, strings BR e valores inválidos', () => {
    expect(parseValor(42.5)).toBe(42.5);
    expect(parseValor('R$ 1.234,56')).toBe(1234.56);
    expect(parseValor('89.90')).toBe(89.9);
    expect(parseValor('abc')).toBe(0);
    expect(parseValor(null)).toBe(0);
  });

  it('normalizarData valida AAAA-MM-DD e rejeita formatos inválidos', () => {
    expect(normalizarData('2026-12-30', '2026-01-01')).toBe('2026-12-30');
    expect(normalizarData('', '2026-12-30')).toBe('2026-12-30');
    expect(() => normalizarData('amanhã', '2026-12-30')).toThrow(/Data inválida/);
  });

  it('limparMarkdown remove formatação sem quebrar palavras hifenizadas', () => {
    expect(limparMarkdown('**guarda-roupa** e _item_ # título')).toBe('guarda-roupa e _item_ # título');
    expect(limparMarkdown('## Resumo\n- **Dólar**: R$ 5,50')).toBe('Resumo\nDólar: R$ 5,50');
  });

  it('resolverRegistro encontra por id, exato, parcial e detecta ambiguidade', () => {
    const lista = [
      { id: 1, title: 'Conta de Luz' },
      { id: 2, title: 'Conta de Água' },
      { id: 3, title: 'Academia' }
    ];

    expect(resolverRegistro(lista, '2', (i) => i.title).id).toBe(2);
    expect(resolverRegistro(lista, 'academia', (i) => i.title).id).toBe(3);
    expect(resolverRegistro(lista, 'luz', (i) => i.title).id).toBe(1);
    expect(() => resolverRegistro(lista, 'conta', (i) => i.title, 'lançamento')).toThrow(/parecidos/);
    expect(() => resolverRegistro(lista, 'inexistente', (i) => i.title, 'lançamento')).toThrow(/Nenhum/);
  });

  it('resolverCategoriaFinanceira força tipo correto em categorias de investimento', () => {
    expect(resolverCategoriaFinanceira('Aporte de Investimento', 'receita')).toEqual({
      category: 'Aporte de Investimento',
      type: 'despesa'
    });
    expect(resolverCategoriaFinanceira('Rendimento de Investimento', 'despesa')).toEqual({
      category: 'Rendimento de Investimento',
      type: 'receita'
    });
    expect(resolverCategoriaFinanceira('Categoria Inventada', 'despesa')).toEqual({
      category: 'Outros',
      type: 'despesa'
    });
  });

  it('confirmarAcaoDestrutiva exige confirmação repetida dentro de 60s', () => {
    const t0 = 1_000_000;
    expect(confirmarAcaoDestrutiva('substituir_todas', t0)).toBe(false);
    expect(confirmarAcaoDestrutiva('substituir_todas', t0 + 10_000)).toBe(true);
    // Após consumir a confirmação, exige nova confirmação
    expect(confirmarAcaoDestrutiva('substituir_todas', t0 + 15_000)).toBe(false);
  });

  it('grupoDe mapeia sinônimos de entidades corretamente', () => {
    expect(grupoDe('gasto')).toBe('financas');
    expect(grupoDe('compromisso')).toBe('agenda');
    expect(grupoDe('ficha_treino')).toBe('ficha');
    expect(grupoDe('desconhecida')).toBeUndefined();
  });

  it('detectarIntencoesWeb identifica câmbio, selic, clima e notícias', () => {
    expect(detectarIntencoesWeb('qual a cotação do dólar hoje?')).toMatchObject({
      querCambio: true,
      querSelic: false,
      querClima: false
    });
    expect(detectarIntencoesWeb('clima em recife hoje')).toMatchObject({
      querClima: true,
      querNoticias: false
    });
    expect(detectarIntencoesWeb('taxa selic atual')).toMatchObject({
      querSelic: true
    });
  });

  it('extrairCidadeDoClima captura cidade após preposição e descarta termos genéricos', () => {
    expect(extrairCidadeDoClima('Como está o clima em São Paulo hoje?')).toBe('São Paulo');
    expect(extrairCidadeDoClima('previsão do tempo para Lisboa amanhã')).toBe('Lisboa');
    expect(extrairCidadeDoClima('vai chover aqui hoje?')).toBeNull();
  });
});
