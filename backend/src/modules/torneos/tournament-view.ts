import { calendarDateKey } from '../../common/mexico-time';
import { computeTournament, isMatchClosed, type FullTournament } from './tournament-compute';
import { shortFromDisplay, shortName } from './tournament.helpers';

type ViewPlayer = FullTournament['entries'][number]['players'][number];

export function publicPlayerName(p: Pick<ViewPlayer, 'alias' | 'displayName' | 'participant'>) {
  if (p.alias?.trim()) return p.alias.trim();
  return p.participant ? shortName(p.participant) : shortFromDisplay(p.displayName);
}

/** Nombre completo y, si tiene, su alias o gamertag: "Juan Pérez López · GamerX". */
export function playerLabel(p: Pick<ViewPlayer, 'alias' | 'displayName'>) {
  const full = p.displayName.trim();
  const alias = p.alias?.trim();
  if (!full) return alias || '';
  if (alias && alias.toLocaleLowerCase('es') !== full.toLocaleLowerCase('es')) return `${full} · ${alias}`;
  return full;
}

/** Texto visible de una inscripción: nombre completo con gamertag, o equipo/pareja con sus integrantes. */
export function entryLabel(
  entry: Pick<FullTournament['entries'][number], 'name' | 'players'>,
  modality: string,
) {
  const players = entry.players.filter((p) => p.status !== 'WITHDRAWN');
  if (modality === 'INDIVIDUAL') {
    const p = players[0] ?? entry.players[0];
    return p ? playerLabel(p) || entry.name : entry.name;
  }
  const team = entry.name.trim().toLocaleLowerCase('es');
  const members = players
    .map((p) => {
      const alias = p.alias?.trim();
      // Si el gamertag es el mismo nombre de la pareja o equipo, no se repite.
      return alias && alias.toLocaleLowerCase('es') === team ? playerLabel({ ...p, alias: null }) : playerLabel(p);
    })
    .filter(Boolean);
  if (!members.length) return entry.name;
  if (members.length === 1 && members[0].toLocaleLowerCase('es') === entry.name.toLocaleLowerCase('es')) return entry.name;
  return `${entry.name} · ${members.join(' / ')}`;
}

/**
 * Vista completa del torneo (estructura, tablas, partidas, clasificación y podio).
 * Cada inscripción incluye `label` con el nombre completo y el gamertag para mostrarlo
 * en las vistas y en la proyección. `name` conserva el nombre guardado de la inscripción.
 */
export function buildTournamentView(t: FullTournament, opts: { admin: boolean }) {
  const { config, stages, ranking } = computeTournament(t);

  const entries = t.entries.map((e) => ({
    id: e.id,
    name: e.name,
    label: entryLabel(e, t.modality),
    active: e.active,
    seed: e.seed,
    members: e.players
      .filter((p) => p.status !== 'WITHDRAWN')
      .map((p) => playerLabel(p)),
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
          scoreDetails: (sl.scoreDetails as (number | null)[][] | null) ?? null,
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
