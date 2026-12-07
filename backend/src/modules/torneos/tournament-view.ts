import { calendarDateKey } from '../../common/mexico-time';
import { computeTournament, isMatchClosed, type FullTournament } from './tournament-compute';
import { shortFromDisplay, shortName } from './tournament.helpers';

type ViewPlayer = FullTournament['entries'][number]['players'][number];

export function publicPlayerName(p: Pick<ViewPlayer, 'alias' | 'displayName' | 'participant'>) {
  if (p.alias?.trim()) return p.alias.trim();
  return p.participant ? shortName(p.participant) : shortFromDisplay(p.displayName);
}

/**
 * Vista completa del torneo (estructura, tablas, partidas, clasificación y podio).
 * En modo público solo se exponen nombres públicos (alias o "Nombre I.").
 */
export function buildTournamentView(t: FullTournament, opts: { admin: boolean }) {
  const { config, stages, ranking } = computeTournament(t);

  const entries = t.entries.map((e) => ({
    id: e.id,
    name: e.name,
    active: e.active,
    seed: e.seed,
    members: e.players
      .filter((p) => p.status !== 'WITHDRAWN')
      .map((p) => publicPlayerName(p)),
  }));

  const stagesOut = t.stages.map((s, i) => {
    const c = stages[i];
    return {
      id: s.id,
      order: s.order,
      name: s.name,
      type: s.type,
      status: s.status,
      config: c.config,
      generated: c.generated,
      complete: c.complete,
      isLast: c.isLast,
      placements: c.placements,
      groups: s.groups.map((g) => {
        const cg = c.groups.find((x) => x.groupId === g.id);
        return {
          id: g.id,
          name: g.name,
          order: g.order,
          members: g.members.map((m) => m.entryId),
          standings: cg?.rows ?? [],
          unresolvedTies: c.complete ? (cg?.unresolvedTies ?? []) : [],
        };
      }),
      matches: s.matches.map((m) => ({
        id: m.id,
        stageId: s.id,
        groupId: m.groupId,
        bracket: m.bracket,
        round: m.round,
        order: m.order,
        label: m.label,
        status: m.status,
        resultStatus: m.resultStatus,
        isBye: m.isBye,
        isTiebreaker: m.isTiebreaker,
        station: m.station,
        scheduledAt: m.scheduledAt,
        startedAt: m.startedAt,
        finishedAt: m.finishedAt,
        notes: opts.admin ? m.notes : undefined,
        winnerEntryId: m.winnerEntryId,
        loserEntryId: m.loserEntryId,
        nextMatchId: m.nextMatchId,
        nextSlot: m.nextSlot,
        loserNextMatchId: m.loserNextMatchId,
        slots: m.slots.map((sl) => ({
          slot: sl.slot,
          entryId: sl.entryId,
          isBye: sl.isBye,
          position: sl.position,
          points: sl.points,
          kills: sl.kills,
          deaths: sl.deaths,
          assists: sl.assists,
          score: sl.score,
        })),
      })),
    };
  });

  const allMatches = stagesOut.flatMap((s) => s.matches).filter((m) => !m.isBye);
  const done = allMatches.filter(isMatchClosed).length;
  const live = allMatches.filter((m) => m.status === 'IN_PROGRESS');
  const upcoming = allMatches
    .filter((m) => m.status === 'PENDING' && m.slots.every((s) => s.entryId || s.isBye))
    .sort(
      (a, b) =>
        (a.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER) -
        (b.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER),
    )
    .slice(0, 8);

  const finished = t.status === 'FINISHED';
  const podium = finished ? ranking.filter((r) => r.place <= Math.max(1, t.prizePlaces)) : [];
  const pendingTies = stagesOut.flatMap((s) =>
    s.groups.flatMap((g) =>
      g.unresolvedTies.map((entryIds) => ({ stageId: s.id, groupId: g.id, groupName: g.name, entryIds })),
    ),
  );

  return {
    tournament: {
      id: t.id,
      slug: t.slug,
      name: t.name,
      game: t.game,
      templateKey: t.templateKey,
      description: t.description,
      coverImageUrl: t.coverImageUrl,
      startDate: calendarDateKey(t.startDate),
      endDate: t.endDate ? calendarDateKey(t.endDate) : null,
      startTime: t.startTime,
      endTime: t.endTime,
      location: t.location,
      rules: t.rules,
      prizes: t.prizes,
      prizePlaces: t.prizePlaces,
      status: t.status,
      modality: t.modality,
      teamSize: t.teamSize,
      format: t.format,
      playersPerMatch: t.playersPerMatch,
      stations: t.stations,
      minParticipants: t.minParticipants,
      maxParticipants: t.maxParticipants,
      registrationMode: t.registrationMode,
      structureConfirmedAt: t.structureConfirmedAt,
      event: t.event
        ? {
            id: t.event.id,
            name: t.event.name,
            date: calendarDateKey(t.event.date),
            startTime: t.event.startTime,
            endTime: t.event.endTime,
          }
        : null,
    },
    scoring: config.scoring,
    tiebreakers: config.tiebreakers,
    trackStats: config.trackStats,
    gameSettings: config.gameSettings,
    matchDurationMin: config.matchDurationMin,
    entries,
    stages: stagesOut,
    ranking,
    podium,
    pendingTies,
    progress: {
      total: allMatches.length,
      done,
      percent: allMatches.length ? Math.round((done / allMatches.length) * 100) : 0,
    },
    liveMatchIds: live.map((m) => m.id),
    upcomingMatchIds: upcoming.map((m) => m.id),
  };
}

export type TournamentView = ReturnType<typeof buildTournamentView>;
