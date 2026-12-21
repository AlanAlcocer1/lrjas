import { randomUUID } from 'crypto';
import { balancedSizes, nextPowerOfTwo } from './config';

export type Rng = () => number;

export function shuffle<T>(items: T[], rng: Rng = Math.random): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Reparte una lista ordenada (por siembra o sorteo) en g grupos en serpiente:
 * A B C D D C B A … para que los mejores sembrados queden separados.
 */
export function distributeSnake<T>(ordered: T[], groupCount: number): T[][] {
  const g = Math.max(1, Math.min(groupCount, ordered.length || 1));
  const sizes = balancedSizes(ordered.length, g);
  const groups: T[][] = Array.from({ length: g }, () => []);
  let row = 0;
  let idx = 0;
  while (idx < ordered.length) {
    const cols = row % 2 === 0 ? [...Array(g).keys()] : [...Array(g).keys()].reverse();
    for (const c of cols) {
      if (idx >= ordered.length) break;
      if (groups[c].length >= sizes[c]) continue;
      groups[c].push(ordered[idx++]);
    }
    row++;
  }
  return groups;
}

export interface HeatPlan {
  round: number;
  heat: number;
  entryIds: string[];
}

/**
 * Partidas de un grupo por puntos. Si el grupo cabe en una partida, cada ronda es
 * una sola partida con todos; si no, cada ronda se divide en "heats" equilibrados
 * que cambian de composición entre rondas.
 */
export function pointsGroupSchedule(
  members: string[],
  rounds: number,
  playersPerMatch: number,
): HeatPlan[] {
  const out: HeatPlan[] = [];
  const h = Math.max(1, Math.ceil(members.length / Math.max(2, playersPerMatch)));
  for (let r = 0; r < rounds; r++) {
    const heats: string[][] = Array.from({ length: h }, () => []);
    members.forEach((id, i) => {
      const heat = h === 1 ? 0 : (i + Math.floor(i / h) * r) % h;
      heats[heat].push(id);
    });
    heats.forEach((entryIds, heat) => {
      if (entryIds.length) out.push({ round: r + 1, heat: heat + 1, entryIds });
    });
  }
  return out;
}

export interface PairPlan {
  round: number;
  home: string;
  away: string;
}

/** Todos contra todos 1 vs 1 (método del círculo). Descansos no generan partida. */
export function roundRobinSchedule(members: string[], legs = 1): PairPlan[] {
  const list: (string | null)[] = [...members];
  if (list.length % 2 === 1) list.push(null);
  const n = list.length;
  const rounds = n - 1;
  const out: PairPlan[] = [];
  const arr = [...list];
  for (let r = 0; r < rounds; r++) {
    for (let i = 0; i < n / 2; i++) {
      const a = arr[i];
      const b = arr[n - 1 - i];
      if (a && b) {
        const swap = r % 2 === 1 && i === 0;
        out.push({ round: r + 1, home: swap ? b : a, away: swap ? a : b });
      }
    }
    // rota todos menos el primero
    arr.splice(1, 0, arr.pop()!);
  }
  if (legs >= 2) {
    const second = out.map((p) => ({ round: p.round + rounds, home: p.away, away: p.home }));
    out.push(...second);
  }
  return out;
}

// ── Llaves ──────────────────────────────────────────

export interface BracketSlot {
  entryId: string | null;
  bye: boolean;
}

export type BracketCode = 'W' | 'L' | 'GF' | '3P';

export interface BracketMatch {
  key: string;
  bracket: BracketCode;
  round: number;
  order: number;
  label: string;
  slots: [BracketSlot, BracketSlot];
  next?: { key: string; slot: number };
  loserNext?: { key: string; slot: number };
  finished: boolean;
  isBye: boolean;
  winnerEntryId: string | null;
  loserEntryId: string | null;
}

/** Orden estándar de siembra: 1 vs N, 2 vs N-1… en posiciones que no se cruzan antes de tiempo. */
export function seedOrder(size: number): number[] {
  let arr = [1];
  while (arr.length < size) {
    const len = arr.length * 2;
    arr = arr.flatMap((s) => [s, len + 1 - s]);
  }
  return arr;
}

function winnersRoundName(round: number, totalRounds: number) {
  const fromEnd = totalRounds - round;
  if (fromEnd === 0) return 'Final';
  if (fromEnd === 1) return 'Semifinal';
  if (fromEnd === 2) return 'Cuartos de final';
  if (fromEnd === 3) return 'Octavos de final';
  if (fromEnd === 4) return 'Dieciseisavos de final';
  if (fromEnd === 5) return 'Treintaidosavos de final';
  return `Ronda ${round}`;
}

const emptySlot = (): BracketSlot => ({ entryId: null, bye: false });

function newMatch(
  key: string,
  bracket: BracketCode,
  round: number,
  order: number,
  label: string,
): BracketMatch {
  return {
    key,
    bracket,
    round,
    order,
    label,
    slots: [emptySlot(), emptySlot()],
    finished: false,
    isBye: false,
    winnerEntryId: null,
    loserEntryId: null,
  };
}

function fillFirstRound(round1: BracketMatch[], seeds: string[], size: number) {
  const order = seedOrder(size);
  round1.forEach((m, i) => {
    for (let s = 0; s < 2; s++) {
      const seed = order[i * 2 + s];
      const entryId = seeds[seed - 1];
      m.slots[s] = entryId ? { entryId, bye: false } : { entryId: null, bye: true };
    }
  });
}

/** Llave de eliminación directa con BYEs para completar potencia de 2. */
export function buildSingleElimination(
  seeds: string[],
  opts: { thirdPlaceMatch?: boolean; makeKey?: () => string } = {},
): BracketMatch[] {
  const makeKey = opts.makeKey ?? randomUUID;
  const size = Math.max(2, nextPowerOfTwo(seeds.length));
  const totalRounds = Math.log2(size);
  const rounds: BracketMatch[][] = [];
  for (let r = 1; r <= totalRounds; r++) {
    const count = size / 2 ** r;
    const name = winnersRoundName(r, totalRounds);
    rounds.push(
      Array.from({ length: count }, (_, i) =>
        newMatch(makeKey(), 'W', r, i, count > 1 ? `${name} ${i + 1}` : name),
      ),
    );
  }
  for (let r = 0; r < rounds.length - 1; r++) {
    rounds[r].forEach((m, i) => {
      m.next = { key: rounds[r + 1][Math.floor(i / 2)].key, slot: i % 2 };
    });
  }
  const all = rounds.flat();
  if (opts.thirdPlaceMatch && totalRounds >= 2) {
    const third = newMatch(makeKey(), '3P', totalRounds, 0, 'Tercer lugar');
    rounds[totalRounds - 2].forEach((m, i) => {
      m.loserNext = { key: third.key, slot: i % 2 };
    });
    all.push(third);
  }
  fillFirstRound(rounds[0], seeds, size);
  return resolveByes(all);
}

/** Doble eliminación: llave de ganadores, llave de perdedores y gran final. */
export function buildDoubleElimination(
  seeds: string[],
  opts: { makeKey?: () => string } = {},
): BracketMatch[] {
  const makeKey = opts.makeKey ?? randomUUID;
  const size = Math.max(4, nextPowerOfTwo(seeds.length));
  const k = Math.log2(size);

  const wb: BracketMatch[][] = [];
  for (let r = 1; r <= k; r++) {
    const count = size / 2 ** r;
    const name = r === k ? 'Final de ganadores' : `Ganadores R${r}`;
    wb.push(
      Array.from({ length: count }, (_, i) =>
        newMatch(makeKey(), 'W', r, i, count > 1 ? `${name} · ${i + 1}` : name),
      ),
    );
  }

  const lbRounds = 2 * (k - 1);
  const lb: BracketMatch[][] = [];
  for (let r = 1; r <= lbRounds; r++) {
    const count = size / 2 ** (Math.ceil(r / 2) + 1);
    const name = r === lbRounds ? 'Final de perdedores' : `Perdedores R${r}`;
    lb.push(
      Array.from({ length: count }, (_, i) =>
        newMatch(makeKey(), 'L', r, i, count > 1 ? `${name} · ${i + 1}` : name),
      ),
    );
  }
  const gf = newMatch(makeKey(), 'GF', 1, 0, 'Gran final');

  // Ganadores
  for (let r = 0; r < k; r++) {
    wb[r].forEach((m, i) => {
      m.next =
        r === k - 1 ? { key: gf.key, slot: 0 } : { key: wb[r + 1][Math.floor(i / 2)].key, slot: i % 2 };
      if (r === 0) {
        m.loserNext = { key: lb[0][Math.floor(i / 2)].key, slot: i % 2 };
      } else {
        const target = lb[2 * r - 1];
        m.loserNext = { key: target[target.length - 1 - i].key, slot: 1 };
      }
    });
  }
  // Perdedores
  for (let r = 0; r < lbRounds; r++) {
    lb[r].forEach((m, i) => {
      if (r === lbRounds - 1) {
        m.next = { key: gf.key, slot: 1 };
      } else if (r % 2 === 0) {
        // ronda impar (1,3,…) → misma posición de la siguiente, lugar 0
        m.next = { key: lb[r + 1][i].key, slot: 0 };
      } else {
        m.next = { key: lb[r + 1][Math.floor(i / 2)].key, slot: i % 2 };
      }
    });
  }

  fillFirstRound(wb[0], seeds, size);
  return resolveByes([...wb.flat(), ...lb.flat(), gf]);
}

const BRACKET_ORDER: Record<string, number> = { W: 0, L: 1, '3P': 2, GF: 3 };

function sortForResolution(matches: BracketMatch[]) {
  return [...matches].sort((a, b) => {
    if (a.round !== b.round) return a.round - b.round;
    return (BRACKET_ORDER[a.bracket] ?? 9) - (BRACKET_ORDER[b.bracket] ?? 9);
  });
}

/** Coloca un ganador / perdedor (o BYE) en la partida destino. */
export function placeInto(
  byKey: Map<string, BracketMatch>,
  target: { key: string; slot: number } | undefined,
  entryId: string | null,
) {
  if (!target) return;
  const m = byKey.get(target.key);
  if (!m) return;
  m.slots[target.slot] = entryId ? { entryId, bye: false } : { entryId: null, bye: true };
}

/**
 * Pases automáticos: una partida con BYE se cierra sola y empuja al jugador real.
 * Se repite hasta que no haya cambios (BYEs en cadena en la llave de perdedores).
 */
export function resolveByes(matches: BracketMatch[]): BracketMatch[] {
  const byKey = new Map(matches.map((m) => [m.key, m]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const m of sortForResolution(matches)) {
      if (m.finished) continue;
      const [a, b] = m.slots;
      const decided = (s: BracketSlot) => s.bye || !!s.entryId;
      if (!decided(a) || !decided(b)) continue;
      if (!a.bye && !b.bye) continue;
      const winner = a.bye ? b.entryId : a.entryId;
      m.finished = true;
      m.isBye = true;
      m.winnerEntryId = winner;
      m.loserEntryId = null;
      placeInto(byKey, m.next, winner);
      placeInto(byKey, m.loserNext, null);
      changed = true;
    }
  }
  return matches;
}
