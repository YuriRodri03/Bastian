// src/services/bastian/textCommands.js
import { norm, parseValor } from './helpers';
import {
  resolveLocalAppKey,
  LOCAL_APP_LABELS,
  resolveMediaAction,
  MEDIA_ACTION_LABELS
} from '../desktopBridge';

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

  // 0. Briefing Executivo do Dia e Revisão Semanal
  const fullNorm = norm(input);
  if (
    ['revisao semanal', 'revisao da semana', 'resumo semanal', 'resumo da semana', 'semana'].includes(fullNorm) ||
    (head === 'revisao' && norm(rest).includes('semana'))
  ) {
    return {
      kind: 'tool',
      toolName: 'gerar_revisao_semanal',
      args: {},
      label: 'Abrir Revisão Semanal Executiva'
    };
  }

  if (
    ['briefing', 'atualizar', 'atualiza', 'radar'].includes(head) ||
    ['meu dia', 'bom dia', 'resumo do dia', 'briefing do dia'].includes(fullNorm)
  ) {
    return {
      kind: 'tool',
      toolName: 'gerar_briefing_dia',
      args: { incluir_web: true },
      label: 'Abrir Briefing Executivo do Dia'
    };
  }

  // 0a. Protocolos de 1 Comando ("protocolo manha", "protocolo foco 50 codigo", "protocolo treino", "encerrar dia")
  if (
    head === 'protocolo' ||
    ['encerrar dia', 'fechar dia', 'protocolo manha', 'protocolo foco', 'protocolo treino'].includes(fullNorm)
  ) {
    const alvo = head === 'protocolo' ? norm(rest) : fullNorm;
    if (/(manha|morning)/.test(alvo)) {
      return {
        kind: 'tool',
        toolName: 'executar_protocolo',
        args: { protocolo: 'manha' },
        label: 'Ativar Protocolo Manhã (Briefing Executivo)'
      };
    }
    if (/(foco|deep ?work|estudo)/.test(alvo)) {
      const minMatch = alvo.match(/(\d{1,3})/);
      const minutos = minMatch ? Math.min(120, Math.max(5, Number(minMatch[1]))) : 25;
      return {
        kind: 'tool',
        toolName: 'executar_protocolo',
        args: { protocolo: 'foco', minutos },
        label: `Ativar Protocolo Foco (${minutos} min Deep Work + Privacidade)`
      };
    }
    if (/(treino|academia|workout)/.test(alvo)) {
      return {
        kind: 'tool',
        toolName: 'executar_protocolo',
        args: { protocolo: 'treino' },
        label: 'Ativar Protocolo Treino (Modo Guiado)'
      };
    }
    if (/(encerrar|fechar|noite)/.test(alvo)) {
      return {
        kind: 'tool',
        toolName: 'executar_protocolo',
        args: { protocolo: 'encerrar_dia' },
        label: 'Ativar Protocolo Encerrar Dia'
      };
    }
  }

  // 0a-2. Modo HUD Tela Cheia e Diagnóstico dos Sistemas
  if (['hud', 'modo hud', 'desk mode', 'tela cheia'].includes(fullNorm)) {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'abrir_hud' },
      label: 'Abrir Modo HUD Tela Cheia (J.A.R.V.I.S.)'
    };
  }
  if (['diagnostico', 'status', 'status dos sistemas', 'telemetria'].includes(fullNorm)) {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'abrir_diagnostico' },
      label: 'Abrir Painel de Diagnóstico dos Sistemas'
    };
  }

  // 0b. Hábitos diários ("habito água" / "marcar habito leitura")
  if (['habito', 'habitos'].includes(head) && rest) {
    return {
      kind: 'tool',
      toolName: 'gerenciar_habito',
      args: { acao: 'marcar', nome: rest },
      label: `Marcar hábito "${rest}" como feito hoje`
    };
  }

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

  // 8. Memória de longo prazo (memorizar / esquecer / abrir memórias)
  if (['memorizar', 'memorize', 'grava', 'gravar'].includes(head) && rest) {
    return {
      kind: 'tool',
      toolName: 'memorizar_fato',
      args: { fato: rest, categoria: 'geral' },
      label: `Memorizar: "${rest}"`
    };
  }

  if (['esquecer', 'esqueca'].includes(head) && rest) {
    return {
      kind: 'tool',
      toolName: 'esquecer_fato',
      args: { termo_ou_id: rest },
      label: `Esquecer memória: "${rest}"`
    };
  }

  if (['memorias', 'memoria'].includes(head) && !rest) {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'abrir_memorias' },
      label: 'Abrir painel de memórias do Bastian'
    };
  }

  // 9. Controle do Pomodoro por texto
  if (['foco', 'pomodoro'].includes(head)) {
    const restNorm = norm(rest);
    if (['pausar', 'parar', 'pause', 'stop'].includes(restNorm)) {
      return {
        kind: 'tool',
        toolName: 'controlar_sistema',
        args: { acao: 'pomodoro_pausar' },
        label: 'Pausar timer Pomodoro'
      };
    }
    if (['resetar', 'reiniciar', 'reset'].includes(restNorm)) {
      return {
        kind: 'tool',
        toolName: 'controlar_sistema',
        args: { acao: 'pomodoro_resetar' },
        label: 'Resetar timer Pomodoro'
      };
    }
    const minutos = rest ? Math.round(parseValor(rest)) : 0;
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: {
        acao: 'pomodoro_iniciar',
        modo: 'foco',
        ...(minutos > 0 ? { minutos } : {})
      },
      label: minutos > 0 ? `Iniciar foco de ${minutos} min` : 'Iniciar timer Pomodoro'
    };
  }

  // 10. Modo privacidade (ocultar/mostrar valores financeiros)
  if (['privacidade', 'ocultar', 'esconder', 'mostrar'].includes(head)) {
    const restNorm = norm(rest);
    let ativar;
    if (head === 'ocultar' || head === 'esconder' || ['on', 'ativar', 'sim', 'ligar'].includes(restNorm)) {
      ativar = true;
    } else if (head === 'mostrar' || ['off', 'desativar', 'nao', 'desligar'].includes(restNorm)) {
      ativar = false;
    }
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'modo_privacidade', ...(typeof ativar === 'boolean' ? { ativar } : {}) },
      label:
        ativar === true
          ? 'Ativar modo privacidade (ocultar valores)'
          : ativar === false
          ? 'Desativar modo privacidade (mostrar valores)'
          : 'Alternar modo privacidade'
    };
  }

  // 11. Controles nativos do Bastian Desktop (Windows/Tauri)
  if (fullNorm === 'minimizar' || fullNorm === 'minimizar janela') {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'minimizar_janela' },
      label: 'Minimizar janela do Bastian'
    };
  }

  if (
    fullNorm === 'sempre no topo' ||
    fullNorm === 'fixar janela' ||
    fullNorm === 'desafixar janela'
  ) {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: {
        acao: 'sempre_no_topo',
        ...(fullNorm === 'desafixar janela' ? { ativar: false } : {})
      },
      label: fullNorm === 'desafixar janela' ? 'Desafixar janela do topo' : 'Alternar Sempre no Topo'
    };
  }

  if (fullNorm === 'minimizar para bandeja' || fullNorm === 'ocultar na bandeja' || fullNorm === 'bandeja') {
    return {
      kind: 'tool',
      toolName: 'controlar_sistema',
      args: { acao: 'minimizar_bandeja' },
      label: 'Ocultar Bastian na bandeja do Windows'
    };
  }

  const mediaAction = resolveMediaAction(fullNorm);
  if (mediaAction) {
    return {
      kind: 'tool',
      toolName: 'controlar_pc_midia',
      args: { acao: mediaAction },
      label: MEDIA_ACTION_LABELS[mediaAction] || 'Controlar mídia do PC'
    };
  }

  if (['abrir', 'iniciar', 'executar'].includes(head) && rest) {
    const appKey = resolveLocalAppKey(rest);
    if (appKey) {
      return {
        kind: 'tool',
        toolName: 'abrir_app_pc',
        args: { app: appKey },
        label: `Abrir ${LOCAL_APP_LABELS[appKey] || rest} no PC`
      };
    }
  }

  // 12. Busca na web via Bastian (Gemini grounding + Stage visual)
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
