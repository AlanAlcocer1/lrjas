import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import type { ActividadesUser } from '../actividades/guards/permissions.guard';
import {
  buildDoubleElimination,
  buildSingleElimination,
  computeSlotPoints,
  distributeSnake,
  normalizeConfig,
  orderQualifiers,
  pointsGroupSchedule,
  resolveByes,
  roundRobinSchedule,
  shuffle,
  validateConfig,
  type BracketMatch,
  type StageConfig,
} from './engine';
import { entryLabel } from './tournament-view';
import {
  computeTournament,
  fullTournamentInclude,
  stageConfigOf,
  type FullTournament,
} from './tournament-compute';
import {
  ACTIVE_PLAYER_STATUSES,
  assertCanManage,
  tournamentStartUtc,
  writeLog,
  type Tx,
} from './tournament.helpers';
import { TournamentRealtimeService } from './tournament-realtime.service';
import type {
  SaveResultsDto,
  StructureConfirmDto,
  StructurePreviewDto,
  TiebreakDto,
  UpdateMatchDto,
} from './dto/tournament.dto';

const TX_OPTIONS = { timeout: 30000, maxWait: 10000 };
const GROUP_LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const BRACKET_SORT: Record<string, number> = { W: 0, L: 1, '3P': 2, GF: 3 };

type Assignment = { groups?: string[][]; seeds?: string[] };

export type AdvanceInfo = {
  stageComplete: boolean;
  pendingTies?: { groupId: string; entryIds: string[] }[];
  nextStage?: string;
  finished?: boolean;
};

function groupName(stageCfg: StageConfig, index: number, total: number) {
  if (total === 1) return stageCfg.name;
  return `Grupo ${GROUP_LETTERS[index] ?? index + 1}`;
}

@Injectable()
export class TournamentEngineService {
  constructor(
    private prisma: PrismaService,
    private realtime: TournamentRealtimeService,
  ) {}

  async loadFull(db: Tx | PrismaService, id: string): Promise<FullTournament> {
    const t = await db.tournament.findUnique({ where: { id }, include: fullTournamentInclude });
    if (!t) throw new NotFoundException('Torneo no encontrado');
    return t;
  }

  /** Inscripciones que entran a la estructura (activas y con jugadores vigentes). */
  eligibleEntries(t: FullTournament, onlyCheckedIn: boolean) {
    return t.entries.filter(
      (e) =>
        e.active &&
        e.players.some((p) =>
          onlyCheckedIn ? p.status === 'CHECKED_IN' : ACTIVE_PLAYER_STATUSES.includes(p.status),
        ),
    );
  }

  private defaultOnlyCheckedIn(t: FullTournament) {
    return t.entries.some((e) => e.players.some((p) => p.status === 'CHECKED_IN'));
  }

  // ── Estructura ────────────────────────────────────────

  async preview(id: string, dto: StructurePreviewDto, user: ActividadesUser) {
    const t = await this.loadFull(this.prisma, id);
    assertCanManage(user, t);
    const onlyCheckedIn = dto.onlyCheckedIn ?? this.defaultOnlyCheckedIn(t);
    const entries = this.eligibleEntries(t, onlyCheckedIn);
    const ordered = [...entries].sort(
      (a, b) => (a.seed ?? Number.MAX_SAFE_INTEGER) - (b.seed ?? Number.MAX_SAFE_INTEGER),
    );
    const ids = dto.random ? shuffle(ordered.map((e) => e.id)) : ordered.map((e) => e.id);
    const config = normalizeConfig(t.config);
    const validation = validateConfig({
      participants: ids.length,
      playersPerMatch: t.playersPerMatch,
      stations: t.stations,
      minParticipants: t.minParticipants,
      prizePlaces: t.prizePlaces,
      config,
    });
    const first = config.stages[0];
    const assignment = this.initialAssignment(first, ids);
    const groupNames = assignment.groups?.map((_, i, all) => groupName(first, i, all.length));
    const bracket = assignment.seeds ? this.buildBracket(first, assignment.seeds).map(this.bracketPreview) : undefined;

    return {
      onlyCheckedIn,
      structureConfirmed: !!t.structureConfirmedAt,
      validation,
      stage: { name: first.name, type: first.type, ...assignment, groupNames, bracket },
      entries: entries.map((e) => ({ id: e.id, name: entryLabel(e, t.modality) })),
    };
  }

  private bracketPreview = (m: BracketMatch) => ({
    key: m.key,
    bracket: m.bracket,
    round: m.round,
    order: m.order,
    label: m.label,
    isBye: m.isBye,
    slots: m.slots,
  });

  private initialAssignment(stage: StageConfig, ids: string[]): Assignment {
    if (stage.type === 'POINTS' || stage.type === 'ROUND_ROBIN') {
      const g = Math.max(1, Math.min(stage.groupCount ?? 1, Math.floor(ids.length / 2) || 1));
      return { groups: distributeSnake(ids, g) };
    }
    return { seeds: ids };
  }

  private buildBracket(stage: StageConfig, seeds: string[]) {
    return stage.type === 'DOUBLE_ELIM'
      ? buildDoubleElimination(seeds)
      : buildSingleElimination(seeds, { thirdPlaceMatch: stage.thirdPlaceMatch });
  }

  async confirm(id: string, dto: StructureConfirmDto, user: ActividadesUser) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${id} FOR UPDATE`;
      const t = await this.loadFull(tx, id);
      assertCanManage(user, t);
      if (!['REGISTRATION_CLOSED', 'PREPARATION'].includes(t.status)) {
        throw new BadRequestException('Cierra las inscripciones antes de confirmar la estructura');
      }
      if (t.stages.length || t.structureConfirmedAt) {
        throw new ConflictException('La estructura ya fue generada. Reiníciala si necesitas cambiarla.');
      }
      const onlyCheckedIn = dto.onlyCheckedIn ?? this.defaultOnlyCheckedIn(t);
      const eligible = new Set(this.eligibleEntries(t, onlyCheckedIn).map((e) => e.id));
      const config = normalizeConfig(t.config);
      const first = config.stages[0];
      const isGroups = first.type === 'POINTS' || first.type === 'ROUND_ROBIN';

      const assigned = isGroups ? (dto.groups ?? []).flat() : (dto.seeds ?? []);
      if (isGroups && (!dto.groups || dto.groups.some((g) => !Array.isArray(g)))) {
        throw new BadRequestException('Faltan los grupos');
      }
      const unique = new Set(assigned);
      if (unique.size !== assigned.length) throw new BadRequestException('Hay participantes repetidos');
      if (unique.size !== eligible.size || [...unique].some((e) => !eligible.has(e))) {
        throw new BadRequestException(
          'La distribución no coincide con los participantes vigentes. Vuelve a generar la vista previa.',
        );
      }
      if (unique.size < t.minParticipants) {
        throw new BadRequestException(
          `Hay ${unique.size} participantes y el mínimo es ${t.minParticipants}.`,
        );
      }
      const validation = validateConfig({
        participants: unique.size,
        playersPerMatch: t.playersPerMatch,
        stations: t.stations,
        config,
      });
      if (!validation.ok) throw new BadRequestException(validation.errors.join(' '));
      if (isGroups) {
        const expected = validation.plan[0].groupSizes.length;
        if (dto.groups!.length !== expected) {
          throw new BadRequestException(`Se esperaban ${expected} grupos.`);
        }
        if (dto.groups!.some((g) => g.length < 2)) {
          throw new BadRequestException('Cada grupo necesita al menos 2 participantes.');
        }
        const q = first.qualifiersPerGroup ?? 0;
        if (config.stages.length > 1 && dto.groups!.some((g) => g.length <= q)) {
          throw new BadRequestException(`Cada grupo necesita más de ${q} participantes (clasifican ${q}).`);
        }
      }

      const stageRows = [];
      for (const [order, cfg] of config.stages.entries()) {
        stageRows.push(
          await tx.tournamentStage.create({
            data: {
              tournamentId: id,
              order,
              name: cfg.name,
              type: cfg.type,
              config: cfg as unknown as Prisma.InputJsonValue,
            },
          }),
        );
      }
      await this.generateStage(
        tx,
        t,
        stageRows[0],
        first,
        isGroups ? { groups: dto.groups } : { seeds: dto.seeds },
      );
      // Siembra para referencia en vistas y reportes
      for (const [i, entryId] of assigned.entries()) {
        await tx.tournamentEntry.update({ where: { id: entryId }, data: { seed: i + 1 } });
      }
      await tx.tournament.update({
        where: { id },
        data: { structureConfirmedAt: new Date(), status: 'PREPARATION' },
      });
      await writeLog(tx, {
        tournamentId: id,
        participantId: user.id,
        action: 'structure_confirmed',
        data: { participants: unique.size, stages: config.stages.map((s) => s.name) },
      });
    }, TX_OPTIONS);
    this.realtime.emit(id);
    return { ok: true };
  }

  async resetStructure(id: string, user: ActividadesUser) {
    await this.prisma.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${id} FOR UPDATE`;
      const t = await this.loadFull(tx, id);
      assertCanManage(user, t);
      if (['IN_PROGRESS', 'FINISHED'].includes(t.status)) {
        throw new BadRequestException('El torneo ya inició: la estructura no se puede reiniciar.');
      }
      const hasResults = t.stages.some((s) =>
        s.matches.some((m) => !m.isBye && m.resultStatus !== 'NONE'),
      );
      if (hasResults) throw new BadRequestException('Ya hay resultados capturados.');
      await tx.tournamentStage.deleteMany({ where: { tournamentId: id } });
      await tx.tournament.update({
        where: { id },
        data: {
          structureConfirmedAt: null,
          status: t.status === 'PREPARATION' ? 'REGISTRATION_CLOSED' : t.status,
        },
      });
      await writeLog(tx, { tournamentId: id, participantId: user.id, action: 'structure_reset' });
    }, TX_OPTIONS);
    this.realtime.emit(id);
    return { ok: true };
  }

  /**
   * Crea grupos y partidas de una etapa. El updateMany sobre generatedAt = null
   * es atómico: si dos procesos intentan generar la misma etapa, solo uno gana.
   */
  private async generateStage(
    tx: Tx,
    t: Pick<FullTournament, 'id' | 'playersPerMatch' | 'stations' | 'startDate' | 'startTime' | 'config'>,
    stage: { id: string; order: number },
    cfg: StageConfig,
    assignment: Assignment,
  ) {
    const claimed = await tx.tournamentStage.updateMany({
      where: { id: stage.id, generatedAt: null },
      data: { generatedAt: new Date(), status: 'IN_PROGRESS' },
    });
    if (claimed.count === 0) throw new ConflictException('Esta etapa ya fue generada');

    type MatchRow = Prisma.TournamentMatchCreateManyInput & { id: string; sortGroup: number };
    const matches: MatchRow[] = [];
    const slots: Prisma.TournamentMatchSlotCreateManyInput[] = [];

    if (cfg.type === 'POINTS' || cfg.type === 'ROUND_ROBIN') {
      const groups = assignment.groups ?? [];
      for (const [gi, members] of groups.entries()) {
        const group = await tx.tournamentGroup.create({
          data: {
            stageId: stage.id,
            name: groupName(cfg, gi, groups.length),
            order: gi,
            members: { create: members.map((entryId, i) => ({ entryId, seed: i })) },
          },
        });
        if (cfg.type === 'POINTS') {
          const plan = pointsGroupSchedule(members, cfg.roundsPerGroup ?? 1, t.playersPerMatch);
          const heats = Math.max(...plan.map((p) => p.heat), 1);
          for (const p of plan) {
            const id = randomUUID();
            matches.push({
              id,
              sortGroup: gi,
              stageId: stage.id,
              groupId: group.id,
              bracket: `G${gi}`,
              round: p.round,
              order: p.heat - 1,
              label: heats > 1 ? `Ronda ${p.round} · Partida ${p.heat}` : `Partida ${p.round}`,
            });
            p.entryIds.forEach((entryId, slot) => slots.push({ matchId: id, slot, entryId }));
          }
        } else {
          const pairs = roundRobinSchedule(members, cfg.legs ?? 1);
          const perRound = new Map<number, number>();
          for (const p of pairs) {
            const order = perRound.get(p.round) ?? 0;
            perRound.set(p.round, order + 1);
            const id = randomUUID();
            matches.push({
              id,
              sortGroup: gi,
              stageId: stage.id,
              groupId: group.id,
              bracket: `G${gi}`,
              round: p.round,
              order,
              label: `Jornada ${p.round}`,
            });
            slots.push({ matchId: id, slot: 0, entryId: p.home }, { matchId: id, slot: 1, entryId: p.away });
          }
        }
      }
    } else {
      const bracket = this.buildBracket(cfg, assignment.seeds ?? []);
      for (const m of bracket) {
        matches.push({
          id: m.key,
          sortGroup: BRACKET_SORT[m.bracket] ?? 9,
          stageId: stage.id,
          bracket: m.bracket,
          round: m.round,
          order: m.order,
          label: m.label,
          isBye: m.isBye,
          status: m.finished ? 'FINISHED' : 'PENDING',
          resultStatus: m.finished ? 'CONFIRMED' : 'NONE',
          winnerEntryId: m.winnerEntryId,
          nextMatchId: m.next?.key ?? null,
          nextSlot: m.next?.slot ?? null,
          loserNextMatchId: m.loserNext?.key ?? null,
          loserNextSlot: m.loserNext?.slot ?? null,
          finishedAt: m.finished ? new Date() : null,
        });
        m.slots.forEach((s, slot) =>
          slots.push({ matchId: m.key, slot, entryId: s.entryId, isBye: s.bye }),
        );
      }
    }

    // Cronograma estimado: partidas por ronda repartidas entre estaciones.
    const config = normalizeConfig(t.config);
    const stations = Math.max(1, t.stations);
    const start = tournamentStartUtc(t.startDate, t.startTime);
    const base = new Date(Math.max(start.getTime(), Date.now()));
    const playable = matches
      .filter((m) => !m.isBye)
      .sort((a, b) => a.round - b.round || a.sortGroup - b.sortGroup || a.order - b.order);
    playable.forEach((m, k) => {
      m.station = `Estación ${(k % stations) + 1}`;
      m.scheduledAt = new Date(base.getTime() + Math.floor(k / stations) * config.matchDurationMin * 60000);
    });

    await tx.tournamentMatch.createMany({
      data: matches.map(({ sortGroup: _sortGroup, ...m }) => m),
    });
    await tx.tournamentMatchSlot.createMany({ data: slots });
  }

  // ── Resultados ────────────────────────────────────────

  private async loadMatchContext(tx: Tx, matchId: string) {
    const match = await tx.tournamentMatch.findUnique({
      where: { id: matchId },
      include: {
        slots: { orderBy: { slot: 'asc' } },
        stage: { include: { tournament: { include: { organizers: { select: { participantId: true } } } } } },
      },
    });
    if (!match) throw new NotFoundException('Partida no encontrada');
    return match;
  }

  async saveResults(matchId: string, dto: SaveResultsDto, user: ActividadesUser) {
    let tournamentId = '';
    let eventId: string | null = null;
    const out = await this.prisma.$transaction(async (tx) => {
      const pre = await this.loadMatchContext(tx, matchId);
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${pre.stage.tournamentId} FOR UPDATE`;
      const match = await this.loadMatchContext(tx, matchId);
      const t = match.stage.tournament;
      tournamentId = t.id;
      eventId = t.eventId;
      assertCanManage(user, t);
      if (t.status === 'CANCELLED') throw new BadRequestException('El torneo está cancelado');
      if (match.isBye) throw new BadRequestException('Es un pase automático (BYE)');
      if (match.status === 'CANCELLED') throw new BadRequestException('La partida está cancelada');

      const stageType = match.stage.type;
      const isOneVsOne = stageType !== 'POINTS' && !match.isTiebreaker;
      const wasConfirmed = match.resultStatus === 'CONFIRMED';

      if (wasConfirmed) {
        if (!user.permissions.includes('tournaments.results_correct')) {
          throw new ForbiddenException('Corregir un resultado confirmado requiere autorización');
        }
        if (!dto.correctionReason?.trim()) {
          throw new BadRequestException('Indica el motivo de la corrección');
        }
        const nextGenerated = await tx.tournamentStage.findFirst({
          where: { tournamentId: t.id, order: match.stage.order + 1, generatedAt: { not: null } },
        });
        if (nextGenerated && !match.isTiebreaker) {
          throw new ConflictException(
            'La siguiente etapa ya se generó con estos resultados; no se puede corregir.',
          );
        }
        const followUps = [match.nextMatchId, match.loserNextMatchId].filter((x): x is string => !!x);
        if (followUps.length) {
          const played = await tx.tournamentMatch.count({
            where: { id: { in: followUps }, isBye: false, resultStatus: { not: 'NONE' } },
          });
          if (played) {
            throw new ConflictException('La llave ya avanzó con este resultado; no se puede corregir.');
          }
        }
      }

      const slotByEntry = new Map(match.slots.filter((s) => s.entryId).map((s) => [s.entryId!, s]));
      for (const r of dto.results) {
        if (!slotByEntry.has(r.entryId)) {
          throw new BadRequestException('Hay resultados de alguien que no juega esta partida');
        }
      }
      if (dto.confirm && dto.results.length !== slotByEntry.size) {
        throw new BadRequestException('Para confirmar captura el resultado de todos los participantes');
      }
      if (isOneVsOne && slotByEntry.size !== 2) {
        throw new BadRequestException('La partida aún no tiene a sus dos participantes');
      }
      const positions = dto.results.map((r) => r.position).filter((p): p is number => !!p);
      if (new Set(positions).size !== positions.length) {
        throw new BadRequestException('Dos participantes no pueden tener la misma posición');
      }

      const config = normalizeConfig(t.config);
      const computed = dto.results.map((r) => {
        let score = r.score ?? null;
        let scoreDetails: (number | null)[][] | null = null;
        if (r.scoreDetails != null) {
          if (
            !Array.isArray(r.scoreDetails) ||
            r.scoreDetails.length > 20 ||
            r.scoreDetails.some(
              (row) =>
                !Array.isArray(row) ||
                row.length > 20 ||
                row.some((v) => v !== null && (typeof v !== 'number' || !Number.isFinite(v) || v < 0 || v > 10000000)),
            )
          ) {
            throw new BadRequestException('El desglose de puntos no es válido');
          }
          scoreDetails = r.scoreDetails;
          const values = scoreDetails.flat().filter((v): v is number => typeof v === 'number');
          if (values.length) score = values.reduce((sum, v) => sum + v, 0);
        }
        if (isOneVsOne && score === null && r.position) score = r.position === 1 ? 1 : 0;
        const points = isOneVsOne ? (score ?? 0) : computeSlotPoints(config.scoring, r);
        return { ...r, score, points, scoreDetails };
      });

      let winnerEntryId: string | null = null;
      let loserEntryId: string | null = null;
      if (isOneVsOne && dto.confirm) {
        const [a, b] = computed;
        if ((a.score ?? 0) === (b.score ?? 0)) {
          if (stageType !== 'ROUND_ROBIN') {
            throw new BadRequestException('En eliminación no puede haber empate: captura quién ganó');
          }
        } else {
          const aWins = (a.score ?? 0) > (b.score ?? 0);
          winnerEntryId = aWins ? a.entryId : b.entryId;
          loserEntryId = aWins ? b.entryId : a.entryId;
        }
      }

      const before = match.slots.map((s) => ({
        entryId: s.entryId,
        position: s.position,
        points: s.points,
        kills: s.kills,
        deaths: s.deaths,
        assists: s.assists,
        score: s.score,
      }));
      for (const r of computed) {
        await tx.tournamentMatchSlot.update({
          where: { id: slotByEntry.get(r.entryId)!.id },
          data: {
            position: r.position ?? null,
            kills: r.kills ?? null,
            deaths: r.deaths ?? null,
            assists: r.assists ?? null,
            score: r.score,
            points: r.points,
            ...(r.scoreDetails !== null ? { scoreDetails: r.scoreDetails as Prisma.InputJsonValue } : {}),
          },
        });
      }
      const now = new Date();
      await tx.tournamentMatch.update({
        where: { id: match.id },
        data: {
          resultStatus: dto.confirm ? 'CONFIRMED' : 'PROVISIONAL',
          status: dto.confirm ? 'FINISHED' : 'IN_PROGRESS',
          notes: dto.notes ?? match.notes,
          startedAt: match.startedAt ?? now,
          finishedAt: dto.confirm ? now : null,
          confirmedById: dto.confirm ? user.id : null,
          confirmedAt: dto.confirm ? now : null,
          winnerEntryId: dto.confirm ? winnerEntryId : null,
          loserEntryId: dto.confirm ? loserEntryId : null,
        },
      });
      if (t.status === 'PREPARATION' || t.status === 'REGISTRATION_CLOSED') {
        await tx.tournament.update({ where: { id: t.id }, data: { status: 'IN_PROGRESS', startedAt: now } });
      }
      await writeLog(tx, {
        tournamentId: t.id,
        participantId: user.id,
        action: wasConfirmed ? 'result_corrected' : dto.confirm ? 'result_confirmed' : 'result_provisional',
        entityType: 'match',
        entityId: match.id,
        data: {
          match: match.label,
          stage: match.stage.name,
          before: wasConfirmed ? before : undefined,
          after: computed,
          reason: dto.correctionReason,
          notes: dto.notes,
        },
      });

      if (dto.confirm && (stageType === 'SINGLE_ELIM' || stageType === 'DOUBLE_ELIM')) {
        await this.propagateBracket(tx, match.stageId, match, winnerEntryId, loserEntryId);
      }
      const advance = dto.confirm ? await this.tryAdvance(tx, t.id, match.stageId, user.id) : undefined;
      return { ok: true, advance };
    }, TX_OPTIONS);
    this.realtime.emit(tournamentId, eventId);
    return out;
  }

  private async propagateBracket(
    tx: Tx,
    stageId: string,
    match: { nextMatchId: string | null; nextSlot: number | null; loserNextMatchId: string | null; loserNextSlot: number | null },
    winner: string | null,
    loser: string | null,
  ) {
    if (match.nextMatchId !== null && match.nextSlot !== null) {
      await tx.tournamentMatchSlot.update({
        where: { matchId_slot: { matchId: match.nextMatchId, slot: match.nextSlot } },
        data: { entryId: winner, isBye: false },
      });
    }
    if (match.loserNextMatchId !== null && match.loserNextSlot !== null) {
      await tx.tournamentMatchSlot.update({
        where: { matchId_slot: { matchId: match.loserNextMatchId, slot: match.loserNextSlot } },
        data: { entryId: loser, isBye: false },
      });
    }
    await this.resolveStageByes(tx, stageId);
  }

  /** Aplica pases automáticos que se desbloquean conforme avanza la llave. */
  private async resolveStageByes(tx: Tx, stageId: string) {
    const rows = await tx.tournamentMatch.findMany({
      where: { stageId },
      include: { slots: { orderBy: { slot: 'asc' } } },
    });
    const nodes: BracketMatch[] = rows.map((m) => ({
      key: m.id,
      bracket: m.bracket as BracketMatch['bracket'],
      round: m.round,
      order: m.order,
      label: m.label,
      slots: [0, 1].map((i) => {
        const s = m.slots.find((x) => x.slot === i);
        return { entryId: s?.entryId ?? null, bye: !!s?.isBye };
      }) as BracketMatch['slots'],
      next: m.nextMatchId ? { key: m.nextMatchId, slot: m.nextSlot ?? 0 } : undefined,
      loserNext: m.loserNextMatchId ? { key: m.loserNextMatchId, slot: m.loserNextSlot ?? 0 } : undefined,
      finished: m.resultStatus === 'CONFIRMED' || m.status === 'CANCELLED',
      isBye: m.isBye,
      winnerEntryId: m.winnerEntryId,
      loserEntryId: m.loserEntryId,
    }));
    const snapshot = new Map(nodes.map((n) => [n.key, JSON.stringify(n)]));
    resolveByes(nodes);
    const now = new Date();
    for (const n of nodes) {
      if (snapshot.get(n.key) === JSON.stringify(n)) continue;
      const original = rows.find((r) => r.id === n.key)!;
      if (n.isBye && !original.isBye) {
        await tx.tournamentMatch.update({
          where: { id: n.key },
          data: {
            isBye: true,
            status: 'FINISHED',
            resultStatus: 'CONFIRMED',
            winnerEntryId: n.winnerEntryId,
            finishedAt: now,
          },
        });
      }
      for (const [i, s] of n.slots.entries()) {
        const os = original.slots.find((x) => x.slot === i);
        if (os && (os.entryId !== s.entryId || os.isBye !== s.bye)) {
          await tx.tournamentMatchSlot.update({
            where: { id: os.id },
            data: { entryId: s.entryId, isBye: s.bye },
          });
        }
      }
    }
  }

  /**
   * Si la etapa quedó completa: valida empates y genera la siguiente etapa
   * (o cierra el torneo). Se llama dentro de la misma transacción del resultado.
   */
  async tryAdvance(tx: Tx, tournamentId: string, stageId: string, userId: string): Promise<AdvanceInfo> {
    const t = await this.loadFull(tx, tournamentId);
    const computed = computeTournament(t);
    const cs = computed.stages.find((s) => s.stageId === stageId);
    const stage = t.stages.find((s) => s.id === stageId);
    if (!cs || !stage || !cs.complete) return { stageComplete: false };

    const pendingTies = cs.groups.flatMap((g) =>
      g.unresolvedTies.map((entryIds) => ({ groupId: g.groupId, entryIds })),
    );
    if (pendingTies.length) return { stageComplete: true, pendingTies };

    if (stage.status !== 'FINISHED') {
      await tx.tournamentStage.update({
        where: { id: stage.id },
        data: { status: 'FINISHED', completedAt: new Date() },
      });
    }

    const next = t.stages.find((s) => s.order === stage.order + 1);
    if (!next) {
      if (t.status !== 'FINISHED') {
        await tx.tournament.update({
          where: { id: t.id },
          data: { status: 'FINISHED', finishedAt: new Date() },
        });
        await writeLog(tx, { tournamentId: t.id, participantId: userId, action: 'tournament_finished' });
      }
      return { stageComplete: true, finished: true };
    }
    if (next.generatedAt) return { stageComplete: true };

    const qualifiers = orderQualifiers(
      cs.groups.map((g) => g.rows),
      cs.config.qualifiersPerGroup ?? 0,
    );
    const nextCfg = stageConfigOf(next);
    const assignment: Assignment =
      nextCfg.type === 'POINTS' || nextCfg.type === 'ROUND_ROBIN'
        ? {
            groups: distributeSnake(
              qualifiers,
              Math.max(1, Math.min(nextCfg.groupCount ?? 1, Math.floor(qualifiers.length / 2) || 1)),
            ),
          }
        : { seeds: qualifiers };
    await this.generateStage(tx, t, next, nextCfg, assignment);
    await writeLog(tx, {
      tournamentId: t.id,
      participantId: userId,
      action: 'stage_generated',
      entityType: 'stage',
      entityId: next.id,
      data: { stage: next.name, qualifiers: qualifiers.length },
    });
    return { stageComplete: true, nextStage: next.name };
  }

  async advanceStage(stageId: string, user: ActividadesUser) {
    let tournamentId = '';
    const out = await this.prisma.$transaction(async (tx) => {
      const stage = await tx.tournamentStage.findUnique({
        where: { id: stageId },
        include: { tournament: { include: { organizers: { select: { participantId: true } } } } },
      });
      if (!stage) throw new NotFoundException('Etapa no encontrada');
      tournamentId = stage.tournamentId;
      assertCanManage(user, stage.tournament);
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${stage.tournamentId} FOR UPDATE`;
      return this.tryAdvance(tx, stage.tournamentId, stageId, user.id);
    }, TX_OPTIONS);
    this.realtime.emit(tournamentId);
    return out;
  }

  async updateMatch(matchId: string, dto: UpdateMatchDto, user: ActividadesUser) {
    let tournamentId = '';
    const out = await this.prisma.$transaction(async (tx) => {
      const match = await this.loadMatchContext(tx, matchId);
      const t = match.stage.tournament;
      tournamentId = t.id;
      assertCanManage(user, t);
      const data: Prisma.TournamentMatchUpdateInput = {};
      if (dto.station !== undefined) data.station = dto.station;
      if (dto.scheduledAt !== undefined) data.scheduledAt = dto.scheduledAt ? new Date(dto.scheduledAt) : null;
      if (dto.notes !== undefined) data.notes = dto.notes;
      if (dto.status && dto.status !== match.status) {
        if (match.resultStatus === 'CONFIRMED') {
          throw new BadRequestException('La partida ya tiene resultado confirmado');
        }
        if (dto.status === 'FINISHED') {
          throw new BadRequestException('Para finalizar, confirma el resultado');
        }
        if (dto.status === 'CANCELLED' && match.stage.type !== 'POINTS' && match.stage.type !== 'ROUND_ROBIN') {
          throw new BadRequestException('Una partida de llave no se puede cancelar: registra al ganador.');
        }
        data.status = dto.status;
        if (dto.status === 'IN_PROGRESS') data.startedAt = match.startedAt ?? new Date();
        if (dto.status === 'PENDING') data.startedAt = null;
        if (dto.status === 'IN_PROGRESS' && (t.status === 'PREPARATION' || t.status === 'REGISTRATION_CLOSED')) {
          await tx.tournament.update({
            where: { id: t.id },
            data: { status: 'IN_PROGRESS', startedAt: new Date() },
          });
        }
      }
      await tx.tournamentMatch.update({ where: { id: matchId }, data });
      await writeLog(tx, {
        tournamentId: t.id,
        participantId: user.id,
        action: 'match_updated',
        entityType: 'match',
        entityId: matchId,
        data: { match: match.label, ...dto },
      });
      const advance =
        dto.status === 'CANCELLED' ? await this.tryAdvance(tx, t.id, match.stageId, user.id) : undefined;
      return { ok: true, advance };
    }, TX_OPTIONS);
    this.realtime.emit(tournamentId);
    return out;
  }

  async resolveTie(groupId: string, dto: TiebreakDto, user: ActividadesUser) {
    let tournamentId = '';
    const out = await this.prisma.$transaction(async (tx) => {
      const group = await tx.tournamentGroup.findUnique({
        where: { id: groupId },
        include: {
          members: true,
          stage: { include: { tournament: { include: { organizers: { select: { participantId: true } } } } } },
        },
      });
      if (!group) throw new NotFoundException('Grupo no encontrado');
      const t = group.stage.tournament;
      tournamentId = t.id;
      assertCanManage(user, t);
      if (!user.permissions.includes('tournaments.results')) {
        throw new ForbiddenException('No tienes permiso para resolver empates');
      }
      await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${t.id} FOR UPDATE`;
      const memberIds = new Set(group.members.map((m) => m.entryId));
      if (dto.entryIds.length < 2 || dto.entryIds.some((e) => !memberIds.has(e))) {
        throw new BadRequestException('Selecciona al menos 2 participantes del grupo');
      }

      if (dto.mode === 'MANUAL') {
        for (const [i, entryId] of dto.entryIds.entries()) {
          await tx.tournamentGroupEntry.update({
            where: { groupId_entryId: { groupId, entryId } },
            data: { tiebreakRank: i + 1 },
          });
        }
        await writeLog(tx, {
          tournamentId: t.id,
          participantId: user.id,
          action: 'tie_resolved_manual',
          entityType: 'group',
          entityId: groupId,
          data: { group: group.name, order: dto.entryIds },
        });
        const advance = await this.tryAdvance(tx, t.id, group.stageId, user.id);
        return { ok: true, advance };
      }

      const existing = await tx.tournamentMatch.count({
        where: { groupId, isTiebreaker: true },
      });
      const id = randomUUID();
      await tx.tournamentMatch.create({
        data: {
          id,
          stageId: group.stageId,
          groupId,
          bracket: `TB${group.order}`,
          round: existing + 1,
          order: 0,
          label: `Desempate ${existing + 1} · ${group.name}`,
          isTiebreaker: true,
          scheduledAt: new Date(),
          slots: { create: dto.entryIds.map((entryId, slot) => ({ slot, entryId })) },
        },
      });
      await tx.tournamentStage.update({
        where: { id: group.stageId },
        data: { status: 'IN_PROGRESS', completedAt: null },
      });
      await writeLog(tx, {
        tournamentId: t.id,
        participantId: user.id,
        action: 'tiebreak_match_created',
        entityType: 'match',
        entityId: id,
        data: { group: group.name, entryIds: dto.entryIds },
      });
      return { ok: true, matchId: id };
    }, TX_OPTIONS);
    this.realtime.emit(tournamentId);
    return out;
  }
}
