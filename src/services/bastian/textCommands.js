// src/services/bastian/textCommands.js
import { norm, parseValor } from './helpers';

/**
 * Interpreta um comando em texto livre digitado no Command Palette (Ctrl+K)
 * e converte em uma ação estruturada executável pelo Bastian.
 *
 * Exemplos aceitos:
 * - "despesa 45,90 almoço" / "gastei 30 uber"
 * - "receita 1200 freelance" / "recebi 500 pix"
 * - "tarefa revisar relatório" / "inbox comprar café"
 * - "kanban finalizar dashboard"
 * - "agenda 14:30 reunião orientador" / "agenda 2026-12-31 09:00 dentista"
 * - "peso 78,5" / "sono 7.5" / "treino Treino A"
 * - "buscar cotação do dólar" / "pesquisar clima em Fortaleza"
 * - "resumo" / "saldo"
 */
export const parseTextCommand = (rawInput = '') => {
  const input = String(rawInput).trim();
  if (!input) return null;

  const firstSpace = input.search(/\s/);
  const head = norm(firstSpace === -1 ? input : input.slice(0, firstSpace));
  const rest = firstSpace === -1 ? '' : input.slice(firstSpace + 1).trim();

  // 1. Consulta rápida de resumo / saldo
  if (['resumo', 'saldo', 'financas', 'extrato'].includes(head) && !rest) {
    return {
      kind: 'tool',
      toolName: 'consultar_dados',
      args: { entidade: 'financas' },
      label: 'Consultar resumo financeiro'
    };
  }

  // 2. Despesa / gasto
  if (['despesa', 'gasto', 'gastei', 'paguei', 'pagar'].includes(head) && rest) {
    const tokens = rest.split(/\s+/);
    const valFirst = parseValor(tokens[0]);
    let valor = 0;
    let descricao = '';

    if (valFirst > 0 && /\d/.test(tokens[0])) {
      valor = valFirst;
      descricao = tokens.slice(1).join(' ').trim();
    } else {
      const valLast = parseValor(tokens[tokens.length - 1]);
      if (valLast > 0 && /\d/.test(tokens[tokens.length - 1])) {
        valor = valLast;
        descricao = tokens.slice(0, -1).join(' ').trim();
      }
    }

    if (valor > 0) {
      const pendente = head === 'pagar';
      return {
        kind: 'tool',
        toolName: 'registrar_dado',
        args: {
          entidade: 'despesa',
          dados: {
            titulo: descricao || 'Despesa rápida',
            valor,
            status: pendente ? 'pendente' : 'pago'
          }
        },
        label: `Registrar despesa de R$ ${valor.toFixed(2)}${descricao ? ` (${descricao})` : ''}`
      };
    }
  }

  // 3. Receita / ganho
  if (['receita', 'ganho', 'recebi', 'ganhei'].includes(head) && rest) {
    const tokens = rest.split(/\s+/);
    const valFirst = parseValor(tokens[0]);
    let valor = 0;
    let descricao = '';

    if (valFirst > 0 && /\d/.test(tokens[0])) {
      valor = valFirst;
      descricao = tokens.slice(1).join(' ').trim();
    } else {
      const valLast = parseValor(tokens[tokens.length - 1]);
      if (valLast > 0 && /\d/.test(tokens[tokens.length - 1])) {
        valor = valLast;
        descricao = tokens.slice(0, -1).join(' ').trim();
      }
    }

    if (valor > 0) {
      return {
        kind: 'tool',
        toolName: 'registrar_dado',
        args: {
          entidade: 'receita',
          dados: {
            titulo: descricao || 'Receita rápida',
            valor,
            status: 'pago'
          }
        },
        label: `Registrar receita de R$ ${valor.toFixed(2)}${descricao ? ` (${descricao})` : ''}`
      };
    }
  }

  // 4. Tarefa no Inbox
  if (['tarefa', 'inbox', 'todo', 'lembrar'].includes(head) && rest) {
    return {
      kind: 'tool',
      toolName: 'registrar_dado',
      args: {
        entidade: 'inbox',
        dados: { titulo: rest }
      },
      label: `Adicionar tarefa no Inbox: "${rest}"`
    };
  }

  // 5. Cartão no Kanban
  if (['kanban', 'projeto'].includes(head) && rest) {
    return {
      kind: 'tool',
      toolName: 'registrar_dado',
      args: {
        entidade: 'kanban',
        dados: { titulo: rest, status: 'backlog' }
      },
      label: `Criar cartão no Kanban: "${rest}"`
    };
  }

  // 6. Compromisso na Agenda (aceita data ISO e/ou hora HH:MM opcionais no início)
  if (['agenda', 'evento', 'compromisso', 'agendar'].includes(head) && rest) {
    let restante = rest;
    let data;
    let hora;

    const matchData = restante.match(/^(\d{4}-\d{2}-\d{2})\s+(.+)$/);
    if (matchData) {
      data = matchData[1];
      restante = matchData[2].trim();
    }

    const matchHora = restante.match(/^(\d{1,2}:\d{2})\s+(.+)$/);
    if (matchHora) {
      const [h, m] = matchHora[1].split(':');
      hora = `${h.padStart(2, '0')}:${m}`;
      restante = matchHora[2].trim();
    }

    return {
      kind: 'tool',
      toolName: 'registrar_dado',
      args: {
        entidade: 'agenda',
        dados: {
          titulo: restante,
          ...(data ? { data } : {}),
          ...(hora ? { hora } : {})
        }
      },
      label: `Agendar "${restante}"${data ? ` em ${data}` : ''}${hora ? ` às ${hora}` : ''}`
    };
  }

  // 7. Saúde: peso, sono, treino
  if (head === 'peso' && rest) {
    const valor = parseValor(rest);
    if (valor > 0) {
      return {
        kind: 'tool',
        toolName: 'registrar_dado',
        args: { entidade: 'peso', dados: { valor } },
        label: `Registrar peso: ${valor} kg`
      };
    }
  }

  if (head === 'sono' && rest) {
    const tokens = rest.split(/\s+/);
    const valor = parseValor(tokens[0]);
    const nota = tokens.slice(1).join(' ').trim() || 'Registro rápido';
    if (valor > 0) {
      return {
        kind: 'tool',
        toolName: 'registrar_dado',
        args: { entidade: 'sono', dados: { valor, titulo: nota } },
        label: `Registrar sono: ${valor}h`
      };
    }
  }

  if (head === 'treino' && rest) {
    return {
      kind: 'tool',
      toolName: 'registrar_dado',
      args: { entidade: 'treino_concluido', dados: { titulo: rest } },
      label: `Concluir treino: "${rest}"`
    };
  }

  // 8. Busca na web via Bastian (Gemini grounding + Stage visual)
  if (['buscar', 'pesquisar', 'web', 'clima', 'dolar', 'selic', 'noticias'].includes(head)) {
    const consulta = ['buscar', 'pesquisar', 'web'].includes(head) ? rest : input;
    if (consulta) {
      return {
        kind: 'tool',
        toolName: 'pesquisar_internet',
        args: { consulta, profundidade: 'rapida' },
        label: `Pesquisar na web: "${consulta}"`
      };
    }
  }

  return null;
};
