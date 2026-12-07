import type {
  MatchResultInput,
  ScoringConfig,
  SlotResult,
  StandingRow,
  Tiebreaker,
} from './types';

export interface RawSlotInput {
  entryId: string;
  position?: number | null;
  kills?: number | null;
  deaths?: number | null;
  assists?: number | null;
  score?: number | null;
}

/**
 * Puntos de un participante en una partida por puntos (POINTS).
 * En 1 vs 1 (WIN_LOSS) los puntos se asignan al comparar marcadores: ver computeWinLossPoints.
 */
export function computeSlotPoints(scoring: ScoringConfig, slot: RawSlotInput): number {
  switch (scoring.mode) {
    case 'POSITION_TABLE': {
      if (!slot.position || slot.position < 1) return 0;
      return scoring.positionPoints[slot.position - 1] ?? 0;
    }
    case 'KILLS':
      return Math.max(0, slot.kills ?? 0);
    case 'RAW_POINTS':
      return slot.score ?? 0;
    case 'WIN_LOSS':
    default:
      return slot.score ?? 0;
  }
}

/** Puntos de tabla para partidas 1 vs 1 a partir del marcador. */
export function computeWinLossPoints(scoring: ScoringConfig, scoreA: number, scoreB: number): [number, number] {
  if (scoreA > scoreB) return [scoring.winPoints, scoring.lossPoints];
  if (scoreA < scoreB) return [scoring.lossPoints, scoring.winPoints];
  return [scoring.drawPoints, scoring.drawPoints];
}

/**
 * Posición derivada cuando no se captura: se ordena por puntos de la partida
 * (bajas, puntos del juego, marcador). Empates comparten posición.
 */
export function derivePositions(slots: SlotResult[]): Map<string, number> {
  const sorted = [...slots].sort((a, b) => b.points - a.points);
  const out = new Map<string, number>();
  sorted.forEach((s, i) => {
    const prev = sorted[i - 1];
    const pos = prev && prev.points === s.points ? out.get(prev.entryId)! : i + 1;
    out.set(s.entryId, s.position ?? pos);
  });
  return out;
}

export interface StandingsInput {
  members: string[];
  /** Solo partidas confirmadas. Las de desempate van marcadas con isTiebreaker. */
  matches: MatchResultInput[];
  mode: 'POINTS' | 'ROUND_ROBIN';
  scoring: ScoringConfig;
  tiebreakers: Tiebreaker[];
  /** Puntos arrastrados de la etapa anterior (cuando no hay reinicio). */
  carryOver?: Map<string, number>;
  /** Posición en la etapa anterior (para el criterio PREVIOUS_STAGE). */
  previousRank?: Map<string, number>;
  /** Orden manual (1 = mejor) para resolver empates. */
  manualRank?: Map<string, number>;
  /** Cuántos clasifican (0 = etapa final). */
  qualifiers: number;
  /** Posiciones que importan en etapa final (premiación). */
  decisivePlaces: number;
}

type Criterion = (row: StandingRow, cluster: StandingRow[]) => number;

function blankRow(entryId: string, carried: number): StandingRow {
  return {
    entryId,
    rank: 0,
    points: carried,
    carriedPoints: carried,
    played: 0,
    wins: 0,
    draws: 0,
    losses: 0,
    kills: 0,
    deaths: 0,
    assists: 0,
    bestPosition: null,
    scoreFor: 0,
    scoreAgainst: 0,
    tiebreakPoints: 0,
    tied: false,
    qualified: false,
  };
}

export interface StandingsResult {
  rows: StandingRow[];
  /** Grupos de empatados que afectan clasificación o podio y siguen sin resolverse. */
  unresolvedTies: string[][];
}

export function computeStandings(input: StandingsInput): StandingsResult {
  const rows = new Map<string, StandingRow>();
  for (const id of input.members) rows.set(id, blankRow(id, input.carryOver?.get(id) ?? 0));

  // Mini-tabla para cara a cara: puntos obtenidos contra cada rival concreto.
  const h2h = new Map<string, Map<string, number>>();
  const addH2h = (a: string, b: string, pts: number) => {
    if (!h2h.has(a)) h2h.set(a, new Map());
    const m = h2h.get(a)!;
    m.set(b, (m.get(b) ?? 0) + pts);
  };

  for (const match of input.matches) {
    const slots = match.slots.filter((s) => rows.has(s.entryId));
    if (match.isTiebreaker) {
      for (const s of slots) rows.get(s.entryId)!.tiebreakPoints += s.points;
      continue;
    }

    if (input.mode === 'ROUND_ROBIN') {
      if (slots.length !== 2) continue;
      const [a, b] = slots;
      const sa = a.score ?? 0;
      const sb = b.score ?? 0;
      const [pa, pb] = computeWinLossPoints(input.scoring, sa, sb);
      const ra = rows.get(a.entryId)!;
      const rb = rows.get(b.entryId)!;
      ra.points += pa;
      rb.points += pb;
      ra.played++;
      rb.played++;
      ra.scoreFor += sa;
      ra.scoreAgainst += sb;
      rb.scoreFor += sb;
      rb.scoreAgainst += sa;
      if (sa > sb) {
        ra.wins++;
        rb.losses++;
      } else if (sb > sa) {
        rb.wins++;
        ra.losses++;
      } else {
        ra.draws++;
        rb.draws++;
      }
      addH2h(a.entryId, b.entryId, pa);
      addH2h(b.entryId, a.entryId, pb);
      continue;
    }

    const positions = derivePositions(slots);
    for (const s of slots) {
      const r = rows.get(s.entryId)!;
      r.points += s.points;
      r.played++;
      r.kills += s.kills ?? 0;
      r.deaths += s.deaths ?? 0;
      r.assists += s.assists ?? 0;
      r.scoreFor += s.score ?? 0;
      const pos = positions.get(s.entryId) ?? null;
      if (pos === 1) r.wins++;
      if (pos !== null) r.bestPosition = r.bestPosition === null ? pos : Math.min(r.bestPosition, pos);
    }
    // En partidas por puntos, cara a cara = quién quedó arriba en partidas compartidas.
    for (const a of slots) {
      for (const b of slots) {
        if (a.entryId === b.entryId) continue;
        const pa = positions.get(a.entryId) ?? 0;
        const pb = positions.get(b.entryId) ?? 0;
        if (pa && pb && pa < pb) addH2h(a.entryId, b.entryId, 1);
      }
    }
  }

  const criteria: Criterion[] = [(r) => r.points];
  for (const tb of input.tiebreakers) {
    switch (tb) {
      case 'KILLS':
        criteria.push((r) => r.kills);
        break;
      case 'FEWEST_DEATHS':
        criteria.push((r) => -r.deaths);
        break;
      case 'ASSISTS':
        criteria.push((r) => r.assists);
        break;
      case 'WINS':
        criteria.push((r) => r.wins);
        break;
      case 'BEST_POSITION':
        criteria.push((r) => (r.bestPosition === null ? -Infinity : -r.bestPosition));
        break;
      case 'SCORE_DIFF':
        criteria.push((r) => r.scoreFor - r.scoreAgainst);
        break;
      case 'SCORE_FOR':
        criteria.push((r) => r.scoreFor);
        break;
      case 'HEAD_TO_HEAD':
        criteria.push((r, cluster) => {
          const vs = h2h.get(r.entryId);
          if (!vs) return 0;
          return cluster.reduce((sum, o) => sum + (o.entryId === r.entryId ? 0 : (vs.get(o.entryId) ?? 0)), 0);
        });
        break;
      case 'PREVIOUS_STAGE':
        criteria.push((r) => {
          const p = input.previousRank?.get(r.entryId);
          return p === undefined ? -Infinity : -p;
        });
        break;
      case 'TIEBREAKER_MATCH':
        criteria.push((r) => r.tiebreakPoints);
        break;
    }
  }
  // Partida de desempate siempre cuenta si se jugó, aunque no esté en la lista.
  if (!input.tiebreakers.includes('TIEBREAKER_MATCH')) criteria.push((r) => r.tiebreakPoints);
  // El orden manual es el último recurso.
  criteria.push((r) => {
    const m = input.manualRank?.get(r.entryId);
    return m === undefined ? 0 : -m;
  });

  const clusters = rankClusters([...rows.values()], criteria);
  const ordered: StandingRow[] = [];
  let position = 1;
  for (const cluster of clusters) {
    for (const r of cluster) {
      r.rank = position;
      r.tied = cluster.length > 1;
      ordered.push(r);
    }
    position += cluster.length;
  }

  const unresolvedTies: string[][] = [];
  const boundary = input.qualifiers > 0 ? input.qualifiers : input.decisivePlaces;
  for (const cluster of clusters) {
    if (cluster.length < 2) continue;
    const start = cluster[0].rank;
    const end = start + cluster.length - 1;
    const matters =
      input.qualifiers > 0
        ? start <= boundary && end > boundary
        : start <= boundary;
    if (matters) unresolvedTies.push(cluster.map((r) => r.entryId));
  }

  if (input.qualifiers > 0) {
    for (const r of ordered) r.qualified = r.rank <= input.qualifiers && !r.tied;
    // Empatados por completo dentro de la zona de clasificación también avanzan.
    for (const cluster of clusters) {
      const start = cluster[0].rank;
      const end = start + cluster.length - 1;
      if (end <= input.qualifiers) cluster.forEach((r) => (r.qualified = true));
    }
  }

  return { rows: ordered, unresolvedTies };
}

/** Agrupa por el primer criterio y desempata recursivamente cada grupo con los siguientes. */
function rankClusters(rows: StandingRow[], criteria: Criterion[]): StandingRow[][] {
  if (rows.length <= 1 || criteria.length === 0) return rows.length ? [rows] : [];
  const [first, ...rest] = criteria;
  const values = new Map(rows.map((r) => [r.entryId, first(r, rows)]));
  const sorted = [...rows].sort((a, b) => {
    const va = values.get(a.entryId)!;
    const vb = values.get(b.entryId)!;
    return va === vb ? 0 : vb > va ? 1 : -1;
  });
  const out: StandingRow[][] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i + 1;
    while (j < sorted.length && values.get(sorted[j].entryId) === values.get(sorted[i].entryId)) j++;
    const cluster = sorted.slice(i, j);
    if (cluster.length === 1) out.push(cluster);
    else out.push(...rankClusters(cluster, rest));
    i = j;
  }
  return out;
}

/**
 * Orden de los clasificados para sembrar la siguiente etapa:
 * todos los 1.º (por puntos), luego todos los 2.º, etc.
 */
export function orderQualifiers(groups: StandingRow[][], perGroup: number): string[] {
  const out: string[] = [];
  for (let place = 1; place <= perGroup; place++) {
    const atPlace = groups
      .map((rows, gi) => ({ row: rows.filter((r) => r.qualified)[place - 1], gi }))
      .filter((x): x is { row: StandingRow; gi: number } => !!x.row)
      .sort((a, b) => b.row.points - a.row.points || a.gi - b.gi);
    out.push(...atPlace.map((x) => x.row.entryId));
  }
  return out;
}

export interface BracketOutcome {
  bracket: string;
  round: number;
  winnerEntryId: string | null;
  loserEntryId: string | null;
  finished: boolean;
}

/**
 * Posiciones finales en llaves. Devuelve [entryId, lugar] para los que tienen lugar definido.
 * Si no hubo partida por el tercer lugar, ambos semifinalistas comparten el 3.º.
 */
export function bracketPlacements(
  type: 'SINGLE_ELIM' | 'DOUBLE_ELIM',
  matches: BracketOutcome[],
): { entryId: string; place: number }[] {
  const out: { entryId: string; place: number }[] = [];
  const push = (id: string | null, place: number) => {
    if (id && !out.some((o) => o.entryId === id)) out.push({ entryId: id, place });
  };

  if (type === 'DOUBLE_ELIM') {
    const gf = matches.find((m) => m.bracket === 'GF');
    if (!gf?.finished) return [];
    push(gf.winnerEntryId, 1);
    push(gf.loserEntryId, 2);
    const lbRounds = matches.filter((m) => m.bracket === 'L');
    const maxL = Math.max(0, ...lbRounds.map((m) => m.round));
    const lbFinal = lbRounds.find((m) => m.round === maxL);
    push(lbFinal?.loserEntryId ?? null, 3);
    const prev = lbRounds.filter((m) => m.round === maxL - 1);
    prev.forEach((m) => push(m.loserEntryId, 4));
    return out;
  }

  const w = matches.filter((m) => m.bracket === 'W');
  const maxRound = Math.max(0, ...w.map((m) => m.round));
  const final = w.find((m) => m.round === maxRound);
  if (!final?.finished) return [];
  push(final.winnerEntryId, 1);
  push(final.loserEntryId, 2);
  const third = matches.find((m) => m.bracket === '3P');
  if (third?.finished) {
    push(third.winnerEntryId, 3);
    push(third.loserEntryId, 4);
  } else {
    w.filter((m) => m.round === maxRound - 1).forEach((m) => push(m.loserEntryId, 3));
  }
  // Resto: por ronda en que quedaron eliminados.
  for (let r = maxRound - 1; r >= 1; r--) {
    const losers = w.filter((m) => m.round === r).map((m) => m.loserEntryId);
    const place = out.length + 1;
    losers.forEach((id) => push(id, place));
  }
  return out;
}
