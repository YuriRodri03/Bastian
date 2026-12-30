// src/components/fitness/treinoHelpers.js
import { Dumbbell, Scale, Ruler, Moon, Smile } from 'lucide-react';

export const MOOD_LEVELS = [
  { score: 1, label: 'Exausto / Sobrecarregado', emoji: '😫', color: 'border-rose-500/40 bg-rose-500/15 text-rose-300' },
  { score: 2, label: 'Tenso / Baixa Energia', emoji: '😕', color: 'border-amber-500/40 bg-amber-500/15 text-amber-300' },
  { score: 3, label: 'Equilibrado / Estável', emoji: '😐', color: 'border-slate-400/40 bg-slate-500/15 text-slate-200' },
  { score: 4, label: 'Focado / Produtivo', emoji: '🙂', color: 'border-cyan-500/40 bg-cyan-500/15 text-cyan-300' },
  { score: 5, label: 'Excelente / Em Flow', emoji: '🤩', color: 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' }
];

export const SLEEP_QUALITIES = [
  { id: 'Reparador', label: 'Reparador', color: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30' },
  { id: 'Profundo', label: 'Profundo', color: 'bg-indigo-500/20 text-indigo-300 border-indigo-500/30' },
  { id: 'Leve / Picado', label: 'Leve / Picado', color: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
  { id: 'Insônia / Pouco', label: 'Insônia / Pouco', color: 'bg-rose-500/20 text-rose-300 border-rose-500/30' }
];

export const ENERGY_BADGE = {
  Alta: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  Moderada: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  Baixa: 'bg-rose-500/15 text-rose-300 border-rose-500/30'
};

export const MENTAL_TAGS = [
  'Foco no Mestrado',
  'Código / Dev Fluindo',
  'Treino Pago',
  'Boa Conversa / Lazer',
  'Ansiedade / Prazos',
  'Excesso de Café',
  'Cansaço Mental',
  'Sono Atrasado'
];

export const MEDIDAS = [
  { nome: 'Peso', unidade: 'kg' },
  { nome: 'Peitoral', unidade: 'cm' },
  { nome: 'Cintura', unidade: 'cm' },
  { nome: 'Bíceps Dir.', unidade: 'cm' },
  { nome: 'Bíceps Esq.', unidade: 'cm' },
  { nome: 'Coxa Dir.', unidade: 'cm' },
  { nome: 'Coxa Esq.', unidade: 'cm' }
];

export const BREATH_PHASES = [
  'Inspire profundamente... (4s)',
  'Segure o ar... (4s)',
  'Expire devagar... (4s)',
  'Pulmões vazios... (4s)'
];

export const BREATH_TOTAL_TICKS = 16; // 4 ciclos de 16 s = 1 minuto
export const SLEEP_GOAL_HOURS = 7.5;
export const CHECKS_KEY = 'treino_checks_em_andamento';

export const FILTROS_HISTORICO = [
  { id: 'todos', label: 'Todos' },
  { id: 'mental_all', label: 'Mente & Sono' },
  { id: 'sono', label: 'Sono' },
  { id: 'humor', label: 'Humor' },
  { id: 'treino', label: 'Treinos' },
  { id: 'peso', label: 'Peso' },
  { id: 'medida', label: 'Medidas' }
];

export const TAG_CONFIG = {
  treino: { bg: 'bg-indigo-500/10', text: 'text-indigo-400', border: 'border-indigo-500/20', icon: Dumbbell },
  peso: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20', icon: Scale },
  medida: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/20', icon: Ruler },
  sono: { bg: 'bg-blue-500/15', text: 'text-blue-300', border: 'border-blue-500/30', icon: Moon },
  humor: { bg: 'bg-purple-500/15', text: 'text-purple-300', border: 'border-purple-500/30', icon: Smile }
};

export const norm = (s) =>
  String(s ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

export const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

export const logTime = (l) => new Date(l.created_at || l.date).getTime();
export const porDataDesc = (a, b) => logTime(b) - logTime(a);

export const diaISO = (d) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export const hojeISO = () => diaISO(new Date());

export const ontemISO = () => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return diaISO(d);
};

export const formatDayGroupLabel = (iso) => {
  if (iso === hojeISO()) return 'Hoje';
  if (iso === ontemISO()) return 'Ontem';
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

export const formatHourBR = (dateString) => {
  if (!dateString) return '';
  return new Date(dateString).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
};

export const combinaComMedida = (log, nomeMedida) =>
  nomeMedida === 'Peso' ? log.type === 'peso' : log.type === 'medida' && norm(log.title) === norm(nomeMedida);

export const lerChecksSalvos = () => {
  try {
    const salvo = JSON.parse(localStorage.getItem(CHECKS_KEY) || 'null');
    if (salvo && salvo.dia === hojeISO() && salvo.checks) return salvo.checks;
  } catch {
    /* ignora */
  }
  return {};
};

/* ------------------------------------------------------------------ */
/* Parsers de Logs (Sono, Humor/Mental e Treino)                       */
/* ------------------------------------------------------------------ */

export const parseSleepLog = (log) => {
  const raw = String(log.title || '').trim();
  const match = raw.match(/^Sono\s*\(([^)]+)\)(?::\s*(.*))?$/i);
  if (match) {
    return {
      quality: match[1].trim(),
      note: (match[2] || '').trim()
    };
  }
  const cleanNote = raw.replace(/^Sono:?\s*/i, '').trim();
  const matchedQuality = SLEEP_QUALITIES.find((q) => norm(cleanNote).includes(norm(q.id)));
  return {
    quality: matchedQuality ? matchedQuality.id : null,
    note: matchedQuality && norm(cleanNote) === norm(matchedQuality.id) ? '' : cleanNote
  };
};

export const parseMoodLog = (log) => {
  const raw = String(log.title || '').trim();
  const score = Number(log.value);
  const moodObj = MOOD_LEVELS.find((m) => m.score === score) || null;

  const sepIdx = raw.indexOf(': ');
  const headerPart = sepIdx !== -1 ? raw.slice(0, sepIdx).trim() : raw;
  const bodyPart = sepIdx !== -1 ? raw.slice(sepIdx + 2).trim() : '';

  const emoji = moodObj?.emoji || '🧠';
  const label =
    headerPart
      .replace(/^Humor:?\s*/i, '')
      .replace(/^[😫😕😐🙂🤩]\s*/u, '')
      .trim() ||
    moodObj?.label ||
    'Check-in Mental';

  let energy = null;
  let tags = [];
  const noteParts = [];

  if (bodyPart) {
    bodyPart
      .split(' • ')
      .map((p) => p.trim())
      .filter(Boolean)
      .forEach((segment) => {
        const energyMatch = segment.match(/^Energia:\s*(.+)$/i);
        if (energyMatch) {
          energy = energyMatch[1].trim();
          return;
        }
        if (segment.startsWith('[') && segment.endsWith(']')) {
          tags = segment
            .slice(1, -1)
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
          return;
        }
        noteParts.push(segment);
      });
  }

  return {
    emoji,
    label,
    score: Number.isNaN(score) ? null : score,
    moodStyle: moodObj?.color || 'border-purple-500/30 bg-purple-500/15 text-purple-300',
    energy,
    tags,
    note: noteParts.join(' • ')
  };
};

export const parseWorkoutLog = (log) => {
  const raw = String(log.title || '').trim();
  const sepIdx = raw.indexOf(': ');
  if (sepIdx === -1) return { title: raw || 'Treino Concluído', exercises: [] };
  const title = raw.slice(0, sepIdx).trim();
  const exercises = raw
    .slice(sepIdx + 2)
    .split(' • ')
    .map((e) => e.trim())
    .filter(Boolean);
  return { title, exercises };
};

/* ------------------------------------------------------------------ */
/* Áudio do timer de descanso                                          */
/* ------------------------------------------------------------------ */

let audioCtxCompartilhado = null;
const getAudioCtx = () => {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtxCompartilhado || audioCtxCompartilhado.state === 'closed') audioCtxCompartilhado = new Ctx();
  return audioCtxCompartilhado;
};

export const prepararAudio = () => {
  try {
    const ctx = getAudioCtx();
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    /* ignora */
  }
};

export const playRestBeep = () => {
  try {
    const ctx = getAudioCtx();
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      [880, 1174.66].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const inicio = ctx.currentTime + idx * 0.15;
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, inicio);
        gain.gain.setValueAtTime(0.2, inicio);
        gain.gain.exponentialRampToValueAtTime(0.001, inicio + 0.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(inicio);
        osc.stop(inicio + 0.3);
      });
    }
  } catch (e) {
    console.warn('Áudio bloqueado:', e);
  }
  if (navigator.vibrate) navigator.vibrate([200, 100, 200]);
};
