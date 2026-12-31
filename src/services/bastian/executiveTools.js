// src/services/bastian/executiveTools.js
import { useFinanceStore } from '../../store/useFinanceStore';
import { useAgendaStore } from '../../store/useAgendaStore';
import { useInboxStore } from '../../store/useInboxStore';
import { useKanbanStore } from '../../store/useKanbanStore';
import { useFitnessStore } from '../../store/useFitnessStore';
import { useStageStore } from '../../store/useStageStore';
import { usePomodoroStore, formatPomodoroTime } from '../../store/usePomodoroStore';
import { useMemoryStore } from '../../store/useMemoryStore';
import { useHabitStore, getHabitStreak } from '../../store/useHabitStore';
import { useGoalStore } from '../../store/useGoalStore';
import { useUiStore } from '../../store/useUiStore';
import { useTelemetryStore } from '../../store/useTelemetryStore';
import { getLocalTodayISO } from '../../store/storeHelpers';
import { buscarNaWebComGemini } from '../webSearchService';
import { playHudConfirm } from '../hudAudio';
import {
  CATEGORIA_APORTE,
  CATEGORIA_RENDIMENTO,
  CATEGORIA_RESGATE,
  normalizeDateISO,
  parseFaturaDescription,
  serializeFaturaDescription
} from '../../utils/financeUtils';
import {
  norm,
  parseValor,
  normalizarData,
  textoFinanca,
  textoTitulo,
  resolverRegistro,
  resolverCategoriaFinanceira,
  confirmarAcaoDestrutiva,
  grupoDe
} from './helpers';
import { abrirStageWeb, buscarFontesVisuais, buscarNaWeb } from './webSources';
import { gerarInsightsCruzados, montarBriefingDoDia, montarRevisaoSemanal } from './briefingEngine';
import { executeProtocol } from './protocolEngine';
import { simularCompraParcelada, simularInvestimento } from './scenarioSimulator';
import {
  isDesktopApp,
  minimizeDesktopWindow,
  setDesktopAlwaysOnTop,
  toggleDesktopAlwaysOnTop,
  hideDesktopToTray,
  openDesktopLocalApp,
  controlPcMedia,
  readDesktopClipboard,
  writeDesktopClipboard
} from '../desktopBridge';

const RESERVA_MINIMA = 300; // colchão mantido na sugestão de reserva
const vazio = (v) => !v || v.length === 0;

export const MUTACOES = new Set([
  'registrar_dado',
  'alterar_dado',
  'gerenciar_ficha_treino',
  'memorizar_fato',
  'esquecer_fato',
  'controlar_sistema',
  'gerenciar_habito',
  'executar_protocolo'
]);

/* ================================================================== */
/* Relatório executivo (mesmas regras de saldo/receita da tela)        */
/* ================================================================== */

export const gerarRelatorioExecutivo = () => {
  const dataHoje = getLocalTodayISO();
  const mesAtualPrefix = dataHoje.substring(0, 7);
  const horaAtual = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });

  const { transactions, balance, investedBalance, error: erroFinanceiro } = useFinanceStore.getState();
  const { agendaItems } = useAgendaStore.getState();
  const { inboxTasks } = useInboxStore.getState();
  const { tasks: kanbanTasks } = useKanbanStore.getState();
  const { healthLogs, fichasTreino } = useFitnessStore.getState();

  let receitasPagasMes = 0;
  let rendimentosMes = 0;
  let despesasOperacionaisPagasMes = 0;
  let contasAPagarMes = 0;
  let contasAReceberMes = 0;
  let aportesMes = 0;
  const gastosPorCategoria = {};

  transactions.forEach((t) => {
    const tDate = t.date ? normalizeDateISO(t.date) : '';
    if (!tDate.startsWith(mesAtualPrefix)) return;

    const val = Number(t.amount) || 0;
    const isPago = (t.status || 'pago') === 'pago';

    if (t.type === 'receita') {
      if (isPago) {
        if (t.category === CATEGORIA_RENDIMENTO) rendimentosMes += val; // vai direto à carteira, não é receita
        else if (t.category !== CATEGORIA_RESGATE) receitasPagasMes += val;
      } else if (t.category !== CATEGORIA_RENDIMENTO) {
        contasAReceberMes += val; // rendimento pendente não passa pela conta
      }
    } else if (t.type === 'despesa') {
      if (isPago) {
        if (t.category === CATEGORIA_APORTE) {
          aportesMes += val;
        } else {
          despesasOperacionaisPagasMes += val;
          gastosPorCategoria[t.category] = (gastosPorCategoria[t.category] || 0) + val;
        }
      } else {
        contasAPagarMes += val;
      }
    }
  });

  const balancoLiquidoMes = receitasPagasMes - despesasOperacionaisPagasMes;
  const saldoProjetadoFimDoMes = balance + contasAReceberMes - contasAPagarMes;
  const margemParaReserva = Math.max(0, saldoProjetadoFimDoMes - RESERVA_MINIMA);
  const r2 = (n) => Number((Number(n) || 0).toFixed(2));

  // Pendências mais próximas primeiro
  const pendentes = transactions
    .filter((t) => (t.status || 'pago') === 'pendente')
    .map((t) => ({ t, data: t.date ? normalizeDateISO(t.date) : '' }))
    .sort((a, b) => a.data.localeCompare(b.data));

  const contasPendentesLista = pendentes.slice(0, 12).map(({ t, data }) => ({
    id: t.id,
    descricao: textoFinanca(t),
    valor: t.amount,
    vencimento: t.date,
    atrasada: !!data && data < dataHoje,
    tipo: t.type
  }));

  const compromissosProximos = agendaItems
    .filter((e) => !e.is_completed && (e.date || '') >= dataHoje)
    .sort((a, b) => `${a.date}${a.time || ''}`.localeCompare(`${b.date}${b.time || ''}`))
    .slice(0, 15)
    .map((e) => ({ id: e.id, titulo: e.title, data: e.date, hora: e.time, categoria: e.category }));

  const tarefasPendentes = inboxTasks
    .filter((t) => !t.completed)
    .slice(0, 15)
    .map((t) => ({ id: t.id, titulo: t.title, data: t.date }));

  const projetosKanban = kanbanTasks.slice(0, 12).map((k) => ({ id: k.id, titulo: k.title, coluna: k.status }));

  // Assume healthLogs do mais recente para o mais antigo
  const logs = healthLogs || [];
  const ultimoPesoObj = logs.find((l) => l.type === 'peso');
  const ultimasMedidas = {};
  logs
    .filter((l) => l.type === 'medida')
    .forEach((m) => {
      if (!ultimasMedidas[m.title]) ultimasMedidas[m.title] = `${m.value}${m.unit || 'cm'}`;
    });

  return {
    data_hoje: dataHoje,
    hora_atual: horaAtual,
    ...(erroFinanceiro && {
      aviso_dados:
        'Falha ao carregar os lançamentos financeiros: os valores abaixo podem estar incompletos. Não os trate como definitivos.'
    }),
    resumo_financeiro: {
      saldo_atual_em_conta: r2(balance),
      total_investido_na_carteira: r2(investedBalance),
      receitas_pagas_no_mes: r2(receitasPagasMes),
      rendimentos_diretos_na_carteira_no_mes: r2(rendimentosMes),
      despesas_operacionais_pagas_no_mes: r2(despesasOperacionaisPagasMes),
      aportes_investidos_no_mes: r2(aportesMes),
      balanco_operacional_do_mes: r2(balancoLiquidoMes),
      contas_pendentes_a_pagar_no_mes: r2(contasAPagarMes),
      contas_a_receber_no_mes: r2(contasAReceberMes),
      saldo_projetado_apos_pagar_pendencias: r2(saldoProjetadoFimDoMes),
      sugestao_segura_para_guardar_na_reserva_agora: r2(margemParaReserva),
      gastos_por_categoria_no_mes: gastosPorCategoria,
      total_pendencias: pendentes.length,
      contas_pendentes_detalhadas: contasPendentesLista
    },
    produtividade: {
      compromissos_agenda: compromissosProximos,
      tarefas_inbox_pendentes: tarefasPendentes,
      quadro_kanban: projetosKanban
    },
    saude_fitness: {
      fichas_de_treino_atuais: fichasTreino,
      total_treinos_concluidos: logs.filter((l) => l.type === 'treino').length,
      ultimo_peso_kg: ultimoPesoObj ? ultimoPesoObj.value : null,
      medidas_corporais_atuais: ultimasMedidas,
      ultimos_registros_sono: logs.filter((l) => l.type === 'sono').slice(0, 5),
      ultimos_registros_humor: logs.filter((l) => l.type === 'humor').slice(0, 5)
    },
    memorias_longo_prazo: (useMemoryStore.getState().memories || []).slice(0, 30).map((m) => ({
      id: m.id,
      categoria: m.category,
      fato: m.content
    })),
    insights_proativos: gerarInsightsCruzados({
      transactions,
      agendaItems,
      inboxTasks,
      healthLogs: logs,
      fichasTreino,
      todayISO: dataHoje
    }).slice(0, 4),
    sistema: {
      modo_privacidade_valores: useUiStore.getState().privacyMode,
      tela_atual: useUiStore.getState().activeScreenContext,
      desktop_nativo: isDesktopApp(),
      pomodoro: {
        modo: usePomodoroStore.getState().pomodoroMode,
        rodando: usePomodoroStore.getState().isRunning,
        tempo_restante: formatPomodoroTime(usePomodoroStore.getState().timeLeft)
      }
    }
  };
};

export const hidratarStoresSeNecessario = async () => {
  const promises = [];
  if (vazio(useFinanceStore.getState().transactions)) promises.push(useFinanceStore.getState().fetchTransactions());
  if (vazio(useAgendaStore.getState().agendaItems)) promises.push(useAgendaStore.getState().fetchAgendaItems());
  if (vazio(useInboxStore.getState().inboxTasks)) promises.push(useInboxStore.getState().fetchInboxTasks());
  if (vazio(useKanbanStore.getState().tasks)) promises.push(useKanbanStore.getState().fetchKanbanTasks());
  if (vazio(useFitnessStore.getState().healthLogs)) promises.push(useFitnessStore.getState().fetchHealthLogs?.());
  if (vazio(useMemoryStore.getState().memories)) promises.push(useMemoryStore.getState().fetchMemories?.());
  if (promises.length > 0) await Promise.allSettled(promises);
};

/* ================================================================== */
/* Ferramentas da IA: cada uma DEVOLVE um resultado (nunca fica sem    */
/* resposta, senão a conversa ao vivo fica esperando)                  */
/* ================================================================== */

const gerenciarFichaTreino = (args, { exibirMensagem }) => {
  const fitness = useFitnessStore.getState();
  const acao = norm(args.acao || 'criar');
  const titulo = String(args.titulo || 'Nova Ficha de Treino').trim();
  const exercicios = Array.isArray(args.exercicios) ? args.exercicios : [];

  switch (acao) {
    case 'criar': {
      const ficha = fitness.addFichaTreino(titulo, exercicios);
      exibirMensagem(`💪 Ficha criada: ${ficha.title} (${ficha.exercicios.length} exercícios)`);
      return { status: 'sucesso', acao: 'ficha_criada_na_aba_treinos', ficha };
    }
    case 'substituir_todas': {
      if (!confirmarAcaoDestrutiva('substituir_todas')) {
        return {
          status: 'confirmacao_necessaria',
          mensagem:
            'Isto apaga TODAS as fichas de treino atuais. Pergunte ao Yuri se confirma e, somente se ele confirmar, repita exatamente a mesma chamada.'
        };
      }
      fitness.setFichasTreino([]);
      const ficha = fitness.addFichaTreino(titulo, exercicios);
      exibirMensagem(`🔥 Base de fichas recriada: ${ficha.title}`);
      return { status: 'sucesso', acao: 'base_substituida_e_ficha_criada', ficha };
    }
    case 'atualizar': {
      let ficha = fitness.updateFichaTreino(titulo, {
        title: titulo,
        exercicios: exercicios.length > 0 ? exercicios : undefined
      });
      if (!ficha) ficha = fitness.addFichaTreino(titulo, exercicios);
      exibirMensagem(`💪 Ficha atualizada: ${ficha.title}`);
      return { status: 'sucesso', ficha };
    }
    case 'deletar': {
      if (!fitness.deleteFichaTreino(titulo)) throw new Error(`Ficha "${titulo}" não encontrada.`);
      exibirMensagem(`🗑️ Ficha removida: ${titulo}`);
      return { status: 'sucesso', ficha_deletada: titulo };
    }
    default:
      throw new Error(`Ação de ficha desconhecida: "${args.acao}".`);
  }
};

const registrarDado = async (args, { exibirMensagem }) => {
  const entidade = norm(args.entidade);
  const dados = args.dados || args;
  const dataHoje = getLocalTodayISO();

  const tituloFinal = String(
    [dados.titulo, dados.title, dados.descricao, dados.description, dados.modalidade, dados.nome].find(
      (v) => v && String(v).trim()
    ) ?? 'Novo Registro'
  ).trim();
  const valor = parseValor(dados.valor ?? dados.amount ?? dados.peso ?? dados.duracao);
  const data = normalizarData(dados.data || dados.date, dataHoje);
  const hora = dados.hora || dados.time || null;
  const categoria = dados.categoria || dados.category || null;
  const statusFinal = norm(dados.status);

  // Lista de exercícios ou entidade de ficha: vira Ficha de Treino (e não tarefa do Inbox)
  if (
    ['ficha_treino', 'ficha'].includes(entidade) ||
    (Array.isArray(dados.exercicios) && dados.exercicios.length > 0)
  ) {
    const ficha = useFitnessStore.getState().addFichaTreino(tituloFinal, dados.exercicios || []);
    exibirMensagem(`💪 Ficha criada: ${ficha.title}`);
    return { status: 'sucesso', entidade: 'ficha_treino', ficha_criada: ficha };
  }

  switch (entidade) {
    case 'agenda':
    case 'evento':
    case 'compromisso': {
      const registro = await useAgendaStore.getState().addAgendaItem({
        title: tituloFinal,
        date: data,
        time: hora,
        category: categoria || 'evento'
      });
      exibirMensagem(`📅 Agenda: ${tituloFinal} (${data})`);
      return { status: 'sucesso', entidade: 'agenda', registro_criado: registro };
    }

    case 'inbox':
    case 'tarefa': {
      const registro = await useInboxStore.getState().addInboxTask(tituloFinal, data);
      exibirMensagem(`📥 Tarefa: ${tituloFinal}`);
      return { status: 'sucesso', entidade: 'inbox', registro_criado: registro };
    }

    case 'kanban':
    case 'projeto': {
      const coluna = ['backlog', 'in-progress', 'done'].includes(statusFinal) ? statusFinal : 'backlog';
      const registro = await useKanbanStore.getState().addTask(tituloFinal, coluna);
      exibirMensagem(`📋 Kanban: ${tituloFinal}`);
      return { status: 'sucesso', entidade: 'kanban', registro_criado: registro };
    }

    case 'despesa':
    case 'gasto':
    case 'receita':
    case 'ganho': {
      const tipoPedido = ['despesa', 'gasto'].includes(entidade) ? 'despesa' : 'receita';
      if (valor <= 0) throw new Error('Valor inválido: informe um valor maior que zero.');

      const { category, type } = resolverCategoriaFinanceira(categoria, tipoPedido);
      const registro = await useFinanceStore.getState().addTransaction({
        amount: valor,
        description: tituloFinal,
        type,
        category,
        date: data,
        status: statusFinal === 'pendente' ? 'pendente' : 'pago'
      });
      exibirMensagem(`${type === 'despesa' ? '💸 Despesa' : '📈 Receita'}: ${tituloFinal} (R$ ${valor.toFixed(2)})`);
      return {
        status: 'sucesso',
        entidade: type,
        categoria_usada: category,
        registro_criado: registro,
        novo_saldo: useFinanceStore.getState().balance
      };
    }

    case 'peso': {
      if (valor <= 0) throw new Error('Peso inválido.');
      await useFitnessStore.getState().addHealthLog('peso', 'Peso', valor, 'kg');
      exibirMensagem(`⚖️ Peso registrado: ${valor} kg`);
      return { status: 'sucesso', valor_kg: valor };
    }

    case 'treino':
    case 'treino_concluido': {
      const duracao = valor > 0 ? valor : 50;
      await useFitnessStore.getState().concluirFichaTreino(tituloFinal, duracao);
      exibirMensagem(`🏋️ Treino concluído: ${tituloFinal} (${duracao} min)`);
      return { status: 'sucesso', treino: tituloFinal };
    }

    case 'medida': {
      if (valor <= 0) throw new Error('Medida inválida.');
      await useFitnessStore.getState().addHealthLog('medida', tituloFinal, valor, 'cm');
      exibirMensagem(`📏 Medida (${tituloFinal}): ${valor} cm`);
      return { status: 'sucesso', medida: tituloFinal, valor_cm: valor };
    }

    case 'sono': {
      const horas = valor > 0 ? valor : 7.5;
      await useFitnessStore.getState().addHealthLog('sono', `Sono: ${tituloFinal}`, horas, 'h');
      exibirMensagem(`🌙 Sono registrado: ${horas}h (${tituloFinal})`);
      return { status: 'sucesso', horas_dormidas: horas };
    }

    case 'humor':
    case 'mente': {
      const nota = valor >= 1 && valor <= 5 ? valor : 4;
      await useFitnessStore.getState().addHealthLog('humor', `Humor: ${tituloFinal}`, nota, '/5');
      exibirMensagem(`🧠 Check-in Mental: ${nota}/5 (${tituloFinal})`);
      return { status: 'sucesso', nota };
    }

    default: {
      const registro = await useInboxStore.getState().addInboxTask(tituloFinal, data);
      exibirMensagem(`📥 Inbox: ${tituloFinal}`);
      return {
        status: 'sucesso',
        observacao: `Entidade "${args.entidade}" não reconhecida: salvo como tarefa no Inbox.`,
        registro_criado: registro
      };
    }
  }
};

const alterarDado = async (args, { exibirMensagem }) => {
  const acaoBruta = norm(args.acao);
  const acao = acaoBruta === 'excluir' ? 'deletar' : acaoBruta;
  const grupo = grupoDe(args.entidade);
  const rawId = args.id;
  const novos = args.dados || {};

  if (!grupo) throw new Error(`Entidade desconhecida: "${args.entidade}".`);

  const stores = {
    inbox: () => ({ lista: useInboxStore.getState().inboxTasks, texto: textoTitulo, rotulo: 'tarefa' }),
    agenda: () => ({ lista: useAgendaStore.getState().agendaItems, texto: textoTitulo, rotulo: 'compromisso' }),
    financas: () => ({ lista: useFinanceStore.getState().transactions, texto: textoFinanca, rotulo: 'lançamento' }),
    kanban: () => ({ lista: useKanbanStore.getState().tasks, texto: textoTitulo, rotulo: 'cartão' }),
    saude: () => ({
      lista: useFitnessStore.getState().healthLogs || [],
      texto: textoTitulo,
      rotulo: 'registro de saúde'
    })
  };
  const achar = () => {
    const { lista, texto, rotulo } = stores[grupo]();
    return resolverRegistro(lista, rawId, texto, rotulo);
  };

  /* ----------------------------- concluir ----------------------------- */
  if (acao === 'concluir') {
    switch (grupo) {
      case 'ficha': {
        const duracao = parseValor(novos.valor) || 50;
        await useFitnessStore.getState().concluirFichaTreino(rawId, duracao);
        exibirMensagem(`🏋️ Ficha concluída: ${rawId}`);
        break;
      }
      case 'inbox': {
        await useInboxStore.getState().toggleInboxTask(achar().id, false);
        exibirMensagem('✅ Tarefa concluída!');
        break;
      }
      case 'agenda': {
        await useAgendaStore.getState().toggleItemCompletion(achar().id, false);
        exibirMensagem('✅ Compromisso concluído!');
        break;
      }
      case 'financas': {
        const t = achar();
        if ((t.status || 'pago') === 'pago') {
          return { status: 'sucesso', acao: 'ja_estava_paga', registro: textoFinanca(t) };
        }
        await useFinanceStore.getState().toggleTransactionStatus(t.id);
        exibirMensagem('✅ Conta marcada como paga!');
        break;
      }
      case 'kanban': {
        await useKanbanStore.getState().moveTask(achar().id, 'done');
        exibirMensagem('✅ Projeto movido para Concluído!');
        break;
      }
      default:
        throw new Error(`Não é possível concluir "${args.entidade}".`);
    }
    return { status: 'sucesso', acao: 'concluido' };
  }

  /* ----------------------------- deletar ------------------------------ */
  if (acao === 'deletar') {
    let removido = String(rawId);
    switch (grupo) {
      case 'ficha':
        if (!useFitnessStore.getState().deleteFichaTreino(rawId)) throw new Error(`Ficha "${rawId}" não encontrada.`);
        break;
      case 'financas': {
        const t = achar();
        removido = textoFinanca(t);
        await useFinanceStore.getState().deleteTransaction(t.id);
        break;
      }
      case 'agenda': {
        const item = achar();
        removido = item.title;
        await useAgendaStore.getState().deleteAgendaItem(item.id);
        break;
      }
      case 'inbox': {
        const item = achar();
        removido = item.title;
        await useInboxStore.getState().deleteInboxTask(item.id);
        break;
      }
      case 'kanban': {
        const item = achar();
        removido = item.title;
        await useKanbanStore.getState().deleteTask(item.id);
        break;
      }
      case 'saude': {
        const item = achar();
        removido = item.title;
        await useFitnessStore.getState().deleteHealthLog(item.id);
        break;
      }
      default:
        throw new Error(`Não é possível excluir "${args.entidade}".`);
    }
    exibirMensagem(`🗑️ Removido: ${removido}`);
    return { status: 'sucesso', acao: 'deletado', removido };
  }

  /* ----------------------------- atualizar ---------------------------- */
  if (acao === 'atualizar') {
    const novoTitulo = novos.titulo || novos.title || novos.descricao;
    const novaData = novos.data || novos.date;
    const novaHora = novos.hora || novos.time;

    switch (grupo) {
      case 'ficha': {
        const ficha = useFitnessStore.getState().updateFichaTreino(rawId, {
          title: novoTitulo || rawId,
          exercicios: novos.exercicios
        });
        if (!ficha) throw new Error(`Ficha "${rawId}" não encontrada.`);
        exibirMensagem(`💪 Ficha atualizada: ${ficha.title}`);
        break;
      }
      case 'inbox': {
        const updates = {};
        if (novoTitulo) updates.title = novoTitulo;
        if (novaData) updates.date = normalizarData(novaData);
        await useInboxStore.getState().updateInboxTask(achar().id, updates);
        exibirMensagem('✏️ Tarefa atualizada!');
        break;
      }
      case 'agenda': {
        const updates = {};
        if (novoTitulo) updates.title = novoTitulo;
        if (novaData) updates.date = normalizarData(novaData);
        if (novaHora) updates.time = novaHora;
        await useAgendaStore.getState().updateAgendaItem(achar().id, updates);
        exibirMensagem('✏️ Compromisso atualizado!');
        break;
      }
      case 'financas': {
        const original = achar();
        const { mainTitle, items } = parseFaturaDescription(original.description, original.category);

        let { category, type } = original;
        if (novos.categoria) ({ category, type } = resolverCategoriaFinanceira(novos.categoria, original.type));

        let amount = Number(original.amount);
        if (novos.valor !== undefined) {
          amount = parseValor(novos.valor);
          if (amount <= 0) throw new Error('Valor inválido: informe um valor maior que zero.');
        }

        const statusNovo = norm(novos.status);
        await useFinanceStore.getState().updateTransaction({
          ...original,
          description: serializeFaturaDescription(novoTitulo ? String(novoTitulo).trim() : mainTitle, category, items),
          amount,
          type,
          category,
          date: novaData ? normalizarData(novaData, original.date) : original.date,
          status: ['pago', 'pendente'].includes(statusNovo) ? statusNovo : original.status
        });
        exibirMensagem('✏️ Transação atualizada!');
        break;
      }
      case 'kanban': {
        const card = achar();
        if (novos.status) await useKanbanStore.getState().moveTask(card.id, novos.status);
        if (novoTitulo) await useKanbanStore.getState().updateTask(card.id, { title: novoTitulo });
        exibirMensagem('🔄 Cartão Kanban atualizado.');
        break;
      }
      default:
        throw new Error(`Não é possível atualizar "${args.entidade}".`);
    }
    return { status: 'sucesso', acao: 'atualizado' };
  }

  throw new Error(`Ação desconhecida: "${args.acao}". Use concluir, deletar ou atualizar.`);
};

const ROTAS_SISTEMA = {
  dashboard: '/dashboard',
  inicio: '/dashboard',
  home: '/dashboard',
  painel: '/dashboard',
  financeiro: '/financeiro',
  financas: '/financeiro',
  dinheiro: '/financeiro',
  agenda: '/agenda',
  tarefas: '/agenda',
  kanban: '/agenda',
  calendario: '/agenda',
  treino: '/treino',
  treinos: '/treino',
  saude: '/treino',
  academia: '/treino'
};

const MODOS_POMODORO = {
  foco: 'foco',
  pausa_curta: 'pausa_curta',
  pausa: 'pausa_curta',
  curta: 'pausa_curta',
  pausa_longa: 'pausa_longa',
  longa: 'pausa_longa'
};

const controlarSistema = async (args, { exibirMensagem }) => {
  const acao = norm(args.acao);

  switch (acao) {
    case 'navegar': {
      const destinoRaw = norm(args.destino);
      const path = ROTAS_SISTEMA[destinoRaw];
      if (!path) {
        throw new Error(`Destino desconhecido: "${args.destino}". Use dashboard, financeiro, agenda ou treino.`);
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('bastian:navigate', { detail: { path } }));
      }
      exibirMensagem(`🧭 Abrindo ${path.replace('/', '')}...`);
      return { status: 'sucesso', acao: 'navegado', path };
    }

    case 'pomodoro_iniciar': {
      const pom = usePomodoroStore.getState();
      const modo = MODOS_POMODORO[norm(args.modo)] || null;
      const minutos = Number(args.minutos);

      if (modo && pom.pomodoroMode !== modo) {
        pom.switchMode(modo);
      }
      if (!Number.isNaN(minutos) && minutos > 0) {
        const clampedMins = Math.min(180, Math.max(1, Math.round(minutos)));
        usePomodoroStore.getState().setCustomDuration(clampedMins * 60);
      }

      const atual = usePomodoroStore.getState();
      atual.setFloatingPinned(true);
      if (!atual.isRunning) {
        atual.toggleRunning();
      }

      const finalState = usePomodoroStore.getState();
      const tempo = formatPomodoroTime(finalState.timeLeft);
      exibirMensagem(`⏱️ Pomodoro (${finalState.pomodoroMode}) iniciado: ${tempo}`);
      return {
        status: 'sucesso',
        acao: 'pomodoro_iniciado',
        modo: finalState.pomodoroMode,
        tempo_restante: tempo
      };
    }

    case 'pomodoro_pausar': {
      const pom = usePomodoroStore.getState();
      if (pom.isRunning) pom.toggleRunning();
      const tempo = formatPomodoroTime(usePomodoroStore.getState().timeLeft);
      exibirMensagem(`⏸️ Pomodoro pausado em ${tempo}`);
      return { status: 'sucesso', acao: 'pomodoro_pausado', tempo_restante: tempo };
    }

    case 'pomodoro_resetar': {
      usePomodoroStore.getState().resetTimer();
      const tempo = formatPomodoroTime(usePomodoroStore.getState().timeLeft);
      exibirMensagem(`🔄 Pomodoro reiniciado (${tempo})`);
      return { status: 'sucesso', acao: 'pomodoro_resetado', tempo_restante: tempo };
    }

    case 'pomodoro_modo': {
      const modo = MODOS_POMODORO[norm(args.modo)];
      if (!modo) throw new Error('Modo inválido. Use foco, pausa_curta ou pausa_longa.');
      usePomodoroStore.getState().switchMode(modo);
      if (args.ativar === true) {
        usePomodoroStore.getState().setFloatingPinned(true);
        usePomodoroStore.getState().toggleRunning();
      }
      const tempo = formatPomodoroTime(usePomodoroStore.getState().timeLeft);
      exibirMensagem(`⏱️ Modo Pomodoro alterado para ${modo} (${tempo})`);
      return { status: 'sucesso', acao: 'pomodoro_modo', modo, tempo_restante: tempo };
    }

    case 'modo_privacidade': {
      const ui = useUiStore.getState();
      if (typeof args.ativar === 'boolean') ui.setPrivacyMode(args.ativar);
      else ui.togglePrivacyMode();
      const ativo = useUiStore.getState().privacyMode;
      exibirMensagem(ativo ? '🔒 Modo privacidade ativado (valores ocultos).' : '👁️ Modo privacidade desativado (valores visíveis).');
      return { status: 'sucesso', modo_privacidade: ativo };
    }

    case 'stage_fechar': {
      useStageStore.getState().closeStage();
      exibirMensagem('✨ Painel Stage fechado.');
      return { status: 'sucesso', acao: 'stage_fechado' };
    }

    case 'abrir_memorias': {
      useUiStore.getState().openMemoryModal();
      exibirMensagem('🧠 Abrindo memórias de longo prazo...');
      return {
        status: 'sucesso',
        acao: 'memorias_abertas',
        total_memorias: useMemoryStore.getState().memories.length
      };
    }

    case 'abrir_hud': {
      useUiStore.getState().openHudMode();
      exibirMensagem('⚡ Modo HUD (Desk Mode) ativado.');
      return { status: 'sucesso', acao: 'hud_aberto' };
    }

    case 'fechar_hud': {
      useUiStore.getState().closeHudMode();
      exibirMensagem('⚡ Modo HUD encerrado.');
      return { status: 'sucesso', acao: 'hud_fechado' };
    }

    case 'abrir_diagnostico': {
      useStageStore.getState().openStage('diagnostics', {}, 'Diagnóstico & Telemetria');
      exibirMensagem('🩺 Painel de diagnóstico dos sistemas exibido no Stage.');
      return {
        status: 'sucesso',
        acao: 'diagnostico_aberto',
        eventos_telemetria: useTelemetryStore.getState().events.length
      };
    }

    case 'sempre_no_topo': {
      if (!isDesktopApp()) {
        return {
          status: 'erro',
          mensagem: 'O modo Sempre no Topo nativo está disponível no Bastian Desktop (Windows). No navegador, use a Janela Flutuante (PiP).'
        };
      }
      const ativo =
        typeof args.ativar === 'boolean'
          ? await setDesktopAlwaysOnTop(args.ativar)
          : await toggleDesktopAlwaysOnTop();
      exibirMensagem(ativo ? '📌 Janela fixada sempre no topo.' : '📌 Janela desafixada do topo.');
      return { status: 'sucesso', acao: 'sempre_no_topo', sempre_no_topo: ativo };
    }

    case 'minimizar_bandeja': {
      if (!isDesktopApp()) {
        return {
          status: 'erro',
          mensagem: 'Ocultar na bandeja está disponível apenas no Bastian Desktop (Windows).'
        };
      }
      await hideDesktopToTray();
      return { status: 'sucesso', acao: 'minimizado_bandeja' };
    }

    case 'minimizar_janela': {
      if (!isDesktopApp()) {
        return {
          status: 'erro',
          mensagem: 'Minimizar janela está disponível apenas no Bastian Desktop (Windows).'
        };
      }
      await minimizeDesktopWindow();
      return { status: 'sucesso', acao: 'janela_minimizada' };
    }

    default:
      throw new Error(`Ação de sistema desconhecida: "${args.acao}".`);
  }
};

const memorizarFato = async (args, { exibirMensagem }) => {
  const fato = String(args.fato || args.conteudo || args.content || '').trim();
  if (!fato) throw new Error('Informe o fato que deve ser memorizado.');
  const categoria = args.categoria || args.category || 'geral';

  const { memory, duplicated } = await useMemoryStore.getState().addMemory({
    content: fato,
    category: categoria
  });

  exibirMensagem(duplicated ? `🧠 Já estava memorizado: "${memory.content}"` : `🧠 Memorizado: "${memory.content}"`);
  return {
    status: 'sucesso',
    duplicado: duplicated,
    memoria: { id: memory.id, categoria: memory.category, fato: memory.content }
  };
};

const esquecerFato = async (args, { exibirMensagem }) => {
  const termo = String(args.termo_ou_id || args.id || args.fato || '').trim();
  if (!termo) throw new Error('Informe qual memória deseja esquecer.');

  const matches = useMemoryStore.getState().findMemoriesByQuery(termo);
  if (matches.length === 0) {
    return { status: 'sem_resultados', mensagem: `Não encontrei nenhuma memória relacionada a "${termo}".` };
  }
  if (matches.length > 1) {
    return {
      status: 'ambiguo',
      mensagem: `Encontrei ${matches.length} memórias parecidas com "${termo}". Pergunte ao Yuri qual apagar e chame novamente usando o id.`,
      candidatos: matches.slice(0, 5).map((m) => ({ id: m.id, categoria: m.category, fato: m.content }))
    };
  }

  const removida = await useMemoryStore.getState().deleteMemory(matches[0].id);
  exibirMensagem(`🧹 Memória removida: "${removida.content}"`);
  return { status: 'sucesso', acao: 'esquecido', fato: removida.content };
};

const consultarDados = (args, { exibirMensagem }) => {
  const relatorio = gerarRelatorioExecutivo();
  exibirMensagem(`📊 Consultando base (${args.entidade || 'geral'})...`);

  const entidadeNorm = norm(args.entidade);
  const grupo = grupoDe(args.entidade);
  let recorte = relatorio;

  if (entidadeNorm === 'memorias' || entidadeNorm === 'memoria') {
    recorte = { memorias_longo_prazo: relatorio.memorias_longo_prazo };
  } else if (grupo === 'financas') {
    recorte = relatorio.resumo_financeiro;
    useStageStore.getState().openStage('financas_resumo', relatorio.resumo_financeiro, 'Resumo Financeiro');
  } else if (grupo === 'ficha' || grupo === 'saude') {
    recorte = relatorio.saude_fitness;
  } else if (['agenda', 'inbox', 'kanban'].includes(grupo)) {
    recorte = relatorio.produtividade;
  } else {
    useStageStore.getState().openStage('financas_resumo', relatorio.resumo_financeiro, 'Visão Geral Financeira');
  }

  return relatorio.aviso_dados ? { aviso_dados: relatorio.aviso_dados, ...recorte } : recorte;
};

const executarFerramentaInterna = async (name, args, ctx) => {
  switch (name) {
    case 'pesquisar_internet': {
      const consulta = String(args.consulta || args.query || '').trim();
      ctx.exibirMensagem(`🌐 Pesquisando na web: "${consulta}"...`);
      const profundidade = args.profundidade === 'rapida' ? 'rapida' : 'detalhada';

      // Roda a Edge Function e as APIs estruturadas do Stage em paralelo
      const [resultadoGemini, visuais] = await Promise.all([
        buscarNaWebComGemini(consulta, profundidade),
        buscarFontesVisuais(consulta)
      ]);

      abrirStageWeb(consulta, visuais);

      let resultado = resultadoGemini;
      if (resultado.status !== 'sucesso') {
        resultado = await buscarNaWeb(consulta, visuais);
      }

      if (resultado.fontes_consultadas?.length) {
        ctx.exibirMensagem(`🌐 Fonte: ${resultado.fontes_consultadas[0]}`);
      }
      return resultado;
    }
    case 'gerenciar_ficha_treino':
      return gerenciarFichaTreino(args, ctx);
    case 'registrar_dado':
      return registrarDado(args, ctx);
    case 'alterar_dado':
      return alterarDado(args, ctx);
    case 'consultar_dados':
      return consultarDados(args, ctx);
    case 'gerar_briefing_dia': {
      ctx.exibirMensagem('📡 Montando Briefing Executivo do Dia...');
      const briefing = await montarBriefingDoDia({
        incluirWeb: args?.incluir_web !== false,
        cidade: args?.cidade || ''
      });
      useStageStore.getState().openStage('briefing', briefing, 'Briefing Executivo');
      ctx.exibirMensagem(
        `📡 Briefing pronto (${briefing.agenda_hoje.length} compromissos · ${briefing.insights_cruzados.length} insights)`
      );
      return { status: 'sucesso', ...briefing };
    }
    case 'gerar_revisao_semanal': {
      ctx.exibirMensagem('📊 Compilando Revisão Semanal Executiva...');
      const revisao = montarRevisaoSemanal();
      useStageStore.getState().openStage('weekly_review', revisao, 'Revisão Semanal');
      ctx.exibirMensagem(
        `📊 Revisão semanal pronta (${revisao.saude.treinos_semana} treinos · ${revisao.produtividade.tarefas_concluidas} tarefas feitas)`
      );
      return { status: 'sucesso', ...revisao };
    }
    case 'controlar_sistema':
      return controlarSistema(args, ctx);
    case 'memorizar_fato':
      return memorizarFato(args, ctx);
    case 'esquecer_fato':
      return esquecerFato(args, ctx);
    case 'gerenciar_habito': {
      const acao = norm(args?.acao || 'marcar');
      const nome = String(args?.nome || '').trim();
      if (!nome) return { status: 'erro', mensagem: 'Informe o nome do hábito.' };
      const store = useHabitStore.getState();
      const hoje = getLocalTodayISO();

      if (acao === 'criar') {
        const created = store.addHabit({ name: nome });
        ctx.exibirMensagem(`🔥 Hábito criado: ${created.name}`);
        return { status: 'sucesso', habito: created };
      }

      let target = store.findHabitByQuery(nome);
      if (acao === 'marcar') {
        if (!target) {
          target = store.addHabit({ name: nome });
        }
        store.toggleHabitDay(target.id, hoje, true);
        const updated = useHabitStore.getState().habits.find((h) => h.id === target.id) || target;
        const streak = getHabitStreak(updated, hoje);
        ctx.exibirMensagem(`✅ Hábito "${updated.name}" marcado hoje (${streak}d seguidos)!`);
        return { status: 'sucesso', habito: updated.name, streak_dias: streak };
      }

      if (!target) {
        return { status: 'erro', mensagem: `Hábito "${nome}" não encontrado.` };
      }

      if (acao === 'desmarcar') {
        store.toggleHabitDay(target.id, hoje, false);
        ctx.exibirMensagem(`↩️ Hábito "${target.name}" desmarcado hoje.`);
        return { status: 'sucesso', habito: target.name };
      }

      if (acao === 'deletar') {
        store.deleteHabit(target.id);
        ctx.exibirMensagem(`🗑️ Hábito "${target.name}" removido.`);
        return { status: 'sucesso', removido: target.name };
      }

      return { status: 'erro', mensagem: `Ação de hábito inválida: ${acao}` };
    }
    case 'executar_protocolo': {
      ctx.exibirMensagem(`⚡ Ativando protocolo "${args?.protocolo || ''}"...`);
      const res = await executeProtocol(args?.protocolo, {
        minutos: args?.minutos,
        tag: args?.tag
      });
      if (res?.mensagem) ctx.exibirMensagem(`⚡ ${res.mensagem}`);
      return res;
    }
    case 'simular_cenario': {
      const tipo = args?.tipo === 'investimento' ? 'investimento' : 'compra_parcelada';
      if (tipo === 'investimento') {
        const sim = simularInvestimento({
          titulo: args?.descricao || 'Projeção de Investimento',
          valorInicial: Number(args?.valor) || 0,
          aporteMensal: Number(args?.aporte_mensal) || 0,
          meses: Number(args?.meses) || 24,
          taxaAnual: args?.taxa_anual !== undefined ? Number(args.taxa_anual) : 13.75
        });
        useStageStore.getState().openStage('scenario', sim, `Simulação: ${sim.titulo}`);
        ctx.exibirMensagem(
          `📈 Simulação exibida: R$ ${sim.patrimonioFinal.toFixed(2)} em ${sim.meses} meses.`
        );
        return {
          status: 'sucesso',
          tipo: sim.tipo,
          titulo: sim.titulo,
          meses: sim.meses,
          taxa_anual: sim.taxaAnual,
          total_investido: sim.totalInvestido,
          juros_acumulados: sim.jurosAcumulados,
          patrimonio_final: sim.patrimonioFinal,
          renda_passiva_mensal_estimada: sim.rendaPassivaMensal
        };
      }

      const { transactions, balance } = useFinanceStore.getState();
      const { goals } = useGoalStore.getState();
      const sim = simularCompraParcelada({
        descricao: args?.descricao || 'Compra Simulada',
        valor: Number(args?.valor) || 0,
        parcelas: Number(args?.parcelas) || 1,
        transactions,
        saldoAtual: balance,
        goals
      });
      useStageStore.getState().openStage('scenario', sim, `Simulação: ${sim.titulo}`);
      ctx.exibirMensagem(`🔮 Simulação "${sim.titulo}" (${sim.veredito}) exibida no Stage.`);
      return {
        status: 'sucesso',
        tipo: sim.tipo,
        titulo: sim.titulo,
        valor_total: sim.valorTotal,
        parcelas: sim.parcelas,
        valor_parcela: sim.valorParcela,
        veredito: sim.veredito,
        explicacao: sim.explicacao,
        sobra_mensal_atual: sim.baseMensal.sobraMensal,
        nova_sobra_mensal: sim.novaSobraMensal,
        menor_saldo_projetado: sim.menorSaldoSimulado,
        metas_impactadas: sim.metasImpactadas
      };
    }
    case 'abrir_app_pc': {
      if (!isDesktopApp()) {
        return {
          status: 'erro',
          mensagem: 'Abrir aplicativos do computador exige o app Bastian Desktop (Windows).'
        };
      }
      const { key, label } = await openDesktopLocalApp(args?.app);
      ctx.exibirMensagem(`🖥️ Abrindo ${label}...`);
      return {
        status: 'sucesso',
        acao: 'app_local_aberto',
        app: key,
        nome: label
      };
    }
    case 'controlar_pc_midia': {
      if (!isDesktopApp()) {
        return {
          status: 'erro',
          mensagem: 'Controles de mídia e volume do PC exigem o app Bastian Desktop (Windows).'
        };
      }
      const { action, label } = await controlPcMedia(args?.acao);
      ctx.exibirMensagem(`🎛️ ${label}.`);
      return {
        status: 'sucesso',
        acao: action,
        mensagem: label
      };
    }
    case 'gerenciar_clipboard': {
      const acao = norm(args?.acao || 'ler');
      if (acao === 'copiar') {
        const texto = String(args?.texto || '').trim();
        if (!texto) return { status: 'erro', mensagem: 'Informe o texto que devo copiar.' };
        await writeDesktopClipboard(texto);
        ctx.exibirMensagem('📋 Texto copiado para a área de transferência.');
        return { status: 'sucesso', acao: 'copiado', tamanho: texto.length };
      }
      const conteudo = await readDesktopClipboard();
      return {
        status: 'sucesso',
        acao: 'lido',
        conteudo: String(conteudo || '').slice(0, 6000)
      };
    }
    default:
      return { status: 'erro', mensagem: `Ferramenta desconhecida: ${name}` };
  }
};

export const executarFerramenta = async (name, args, ctx) => {
  try {
    const resultado = await executarFerramentaInterna(name, args, ctx);
    const isError = resultado?.status === 'erro';
    if (name !== 'executar_protocolo') {
      useTelemetryStore.getState().recordEvent({
        type: 'tool',
        name,
        status: isError ? 'error' : 'ok',
        summary: resultado?.mensagem || (args?.entidade ? `entidade: ${args.entidade}` : 'executado')
      });
      if (!isError && MUTACOES.has(name)) {
        playHudConfirm();
      }
    }
    return resultado;
  } catch (err) {
    useTelemetryStore.getState().recordEvent({
      type: 'tool',
      name,
      status: 'error',
      summary: err?.message || 'Erro inesperado'
    });
    throw err;
  }
};
