import {
  MARIO_KART_POINTS,
  balancedSizes,
  normalizeConfig,
  presetStages,
  validateConfig,
} from './config';
import { TOURNAMENT_TEMPLATES, findTemplate } from './templates';
import {
  buildDoubleElimination,
  buildSingleElimination,
  distributeSnake,
  placeInto,
  pointsGroupSchedule,
  resolveByes,
  roundRobinSchedule,
  seedOrder,
  shuffle,
  type BracketMatch,
} from './structure';
import {
  bracketPlacements,
  computeSlotPoints,
  computeStandings,
  orderQualifiers,
} from './standings';
import type { MatchResultInput, ScoringConfig } from './types';

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${i + 1}`);
let counter = 0;
const makeKey = () => `m${++counter}`;

function play(matches: BracketMatch[], key: string, winner: string) {
  const byKey = new Map(matches.map((m) => [m.key, m]));
  const m = byKey.get(key)!;
  const loser = m.slots.find((s) => s.entryId && s.entryId !== winner)!.entryId;
  m.finished = true;
  m.winnerEntryId = winner;
  m.loserEntryId = loser;
  placeInto(byKey, m.next, winner);
  placeInto(byKey, m.loserNext, loser);
  resolveByes(matches);
}

/** Juega toda la llave: gana siempre el de menor número (p1 mejor sembrado). */
function playAll(matches: BracketMatch[]) {
  for (let guard = 0; guard < 200; guard++) {
    const ready = matches.find(
      (m) => !m.finished && m.slots.every((s) => s.entryId),
    );
    if (!ready) return;
    const [a, b] = ready.slots.map((s) => s.entryId!);
    const winner = Number(a.slice(1)) < Number(b.slice(1)) ? a : b;
    play(matches, ready.key, winner);
  }
}

describe('config / validación', () => {
  it('reparte grupos equilibrados', () => {
    expect(balancedSizes(16, 2)).toEqual([8, 8]);
    expect(balancedSizes(10, 3)).toEqual([4, 3, 3]);
  });

  it('valida la plantilla de Halo: 16 → 2×8 → final 8', () => {
    const t = findTemplate('halo-reach')!;
    const r = validateConfig({
      participants: 16,
      playersPerMatch: t.playersPerMatch,
      stations: 1,
      prizePlaces: 3,
      config: t.config,
    });
    expect(r.ok).toBe(true);
    expect(r.plan[0].groupSizes).toEqual([8, 8]);
    expect(r.plan[0].matches).toBe(4);
    expect(r.plan[0].advancing).toBe(8);
    expect(r.plan[1].groupSizes).toEqual([8]);
    expect(r.plan[1].matches).toBe(2);
    expect(r.finalists).toBe(8);
  });

  it('valida la plantilla de Mario Kart: 16 → 4×4 → 2 semis de 4 → final de 4', () => {
    const t = findTemplate('mario-kart-8')!;
    const r = validateConfig({
      participants: 16,
      playersPerMatch: 4,
      stations: 1,
      prizePlaces: 3,
      config: t.config,
    });
    expect(r.ok).toBe(true);
    expect(r.plan.map((p) => p.groupSizes)).toEqual([[4, 4, 4, 4], [4, 4], [4]]);
    expect(r.plan.map((p) => p.matches)).toEqual([12, 6, 3]);
    expect(r.finalists).toBe(4);
  });

  it('sugiere alternativas cuando los grupos quedan desiguales', () => {
    const t = findTemplate('mario-kart-8')!;
    const r = validateConfig({ participants: 14, playersPerMatch: 4, stations: 1, config: t.config });
    expect(r.warnings.some((w) => w.includes('desiguales'))).toBe(true);
    expect(r.suggestions.length).toBeGreaterThan(0);
  });

  it('rechaza clasificados de más y llaves con varios jugadores simultáneos', () => {
    const bad = normalizeConfig({
      stages: [
        { name: 'G', type: 'POINTS', groupCount: 2, roundsPerGroup: 1, qualifiersPerGroup: 4 },
        { name: 'F', type: 'SINGLE_ELIM' },
      ],
    });
    const r = validateConfig({ participants: 8, playersPerMatch: 4, stations: 1, config: bad });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/clasifican 4/);
    expect(r.errors.join(' ')).toMatch(/1 vs 1/);
  });

  it('cuenta BYEs y partidas en eliminación directa', () => {
    const cfg = normalizeConfig({ stages: presetStages('SINGLE_ELIMINATION', 6, 2) });
    const r = validateConfig({ participants: 6, playersPerMatch: 2, stations: 2, config: cfg });
    expect(r.ok).toBe(true);
    expect(r.plan[0].byes).toBe(2);
    expect(r.plan[0].matches).toBe(6); // 5 + tercer lugar
  });

  it('todas las plantillas son viables con su cupo máximo', () => {
    for (const t of TOURNAMENT_TEMPLATES) {
      const r = validateConfig({
        participants: t.maxParticipants,
        playersPerMatch: t.playersPerMatch,
        stations: t.stations,
        config: t.config,
      });
      expect(r.errors).toEqual([]);
    }
  });
});

describe('grupos y calendario', () => {
  it('reparte en serpiente separando sembrados', () => {
    const g = distributeSnake(ids(8), 2);
    expect(g).toEqual([
      ['p1', 'p4', 'p5', 'p8'],
      ['p2', 'p3', 'p6', 'p7'],
    ]);
  });

  it('shuffle conserva todos los elementos', () => {
    const s = shuffle(ids(10), () => 0.3);
    expect([...s].sort()).toEqual(ids(10).sort());
  });

  it('un grupo que cabe en una partida juega todos juntos cada ronda', () => {
    const plan = pointsGroupSchedule(ids(8), 2, 8);
    expect(plan).toHaveLength(2);
    expect(plan[0].entryIds).toHaveLength(8);
  });

  it('grupos más grandes que la partida se dividen en heats equilibrados y rotan', () => {
    const plan = pointsGroupSchedule(ids(8), 2, 4);
    expect(plan).toHaveLength(4);
    expect(plan.every((h) => h.entryIds.length === 4)).toBe(true);
    const r1 = plan.filter((h) => h.round === 1).map((h) => h.entryIds.join());
    const r2 = plan.filter((h) => h.round === 2).map((h) => h.entryIds.join());
    expect(r1).not.toEqual(r2);
  });

  it('round robin: cada par se enfrenta una vez', () => {
    const plan = roundRobinSchedule(ids(5));
    expect(plan).toHaveLength(10);
    const pairs = new Set(plan.map((p) => [p.home, p.away].sort().join('-')));
    expect(pairs.size).toBe(10);
  });
});

describe('llaves', () => {
  it('orden de siembra estándar', () => {
    expect(seedOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });

  it('eliminación directa con BYE avanza automáticamente', () => {
    const m = buildSingleElimination(ids(6), { thirdPlaceMatch: true, makeKey });
    const r1 = m.filter((x) => x.bracket === 'W' && x.round === 1);
    expect(r1).toHaveLength(4);
    const byes = r1.filter((x) => x.isBye);
    expect(byes).toHaveLength(2);
    // p1 y p2 pasan directo a semifinal
    const semis = m.filter((x) => x.bracket === 'W' && x.round === 2);
    const inSemis = semis.flatMap((s) => s.slots.map((x) => x.entryId)).filter(Boolean);
    expect(inSemis).toEqual(expect.arrayContaining(['p1', 'p2']));
  });

  it('eliminación directa completa define podio con tercer lugar', () => {
    const m = buildSingleElimination(ids(8), { thirdPlaceMatch: true, makeKey });
    playAll(m);
    const places = bracketPlacements('SINGLE_ELIM', m);
    expect(places.slice(0, 4)).toEqual([
      { entryId: 'p1', place: 1 },
      { entryId: 'p2', place: 2 },
      { entryId: 'p3', place: 3 },
      { entryId: 'p4', place: 4 },
    ]);
  });

  it('doble eliminación: estructura y campeón', () => {
    const m = buildDoubleElimination(ids(8), { makeKey });
    expect(m.filter((x) => x.bracket === 'W')).toHaveLength(7);
    expect(m.filter((x) => x.bracket === 'L')).toHaveLength(6);
    expect(m.filter((x) => x.bracket === 'GF')).toHaveLength(1);
    playAll(m);
    const places = bracketPlacements('DOUBLE_ELIM', m);
    expect(places[0]).toEqual({ entryId: 'p1', place: 1 });
    expect(places[1].place).toBe(2);
    expect(places[2].place).toBe(3);
  });

  it('doble eliminación con 5 participantes resuelve BYEs en la llave de perdedores', () => {
    const m = buildDoubleElimination(ids(5), { makeKey });
    playAll(m);
    expect(m.every((x) => x.finished)).toBe(true);
    const places = bracketPlacements('DOUBLE_ELIM', m);
    expect(places[0].entryId).toBe('p1');
  });
});

describe('puntuación y clasificación', () => {
  const mk: ScoringConfig = {
    mode: 'POSITION_TABLE',
    positionPoints: MARIO_KART_POINTS,
    winPoints: 3,
    drawPoints: 1,
    lossPoints: 0,
  };

  it('calcula puntos por posición, bajas y puntos directos', () => {
    expect(computeSlotPoints(mk, { entryId: 'a', position: 1 })).toBe(15);
    expect(computeSlotPoints(mk, { entryId: 'a', position: 4 })).toBe(9);
    expect(computeSlotPoints({ ...mk, mode: 'KILLS' }, { entryId: 'a', kills: 12 })).toBe(12);
    expect(computeSlotPoints({ ...mk, mode: 'RAW_POINTS' }, { entryId: 'a', score: 42 })).toBe(42);
  });

  const race = (id: string, order: string[]): MatchResultInput => ({
    matchId: id,
    slots: order.map((entryId, i) => ({
      entryId,
      position: i + 1,
      points: MARIO_KART_POINTS[i],
    })),
  });

  it('suma carreras y marca clasificados', () => {
    const res = computeStandings({
      members: ['a', 'b', 'c', 'd'],
      matches: [race('1', ['a', 'b', 'c', 'd']), race('2', ['b', 'a', 'c', 'd']), race('3', ['a', 'c', 'b', 'd'])],
      mode: 'POINTS',
      scoring: mk,
      tiebreakers: ['WINS'],
      qualifiers: 2,
      decisivePlaces: 0,
    });
    expect(res.rows.map((r) => r.entryId)).toEqual(['a', 'b', 'c', 'd']);
    expect(res.rows[0].points).toBe(15 + 12 + 15);
    expect(res.rows.filter((r) => r.qualified).map((r) => r.entryId)).toEqual(['a', 'b']);
    expect(res.unresolvedTies).toEqual([]);
  });

  it('Halo: clasifica por bajas y desempata por menos muertes', () => {
    const halo: ScoringConfig = { ...mk, mode: 'KILLS' };
    const res = computeStandings({
      members: ['a', 'b', 'c'],
      matches: [
        {
          matchId: '1',
          slots: [
            { entryId: 'a', kills: 10, deaths: 5, points: 10 },
            { entryId: 'b', kills: 10, deaths: 3, points: 10 },
            { entryId: 'c', kills: 2, deaths: 9, points: 2 },
          ],
        },
      ],
      mode: 'POINTS',
      scoring: halo,
      tiebreakers: ['FEWEST_DEATHS'],
      qualifiers: 1,
      decisivePlaces: 0,
    });
    expect(res.rows.map((r) => r.entryId)).toEqual(['b', 'a', 'c']);
    expect(res.unresolvedTies).toEqual([]);
  });

  it('detecta empate en la frontera de clasificación y lo resuelve con partida de desempate', () => {
    const base = {
      members: ['a', 'b', 'c'],
      mode: 'POINTS' as const,
      scoring: { ...mk, mode: 'KILLS' as const },
      tiebreakers: ['TIEBREAKER_MATCH' as const],
      qualifiers: 1,
      decisivePlaces: 0,
    };
    const tiedMatch: MatchResultInput = {
      matchId: '1',
      slots: [
        { entryId: 'a', kills: 5, points: 5 },
        { entryId: 'b', kills: 5, points: 5 },
        { entryId: 'c', kills: 1, points: 1 },
      ],
    };
    const before = computeStandings({ ...base, matches: [tiedMatch] });
    expect(before.unresolvedTies).toEqual([['a', 'b']]);
    expect(before.rows.filter((r) => r.qualified)).toHaveLength(0);

    const after = computeStandings({
      ...base,
      matches: [
        tiedMatch,
        {
          matchId: 'tb',
          isTiebreaker: true,
          slots: [
            { entryId: 'a', kills: 1, points: 1 },
            { entryId: 'b', kills: 3, points: 3 },
          ],
        },
      ],
    });
    expect(after.unresolvedTies).toEqual([]);
    expect(after.rows[0].entryId).toBe('b');
    expect(after.rows[0].qualified).toBe(true);
    // la partida de desempate no suma a la tabla
    expect(after.rows[0].points).toBe(5);
  });

  it('resuelve empates con orden manual', () => {
    const res = computeStandings({
      members: ['a', 'b'],
      matches: [],
      mode: 'POINTS',
      scoring: mk,
      tiebreakers: [],
      manualRank: new Map([
        ['b', 1],
        ['a', 2],
      ]),
      qualifiers: 0,
      decisivePlaces: 3,
    });
    expect(res.rows.map((r) => r.entryId)).toEqual(['b', 'a']);
    expect(res.unresolvedTies).toEqual([]);
  });

  it('empate en el podio de la final requiere resolución', () => {
    const res = computeStandings({
      members: ['a', 'b', 'c', 'd'],
      matches: [race('1', ['a', 'b', 'c', 'd'])].map((m) => ({
        ...m,
        slots: m.slots.map((s) => (s.entryId === 'd' ? { ...s, points: 10 } : s)),
      })),
      mode: 'POINTS',
      scoring: mk,
      tiebreakers: [],
      qualifiers: 0,
      decisivePlaces: 3,
    });
    expect(res.unresolvedTies).toEqual([expect.arrayContaining(['c', 'd'])]);
  });

  it('acumula puntos de la etapa anterior cuando no hay reinicio', () => {
    const res = computeStandings({
      members: ['a', 'b'],
      matches: [race('1', ['b', 'a'])],
      mode: 'POINTS',
      scoring: mk,
      tiebreakers: [],
      carryOver: new Map([
        ['a', 30],
        ['b', 0],
      ]),
      qualifiers: 0,
      decisivePlaces: 2,
    });
    expect(res.rows[0]).toMatchObject({ entryId: 'a', points: 42, carriedPoints: 30 });
  });

  it('round robin 1 vs 1 con cara a cara', () => {
    const wl: ScoringConfig = { ...mk, mode: 'WIN_LOSS' };
    const g = (a: string, sa: number, b: string, sb: number): MatchResultInput => ({
      matchId: `${a}${b}`,
      slots: [
        { entryId: a, score: sa, points: 0 },
        { entryId: b, score: sb, points: 0 },
      ],
    });
    const res = computeStandings({
      members: ['a', 'b', 'c'],
      matches: [g('a', 2, 'b', 1), g('b', 2, 'c', 1), g('c', 2, 'a', 1)],
      mode: 'ROUND_ROBIN',
      scoring: wl,
      tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFF'],
      qualifiers: 1,
      decisivePlaces: 0,
    });
    // triple empate circular sin desempate posible → se reporta
    expect(res.unresolvedTies).toHaveLength(1);
    expect(res.rows.every((r) => r.points === 3)).toBe(true);
  });

  it('ordena clasificados: primeros lugares antes que segundos', () => {
    const mkRows = (entries: [string, number][]) =>
      entries.map(([entryId, points], i) => ({
        entryId,
        points,
        rank: i + 1,
        qualified: i < 2,
      })) as never;
    const order = orderQualifiers(
      [mkRows([['a1', 30], ['a2', 20]]), mkRows([['b1', 40], ['b2', 10]])],
      2,
    );
    expect(order).toEqual(['b1', 'a1', 'a2', 'b2']);
  });
});
