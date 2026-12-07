import { Prisma } from '@prisma/client';
import {
  bracketPlacements,
  computeStandings,
  normalizeConfig,
  type MatchResultInput,
  type StageConfig,
  type StandingRow,
  type TournamentConfig,
} from './engine';

export const fullTournamentInclude = {
  organizers: { select: { participantId: true } },
  responsible: {
    select: { id: true, code: true, firstName: true, middleName: true, lastName: true, motherLastName: true },
  },
  event: true,
  entries: {
    orderBy: { createdAt: 'asc' },
    include: {
      players: {
        select: {
          id: true,
          status: true,
          alias: true,
          displayName: true,
          participantId: true,
          participant: { select: { firstName: true, lastName: true } },
        },
      },
    },
  },
  stages: {
    orderBy: { order: 'asc' },
    include: {
      groups: { orderBy: { order: 'asc' }, include: { members: { orderBy: { seed: 'asc' } } } },
      matches: {
        orderBy: [{ round: 'asc' }, { bracket: 'asc' }, { order: 'asc' }],
        include: { slots: { orderBy: { slot: 'asc' } } },
      },
    },
  },
} satisfies Prisma.TournamentInclude;

export type FullTournament = Prisma.TournamentGetPayload<{ include: typeof fullTournamentInclude }>;
export type FullStage = FullTournament['stages'][number];
export type FullMatch = FullStage['matches'][number];

export interface ComputedGroup {
  groupId: string;
  rows: StandingRow[];
  unresolvedTies: string[][];
}

export interface ComputedStage {
  stageId: string;
  order: number;
  type: FullStage['type'];
  config: StageConfig;
  isLast: boolean;
  generated: boolean;
  complete: boolean;
  groups: ComputedGroup[];
  placements: { entryId: string; place: number }[];
}

export interface RankingRow {
  entryId: string;
  place: number;
  stageOrder: number;
}

export function stageConfigOf(stage: { config: Prisma.JsonValue; name: string; type: FullStage['type'] }) {
  const raw = (stage.config ?? {}) as Record<string, unknown>;
  return normalizeConfig({ stages: [{ ...raw, name: stage.name, type: stage.type }] }).stages[0];
}

export function isMatchClosed(m: { status: string; resultStatus: string }) {
  return m.status === 'CANCELLED' || m.resultStatus === 'CONFIRMED';
}

function toResultInput(m: FullMatch): MatchResultInput {
  return {
    matchId: m.id,
    isTiebreaker: m.isTiebreaker,
    slots: m.slots
      .filter((s): s is typeof s & { entryId: string } => !!s.entryId)
      .map((s) => ({
        entryId: s.entryId,
        position: s.position,
        points: s.points,
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        score: s.score,
      })),
  };
}

export function computeTournament(t: FullTournament): {
  config: TournamentConfig;
  stages: ComputedStage[];
  ranking: RankingRow[];
} {
  const config = normalizeConfig(t.config);
  const stages: ComputedStage[] = [];
  const total = t.stages.length;

  t.stages.forEach((stage, idx) => {
    const cfg = stageConfigOf(stage);
    const isLast = idx === total - 1;
    const prev = stages[idx - 1];
    const generated = !!stage.generatedAt;
    const complete = generated && stage.matches.length > 0 && stage.matches.every(isMatchClosed);
    const out: ComputedStage = {
      stageId: stage.id,
      order: stage.order,
      type: stage.type,
      config: cfg,
      isLast,
      generated,
      complete,
      groups: [],
      placements: [],
    };

    if (stage.type === 'POINTS' || stage.type === 'ROUND_ROBIN') {
      const prevRows = prev ? prev.groups.flatMap((g) => g.rows) : [];
      const carryOver =
        stage.type === 'POINTS' && cfg.resetPoints === false
          ? new Map(prevRows.map((r) => [r.entryId, r.points]))
          : undefined;
      const previousRank = new Map(prevRows.map((r) => [r.entryId, r.rank]));
      for (const group of stage.groups) {
        const members = group.members.map((m) => m.entryId);
        const manualRank = new Map(
          group.members
            .filter((m) => m.tiebreakRank !== null)
            .map((m) => [m.entryId, m.tiebreakRank as number]),
        );
        const matches = stage.matches
          .filter((m) => m.groupId === group.id && m.resultStatus === 'CONFIRMED' && m.status !== 'CANCELLED')
          .map(toResultInput);
        const res = computeStandings({
          members,
          matches,
          mode: stage.type,
          scoring: config.scoring,
          tiebreakers: config.tiebreakers,
          carryOver,
          previousRank,
          manualRank,
          qualifiers: isLast ? 0 : (cfg.qualifiersPerGroup ?? 0),
          decisivePlaces: isLast ? t.prizePlaces : 0,
        });
        out.groups.push({ groupId: group.id, rows: res.rows, unresolvedTies: res.unresolvedTies });
      }
    } else {
      out.placements = bracketPlacements(
        stage.type,
        stage.matches.map((m) => ({
          bracket: m.bracket,
          round: m.round,
          winnerEntryId: m.winnerEntryId,
          loserEntryId: m.loserEntryId,
          finished: m.resultStatus === 'CONFIRMED',
        })),
      );
    }
    stages.push(out);
  });

  return { config, stages, ranking: overallRanking(t, stages) };
}

function stageEntries(stage: FullStage) {
  const ids = new Set<string>();
  stage.groups.forEach((g) => g.members.forEach((m) => ids.add(m.entryId)));
  stage.matches.forEach((m) => m.slots.forEach((s) => s.entryId && ids.add(s.entryId)));
  return ids;
}

/**
 * Clasificación general: primero la última etapa jugada, luego los eliminados
 * en etapas anteriores (por su posición en grupo y puntos).
 */
function overallRanking(t: FullTournament, computed: ComputedStage[]): RankingRow[] {
  const out: RankingRow[] = [];
  const placed = new Set<string>();
  const generated = computed.filter((c) => c.generated);

  for (let i = generated.length - 1; i >= 0; i--) {
    const c = generated[i];
    const stage = t.stages.find((s) => s.id === c.stageId)!;
    const start = out.length;

    if (c.placements.length) {
      for (const p of c.placements) {
        if (placed.has(p.entryId)) continue;
        out.push({ entryId: p.entryId, place: start + p.place, stageOrder: c.order });
        placed.add(p.entryId);
      }
    }

    if (c.groups.length) {
      const rows = c.groups
        .flatMap((g) => g.rows)
        .filter((r) => !placed.has(r.entryId))
        .sort((a, b) => a.rank - b.rank || b.points - a.points);
      let prev: StandingRow | null = null;
      let place = out.length;
      for (const r of rows) {
        const samePlace = !!prev && prev.rank === r.rank && prev.points === r.points && r.tied;
        if (!samePlace) place = out.length + 1;
        out.push({ entryId: r.entryId, place, stageOrder: c.order });
        placed.add(r.entryId);
        prev = r;
      }
    }

    // En llaves sin terminar: los que siguen vivos comparten el siguiente lugar.
    const rest = [...stageEntries(stage)].filter((id) => !placed.has(id));
    if (rest.length) {
      const place = out.length + 1;
      for (const id of rest) {
        out.push({ entryId: id, place, stageOrder: c.order });
        placed.add(id);
      }
    }
  }
  return out;
}
