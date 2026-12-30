import { describe, it, expect } from 'vitest';
import { parseTextCommand } from '../bastian/textCommands';

describe('parseTextCommand', () => {
  it('interpreta despesas com valor no início ou no fim e modo pendente', () => {
    expect(parseTextCommand('despesa 45,90 almoço')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'despesa',
        dados: { titulo: 'almoço', valor: 45.9, status: 'pago' }
      }
    });

    expect(parseTextCommand('gastei uber 22.50')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'despesa',
        dados: { titulo: 'uber', valor: 22.5, status: 'pago' }
      }
    });

    expect(parseTextCommand('pagar 120 internet')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'despesa',
        dados: { titulo: 'internet', valor: 120, status: 'pendente' }
      }
    });
  });

  it('interpreta receitas', () => {
    expect(parseTextCommand('receita 1500 freelance')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'receita',
        dados: { titulo: 'freelance', valor: 1500, status: 'pago' }
      }
    });
  });

  it('interpreta tarefas do Inbox e cartões do Kanban', () => {
    expect(parseTextCommand('tarefa revisar dissertação')).toMatchObject({
      toolName: 'registrar_dado',
      args: { entidade: 'inbox', dados: { titulo: 'revisar dissertação' } }
    });

    expect(parseTextCommand('kanban criar dashboard')).toMatchObject({
      toolName: 'registrar_dado',
      args: { entidade: 'kanban', dados: { titulo: 'criar dashboard', status: 'backlog' } }
    });
  });

  it('interpreta compromissos da Agenda com data e hora opcionais', () => {
    expect(parseTextCommand('agenda 9:30 reunião CAEN')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'agenda',
        dados: { titulo: 'reunião CAEN', hora: '09:30' }
      }
    });

    expect(parseTextCommand('agenda 2026-12-31 14:00 dentista')).toMatchObject({
      toolName: 'registrar_dado',
      args: {
        entidade: 'agenda',
        dados: { titulo: 'dentista', data: '2026-12-31', hora: '14:00' }
      }
    });
  });

  it('interpreta peso, sono, treino, pesquisa web e resumo financeiro', () => {
    expect(parseTextCommand('peso 78,4')).toMatchObject({
      toolName: 'registrar_dado',
      args: { entidade: 'peso', dados: { valor: 78.4 } }
    });

    expect(parseTextCommand('sono 7.5 profundo')).toMatchObject({
      toolName: 'registrar_dado',
      args: { entidade: 'sono', dados: { valor: 7.5, titulo: 'profundo' } }
    });

    expect(parseTextCommand('treino Treino A')).toMatchObject({
      toolName: 'registrar_dado',
      args: { entidade: 'treino_concluido', dados: { titulo: 'Treino A' } }
    });

    expect(parseTextCommand('buscar cotação do dólar')).toMatchObject({
      toolName: 'pesquisar_internet',
      args: { consulta: 'cotação do dólar', profundidade: 'rapida' }
    });

    expect(parseTextCommand('resumo')).toMatchObject({
      toolName: 'consultar_dados',
      args: { entidade: 'financas' }
    });
  });

  it('retorna null para vazio ou texto não reconhecido', () => {
    expect(parseTextCommand('')).toBeNull();
    expect(parseTextCommand('   ')).toBeNull();
    expect(parseTextCommand('qualquer texto solto')).toBeNull();
  });
});
