import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Participant, Prisma, Tournament, TournamentStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { calendarDateKey } from '../../common/mexico-time';
import type { ActividadesUser } from '../actividades/guards/permissions.guard';
import {
  TOURNAMENT_TEMPLATES,
  normalizeConfig,
  presetStages,
  shuffle,
  validateConfig,
  type TournamentFormat,
} from './engine';
import { fullTournamentInclude } from './tournament-compute';
import { buildTournamentView } from './tournament-view';
import {
  ACTIVE_PLAYER_STATUSES,
  assertCanManage,
  canManageTournament,
  capacityInfo,
  fullName,
  normalizeCode,
  shortFromDisplay,
  shortName,
  slugify,
  shortCodeOf,
  SHORT_CODE_RE,
  timeWindow,
  windowsOverlap,
  writeLog,
  type Tx,
} from './tournament.helpers';
import { TournamentRealtimeService } from './tournament-realtime.service';
import { TournamentEngineService } from './tournament-engine.service';
import type {
  AddPlayerDto,
  FormTeamsDto,
  PublicRegisterDto,
  UpdatePlayerDto,
  UpsertTournamentDto,
  ValidateConfigDto,
} from './dto/tournament.dto';

const TX_OPTIONS = { timeout: 30000, maxWait: 10000 };

const STATUS_TRANSITIONS: Record<TournamentStatus, TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN', 'CANCELLED'],
  REGISTRATION_OPEN: ['DRAFT', 'REGISTRATION_CLOSED', 'CANCELLED'],
  REGISTRATION_CLOSED: ['REGISTRATION_OPEN', 'PREPARATION', 'CANCELLED'],
  PREPARATION: ['REGISTRATION_CLOSED', 'IN_PROGRESS', 'CANCELLED'],
  IN_PROGRESS: ['CANCELLED'],
  FINISHED: [],
  CANCELLED: ['DRAFT'],
};

const PUBLIC_STATUSES: TournamentStatus[] = [
  'REGISTRATION_OPEN',
  'REGISTRATION_CLOSED',
  'PREPARATION',
  'IN_PROGRESS',
  'FINISHED',
];

const participantNameSelect = {
  id: true,
  code: true,
  firstName: true,
  middleName: true,
  lastName: true,
  motherLastName: true,
} as const;

type PlayerInput = {
  participant?: {
    id: string;
    firstName: string;
    middleName: string | null;
    lastName: string;
    motherLastName: string;
  } | null;
  displayName?: string;
  alias?: string | null;
  via: 'ADMIN' | 'PUBLIC';
};

@Injectable()
export class TournamentsService {
  constructor(
    private prisma: PrismaService,
    private engine: TournamentEngineService,
    private realtime: TournamentRealtimeService,
  ) {}

  // ── Catálogos y validación ─────────────────────────────

  templates() {
    return TOURNAMENT_TEMPLATES;
  }

  preset(format: TournamentFormat, participants: number, playersPerMatch: number) {
    return { stages: presetStages(format, participants, playersPerMatch) };
  }

  validate(dto: ValidateConfigDto) {
    const config = normalizeConfig(
      dto.config ?? {
        stages: presetStages(dto.format ?? 'SINGLE_ELIMINATION', dto.participants, dto.playersPerMatch),
      },
    );
    return validateConfig({
      participants: dto.participants,
      playersPerMatch: dto.playersPerMatch,
      stations: dto.stations ?? 1,
      minParticipants: dto.minParticipants,
      prizePlaces: dto.prizePlaces,
      config,
    });
  }

  async searchParticipants(q?: string) {
    const query = q?.trim();
    if (!query) return [];
    const words = query.split(/\s+/).filter(Boolean).slice(0, 4);
    const rows = await this.prisma.participant.findMany({
      where: {
        active: true,
        OR: [
          { code: query.padStart(3, '0') },
          {
            AND: words.map((w) => ({
              OR: [
                { firstName: { contains: w, mode: 'insensitive' as const } },
                { middleName: { contains: w, mode: 'insensitive' as const } },
                { lastName: { contains: w, mode: 'insensitive' as const } },
                { motherLastName: { contains: w, mode: 'insensitive' as const } },
              ],
            })),
          },
        ],
      },
      select: participantNameSelect,
      take: 20,
      orderBy: { code: 'asc' },
    });
    return rows.map((p) => ({ id: p.id, code: p.code, name: fullName(p) }));
  }

  // ── Torneos ───────────────────────────────────────────

  private async findForAccess(db: Tx | PrismaService, id: string) {
    const t = await db.tournament.findUnique({
      where: { id },
      include: { organizers: { select: { participantId: true } } },
    });
    if (!t) throw new NotFoundException('Torneo no encontrado');
    return t;
  }

  async list(user: ActividadesUser) {
    const rows = await this.prisma.tournament.findMany({
      orderBy: [{ startDate: 'desc' }, { startTime: 'asc' }],
      include: {
        organizers: { select: { participantId: true } },
        responsible: { select: participantNameSelect },
        event: { select: { id: true, name: true, date: true } },
        players: { select: { status: true, entryId: true } },
        stages: { select: { matches: { select: { isBye: true, status: true, resultStatus: true } } } },
      },
    });
    return rows.map((t) => {
      const matches = t.stages.flatMap((s) => s.matches).filter((m) => !m.isBye);
      const done = matches.filter((m) => m.status === 'CANCELLED' || m.resultStatus === 'CONFIRMED').length;
      return {
        id: t.id,
        slug: t.slug,
        name: t.name,
        game: t.game,
        status: t.status,
        format: t.format,
        modality: t.modality,
        startDate: calendarDateKey(t.startDate),
        startTime: t.startTime,
        endTime: t.endTime,
        location: t.location,
        coverImageUrl: t.coverImageUrl,
        isPublic: t.isPublic,
        responsible: t.responsible ? { id: t.responsible.id, name: fullName(t.responsible) } : null,
        event: t.event ? { id: t.event.id, name: t.event.name, date: calendarDateKey(t.event.date) } : null,
        capacity: capacityInfo(t, t.players),
        progress: {
          total: matches.length,
          done,
          percent: matches.length ? Math.round((done / matches.length) * 100) : 0,
        },
        canManage: canManageTournament(user, t),
      };
    });
  }

  async get(id: string, user: ActividadesUser) {
    const t = await this.engine.loadFull(this.prisma, id);
    const players = await this.prisma.tournamentPlayer.findMany({
      where: { tournamentId: id },
      orderBy: [{ status: 'asc' }, { waitlistPosition: 'asc' }, { createdAt: 'asc' }],
      include: { participant: { select: participantNameSelect } },
    });
    const organizers = await this.prisma.tournamentOrganizer.findMany({
      where: { tournamentId: id },
      include: { participant: { select: participantNameSelect } },
    });
    const view = buildTournamentView(t, { admin: true });
    const config = normalizeConfig(t.config);
    const eligibleCount = this.engine.eligibleEntries(
      t,
      t.entries.some((e) => e.players.some((p) => p.status === 'CHECKED_IN')),
    ).length;
    return {
      ...view,
      config,
      isPublic: t.isPublic,
      eventId: t.eventId,
      teamFormation: t.teamFormation,
      responsible: t.responsible ? { id: t.responsible.id, code: t.responsible.code, name: fullName(t.responsible) } : null,
      organizers: organizers.map((o) => ({
        id: o.participant.id,
        code: o.participant.code,
        name: fullName(o.participant),
      })),
      players: players.map((p) => ({
        id: p.id,
        participantId: p.participantId,
        code: p.participant?.code ?? null,
        fullName: p.participant ? fullName(p.participant) : p.displayName,
        displayName: p.displayName,
        alias: p.alias,
        isGuest: !p.participantId,
        status: p.status,
        waitlistPosition: p.waitlistPosition,
        checkedInAt: p.checkedInAt,
        registeredVia: p.registeredVia,
        entryId: p.entryId,
        createdAt: p.createdAt,
      })),
      capacity: capacityInfo(t, players),
      validation: validateConfig({
        participants: eligibleCount,
        playersPerMatch: t.playersPerMatch,
        stations: t.stations,
        minParticipants: t.minParticipants,
        prizePlaces: t.prizePlaces,
        config,
      }),
      canManage: canManageTournament(user, t),
    };
  }

  private buildData(dto: UpsertTournamentDto): Prisma.TournamentUncheckedUpdateInput {
    const data: Prisma.TournamentUncheckedUpdateInput = {};
    const copy = [
      'name',
      'game',
      'templateKey',
      'description',
      'coverImageUrl',
      'startTime',
      'endTime',
      'location',
      'rules',
      'prizePlaces',
      'modality',
      'teamSize',
      'minParticipants',
      'maxParticipants',
      'playersPerMatch',
      'stations',
      'registrationMode',
      'teamFormation',
      'format',
      'isPublic',
      'eventId',
      'responsibleId',
    ] as const;
    for (const key of copy) {
      if (dto[key] !== undefined) (data as Record<string, unknown>)[key] = dto[key];
    }
    if (dto.startDate !== undefined) data.startDate = new Date(dto.startDate.slice(0, 10));
    if (dto.endDate !== undefined) data.endDate = dto.endDate ? new Date(dto.endDate.slice(0, 10)) : null;
    if (dto.prizes !== undefined) data.prizes = dto.prizes as unknown as Prisma.InputJsonValue;
    if (dto.config !== undefined) {
      data.config = normalizeConfig(dto.config) as unknown as Prisma.InputJsonValue;
    }
    if (data.modality === 'INDIVIDUAL') data.teamSize = 1;
    return data;
  }

  private checkCoherence(t: {
    minParticipants: number;
    maxParticipants: number | null;
    modality: string;
    teamSize: number;
    startDate: Date;
    endDate: Date | null;
  }) {
    if (t.maxParticipants !== null && t.maxParticipants < t.minParticipants) {
      throw new BadRequestException('El cupo máximo no puede ser menor al mínimo');
    }
    if (t.modality === 'PAIRS' && t.teamSize !== 2) {
      throw new BadRequestException('En parejas cada equipo es de 2 integrantes');
    }
    if (t.modality === 'TEAMS' && t.teamSize < 2) {
      throw new BadRequestException('Indica cuántos integrantes tiene cada equipo');
    }
    if (t.endDate && t.endDate < t.startDate) {
      throw new BadRequestException('La fecha de fin no puede ser antes del inicio');
    }
  }

  async create(dto: UpsertTournamentDto, user: ActividadesUser) {
    if (!dto.name || !dto.game || !dto.startDate || !dto.startTime) {
      throw new BadRequestException('Nombre, juego, fecha y hora son obligatorios');
    }
    const data = this.buildData(dto);
    if (data.modality === 'PAIRS') data.teamSize = 2;
    const created = await this.prisma.$transaction(async (tx) => {
      const t = await tx.tournament.create({
        data: {
          ...(data as Prisma.TournamentUncheckedCreateInput),
          name: dto.name!,
          game: dto.game!,
          startDate: new Date(dto.startDate!.slice(0, 10)),
          startTime: dto.startTime!,
          slug: await this.uniqueSlug(dto.name!),
          status: dto.status ?? 'DRAFT',
          createdById: user.id,
          responsibleId: dto.responsibleId ?? user.id,
          config: (data.config ?? normalizeConfig({})) as Prisma.InputJsonValue,
          organizers: dto.organizerIds?.length
            ? { create: [...new Set(dto.organizerIds)].map((participantId) => ({ participantId })) }
            : undefined,
        },
      });
      this.checkCoherence(t);
      await writeLog(tx, {
        tournamentId: t.id,
        participantId: user.id,
        action: 'created',
        data: { name: t.name, templateKey: t.templateKey },
      });
      return t;
    });
    return { id: created.id, slug: created.slug };
  }

  async update(id: string, dto: UpsertTournamentDto, user: ActividadesUser) {
    await this.prisma.$transaction(async (tx) => {
      const t = await this.findForAccess(tx, id);
      assertCanManage(user, t);
      if (t.status === 'FINISHED' || t.status === 'CANCELLED') {
        throw new BadRequestException('El torneo está cerrado; no se puede editar');
      }
      const data = this.buildData(dto);
      if (data.modality === 'PAIRS') data.teamSize = 2;

      const structural = ['format', 'modality', 'teamSize', 'playersPerMatch', 'registrationMode'] as const;
      const changed = structural.filter(
        (k) => data[k] !== undefined && data[k] !== (t as Record<string, unknown>)[k],
      );
      if (t.structureConfirmedAt) {
        if (changed.length) {
          throw new BadRequestException(
            'La estructura ya está confirmada: reiníciala antes de cambiar modalidad o formato.',
          );
        }
        if (dto.config) {
          // Solo se permiten ajustes del juego y duración; etapas y puntuación quedan fijas.
          const current = normalizeConfig(t.config);
          const incoming = normalizeConfig(dto.config);
          data.config = {
            ...current,
            gameSettings: incoming.gameSettings,
            matchDurationMin: incoming.matchDurationMin,
          } as unknown as Prisma.InputJsonValue;
        }
      } else if (changed.some((k) => k === 'modality' || k === 'registrationMode' || k === 'teamSize')) {
        const players = await tx.tournamentPlayer.count({
          where: { tournamentId: id, status: { not: 'WITHDRAWN' } },
        });
        if (players > 0) {
          throw new BadRequestException('Ya hay inscritos: no se puede cambiar la modalidad de participación.');
        }
      }

      const updated = await tx.tournament.update({ where: { id }, data });
      this.checkCoherence(updated);
      if (dto.organizerIds) {
        await tx.tournamentOrganizer.deleteMany({ where: { tournamentId: id } });
        if (dto.organizerIds.length) {
          await tx.tournamentOrganizer.createMany({
            data: [...new Set(dto.organizerIds)].map((participantId) => ({ tournamentId: id, participantId })),
          });
        }
      }
      await writeLog(tx, {
        tournamentId: id,
        participantId: user.id,
        action: 'updated',
        data: { fields: Object.keys(dto) },
      });
    });
    this.realtime.emit(id);
    return this.get(id, user);
  }

  async duplicate(id: string, user: ActividadesUser) {
    const t = await this.prisma.tournament.findUnique({
      where: { id },
      include: { organizers: { select: { participantId: true } } },
    });
    if (!t) throw new NotFoundException('Torneo no encontrado');
    const copy = await this.prisma.$transaction(async (tx) => {
      const c = await tx.tournament.create({
        data: {
          slug: await this.uniqueSlug(t.name),
          name: `${t.name} (copia)`,
          game: t.game,
          templateKey: t.templateKey,
          description: t.description,
          coverImageUrl: t.coverImageUrl,
          startDate: t.startDate,
          endDate: t.endDate,
          startTime: t.startTime,
          endTime: t.endTime,
          location: t.location,
          rules: t.rules,
          prizes: t.prizes as Prisma.InputJsonValue,
          prizePlaces: t.prizePlaces,
          modality: t.modality,
          teamSize: t.teamSize,
          minParticipants: t.minParticipants,
          maxParticipants: t.maxParticipants,
          playersPerMatch: t.playersPerMatch,
          stations: t.stations,
          registrationMode: t.registrationMode,
          teamFormation: t.teamFormation,
          format: t.format,
          config: t.config as Prisma.InputJsonValue,
          isPublic: t.isPublic,
          eventId: t.eventId,
          responsibleId: t.responsibleId ?? user.id,
          createdById: user.id,
          organizers: { create: t.organizers.map((o) => ({ participantId: o.participantId })) },
        },
      });
      await writeLog(tx, {
        tournamentId: c.id,
        participantId: user.id,
        action: 'duplicated',
        data: { from: t.id, name: t.name },
      });
      return c;
    });
    return { id: copy.id, slug: copy.slug };
  }

  async setStatus(id: string, status: TournamentStatus, user: ActividadesUser) {
    await this.prisma.$transaction(async (tx) => {
      const t = await this.findForAccess(tx, id);
      assertCanManage(user, t);
      if (status === t.status) return;
      if (status === 'CANCELLED' && !user.permissions.includes('tournaments.cancel')) {
        throw new ForbiddenException('No tienes permiso para cancelar torneos');
      }
      if (!STATUS_TRANSITIONS[t.status].includes(status)) {
        throw new BadRequestException('Ese cambio de estado no está permitido');
      }
      if (status === 'IN_PROGRESS' && !t.structureConfirmedAt) {
        throw new BadRequestException('Confirma la estructura antes de iniciar');
      }
      if (status === 'REGISTRATION_CLOSED' && t.status === 'PREPARATION' && t.structureConfirmedAt) {
        throw new BadRequestException('Reinicia la estructura para regresar a inscripciones cerradas');
      }
      const now = new Date();
      await tx.tournament.update({
        where: { id },
        data: {
          status,
          startedAt: status === 'IN_PROGRESS' ? now : undefined,
          cancelledAt: status === 'CANCELLED' ? now : status === 'DRAFT' ? null : undefined,
        },
      });
      await writeLog(tx, {
        tournamentId: id,
        participantId: user.id,
        action: 'status_changed',
        data: { from: t.status, to: status },
      });
    });
    this.realtime.emit(id);
    return { ok: true };
  }

  async remove(id: string, user: ActividadesUser) {
    const t = await this.findForAccess(this.prisma, id);
    assertCanManage(user, t);
    if (!['DRAFT', 'CANCELLED'].includes(t.status) || t.structureConfirmedAt) {
      throw new BadRequestException('Solo se pueden eliminar borradores o torneos cancelados sin estructura');
    }
    await this.prisma.tournament.delete({ where: { id } });
    return { ok: true };
  }

  async history(id: string) {
    const rows = await this.prisma.tournamentLog.findMany({
      where: { tournamentId: id },
      orderBy: { createdAt: 'desc' },
      take: 300,
      include: { participant: { select: participantNameSelect } },
    });
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      entityType: r.entityType,
      entityId: r.entityId,
      data: r.data,
      createdAt: r.createdAt,
      participant: r.participant
        ? { id: r.participant.id, code: r.participant.code, name: fullName(r.participant) }
        : null,
    }));
  }

  // ── Participantes ─────────────────────────────────────

  private async lockTournament(tx: Tx, id: string) {
    await tx.$queryRaw`SELECT id FROM tournaments WHERE id = ${id} FOR UPDATE`;
  }

  private async resolveParticipant(tx: Tx, dto: { participantId?: string; code?: string }) {
    if (dto.participantId) {
      const p = await tx.participant.findUnique({ where: { id: dto.participantId } });
      if (!p || !p.active) throw new NotFoundException('Participante no encontrado');
      return p;
    }
    if (dto.code) {
      const p = await tx.participant.findUnique({ where: { code: normalizeCode(dto.code) } });
      if (!p || !p.active) {
        throw new NotFoundException(
          'No encontramos ese código de asistencia. Si aún no tienes, regístrate primero.',
        );
      }
      return p;
    }
    return null;
  }

  /** Revisa reglas de la jornada: un torneo por persona y choques de horario. */
  private async eventChecks(
    tx: Tx,
    t: { id: string; eventId: string | null; startDate: Date; startTime: string; endTime: string | null },
    participantId: string,
  ) {
    if (!t.eventId) return [] as string[];
    const event = await tx.tournamentEvent.findUnique({ where: { id: t.eventId } });
    if (!event) return [];
    const others = await tx.tournamentPlayer.findMany({
      where: {
        participantId,
        status: { in: [...ACTIVE_PLAYER_STATUSES, 'WAITLIST'] },
        tournament: { eventId: t.eventId, id: { not: t.id }, status: { not: 'CANCELLED' } },
      },
      include: { tournament: { select: { name: true, startDate: true, startTime: true, endTime: true } } },
    });
    if (!others.length) return [];
    if (!event.allowMultipleTournaments) {
      throw new BadRequestException(
        `En "${event.name}" solo puedes inscribirte a un torneo (ya estás en ${others[0].tournament.name}).`,
      );
    }
    const mine = timeWindow(t);
    return others
      .filter((o) => windowsOverlap(mine, timeWindow(o.tournament)))
      .map((o) => `Se cruza en horario con ${o.tournament.name}.`);
  }

  private async nextWaitlistPosition(tx: Tx, tournamentId: string) {
    const last = await tx.tournamentPlayer.aggregate({
      where: { tournamentId, status: 'WAITLIST' },
      _max: { waitlistPosition: true },
    });
    return (last._max.waitlistPosition ?? 0) + 1;
  }

  /** Inscripción individual (admin o público). Crea la inscripción en modalidad individual. */
  private async registerPlayer(
    tx: Tx,
    t: {
      id: string;
      eventId: string | null;
      modality: string;
      teamSize: number;
      maxParticipants: number | null;
      registrationMode: string;
      startDate: Date;
      startTime: string;
      endTime: string | null;
    },
    input: PlayerInput,
  ) {
    const participant = input.participant ?? null;
    const displayName = participant ? fullName(participant) : (input.displayName ?? '').trim();
    if (!displayName) throw new BadRequestException('Indica el nombre del participante');
    const alias = input.alias?.trim() || null;
    const publicName = alias || (participant ? shortName(participant) : shortFromDisplay(displayName));

    let existing = null;
    if (participant) {
      existing = await tx.tournamentPlayer.findUnique({
        where: { tournamentId_participantId: { tournamentId: t.id, participantId: participant.id } },
      });
      if (existing && existing.status !== 'WITHDRAWN') {
        throw new ConflictException(
          existing.status === 'WAITLIST'
            ? `Ya estás en la lista de espera (lugar ${existing.waitlistPosition ?? '-'}).`
            : 'Ya estás inscrito en este torneo.',
        );
      }
    }
    const warnings = participant ? await this.eventChecks(tx, t, participant.id) : [];

    const players = await tx.tournamentPlayer.findMany({
      where: { tournamentId: t.id },
      select: { status: true, entryId: true },
    });
    const cap = capacityInfo(t, players);
    const status = cap.full ? 'WAITLIST' : 'REGISTERED';
    const waitlistPosition = status === 'WAITLIST' ? await this.nextWaitlistPosition(tx, t.id) : null;

    let entryId: string | null = null;
    if (t.modality === 'INDIVIDUAL') {
      if (existing?.entryId) {
        await tx.tournamentEntry.update({
          where: { id: existing.entryId },
          data: { active: true, name: publicName },
        });
        entryId = existing.entryId;
      } else {
        entryId = (await tx.tournamentEntry.create({ data: { tournamentId: t.id, name: publicName } })).id;
      }
    }

    const data = {
      displayName,
      alias,
      status,
      waitlistPosition,
      registeredVia: input.via,
      entryId,
      checkedInAt: null,
    } as const;
    const player = existing
      ? await tx.tournamentPlayer.update({ where: { id: existing.id }, data })
      : await tx.tournamentPlayer.create({
          data: { ...data, tournamentId: t.id, participantId: participant?.id ?? null },
        });
    return { player, publicName, warnings };
  }

  async addPlayer(id: string, dto: AddPlayerDto, user: ActividadesUser) {
    const out = await this.prisma.$transaction(async (tx) => {
      await this.lockTournament(tx, id);
      const t = await this.findForAccess(tx, id);
      assertCanManage(user, t);
      if (['IN_PROGRESS', 'FINISHED', 'CANCELLED'].includes(t.status) || t.structureConfirmedAt) {
        throw new BadRequestException('La estructura ya está confirmada; no se pueden agregar participantes.');
      }
      const participant = await this.resolveParticipant(tx, dto);
      if (!participant && !dto.displayName) {
        throw new BadRequestException('Busca a la persona por código o captura el nombre del invitado');
      }
      const res = await this.registerPlayer(tx, t, {
        participant,
        displayName: dto.displayName,
        alias: dto.alias,
        via: 'ADMIN',
      });
      await writeLog(tx, {
        tournamentId: id,
        participantId: user.id,
        action: 'player_added',
        entityType: 'player',
        entityId: res.player.id,
        data: { name: res.player.displayName, status: res.player.status, guest: !participant },
      });
      return { id: res.player.id, status: res.player.status, waitlistPosition: res.player.waitlistPosition, warnings: res.warnings };
    }, TX_OPTIONS);
    this.realtime.emit(id);
    return out;
  }

  private async loadPlayer(tx: Tx, playerId: string, user: ActividadesUser) {
    const player = await tx.tournamentPlayer.findUnique({
      where: { id: playerId },
      include: {
        participant: { select: { firstName: true, lastName: true } },
        tournament: { include: { organizers: { select: { participantId: true } } } },
      },
    });
    if (!player) throw new NotFoundException('Participante no encontrado');
    assertCanManage(user, player.tournament);
    await this.lockTournament(tx, player.tournamentId);
    return player;
  }

  async updatePlayer(playerId: string, dto: UpdatePlayerDto, user: ActividadesUser) {
    let tournamentId = '';
    await this.prisma.$transaction(async (tx) => {
      const p = await this.loadPlayer(tx, playerId, user);
      tournamentId = p.tournamentId;
      const alias = dto.alias === undefined ? p.alias : dto.alias?.trim() || null;
      const displayName = dto.displayName?.trim() || p.displayName;
      await tx.tournamentPlayer.update({ where: { id: playerId }, data: { alias, displayName } });
      if (p.tournament.modality === 'INDIVIDUAL' && p.entryId) {
        const name = alias || (p.participant ? shortName(p.participant) : shortFromDisplay(displayName));
        await tx.tournamentEntry.update({ where: { id: p.entryId }, data: { name } });
      }
      await writeLog(tx, {
        tournamentId,
        participantId: user.id,
        action: 'player_updated',
        entityType: 'player',
        entityId: playerId,
        data: { before: { alias: p.alias, displayName: p.displayName }, after: { alias, displayName } },
      });
    });
    this.realtime.emit(tournamentId);
    return { ok: true };
  }

  async checkIn(playerId: string, undo: boolean, user: ActividadesUser) {
    let tournamentId = '';
    await this.prisma.$transaction(async (tx) => {
      const p = await this.loadPlayer(tx, playerId, user);
      tournamentId = p.tournamentId;
      if (p.status === 'WAITLIST') throw new BadRequestException('Primero súbelo de la lista de espera');
      if (p.status === 'WITHDRAWN') throw new BadRequestException('El participante se retiró');
      await tx.tournamentPlayer.update({
        where: { id: playerId },
        data: undo
          ? { status: 'REGISTERED', checkedInAt: null }
          : { status: 'CHECKED_IN', checkedInAt: new Date() },
      });
      await writeLog(tx, {
        tournamentId,
        participantId: user.id,
        action: undo ? 'check_in_undone' : 'checked_in',
        entityType: 'player',
        entityId: playerId,
        data: { name: p.displayName },
      });
    });
    this.realtime.emit(tournamentId);
    return { ok: true };
  }

  /** Sube al primero de la lista de espera si hay cupo (solo antes de confirmar estructura). */
  private async promoteFromWaitlist(tx: Tx, tournamentId: string, userId: string | null) {
    const t = await tx.tournament.findUniqueOrThrow({ where: { id: tournamentId } });
    if (t.structureConfirmedAt) return null;
    const players = await tx.tournamentPlayer.findMany({
      where: { tournamentId },
      select: { status: true, entryId: true },
    });
    if (capacityInfo(t, players).full) return null;
    const next = await tx.tournamentPlayer.findFirst({
      where: { tournamentId, status: 'WAITLIST' },
      orderBy: [{ waitlistPosition: 'asc' }, { createdAt: 'asc' }],
    });
    if (!next) return null;
    // Con inscripción por equipos sube todo el equipo
    const ids =
      t.registrationMode === 'TEAM' && next.entryId
        ? (
            await tx.tournamentPlayer.findMany({
              where: { entryId: next.entryId, status: 'WAITLIST' },
              select: { id: true },
            })
          ).map((x) => x.id)
        : [next.id];
    await tx.tournamentPlayer.updateMany({
      where: { id: { in: ids } },
      data: { status: 'REGISTERED', waitlistPosition: null },
    });
    if (next.entryId) {
      await tx.tournamentEntry.update({ where: { id: next.entryId }, data: { active: true } });
    }
    await writeLog(tx, {
      tournamentId,
      participantId: userId,
      action: 'promoted_from_waitlist',
      entityType: 'player',
      entityId: next.id,
      data: { name: next.displayName, automatic: true },
    });
    return next.id;
  }

  async withdraw(playerId: string, user: ActividadesUser) {
    let tournamentId = '';
    let promoted: string | null = null;
    await this.prisma.$transaction(async (tx) => {
      const p = await this.loadPlayer(tx, playerId, user);
      tournamentId = p.tournamentId;
      if (p.status === 'WITHDRAWN') return;
      await tx.tournamentPlayer.update({
        where: { id: playerId },
        data: { status: 'WITHDRAWN', waitlistPosition: null, checkedInAt: null },
      });
      if (p.entryId && p.tournament.modality === 'INDIVIDUAL') {
        await tx.tournamentEntry.update({ where: { id: p.entryId }, data: { active: false } });
      }
      await writeLog(tx, {
        tournamentId,
        participantId: user.id,
        action: 'player_withdrawn',
        entityType: 'player',
        entityId: playerId,
        data: { name: p.displayName },
      });
      if (p.status !== 'WAITLIST') promoted = await this.promoteFromWaitlist(tx, tournamentId, user.id);
    });
    this.realtime.emit(tournamentId);
    return { ok: true, promotedPlayerId: promoted };
  }

  async promote(playerId: string, user: ActividadesUser) {
    let tournamentId = '';
    await this.prisma.$transaction(async (tx) => {
      const p = await this.loadPlayer(tx, playerId, user);
      tournamentId = p.tournamentId;
      if (p.status !== 'WAITLIST') throw new BadRequestException('No está en lista de espera');
      if (p.tournament.structureConfirmedAt) {
        throw new BadRequestException('La estructura ya está confirmada; usa "Reemplazar".');
      }
      await tx.tournamentPlayer.update({
        where: { id: playerId },
        data: { status: 'REGISTERED', waitlistPosition: null },
      });
      if (p.entryId) await tx.tournamentEntry.update({ where: { id: p.entryId }, data: { active: true } });
      await writeLog(tx, {
        tournamentId,
        participantId: user.id,
        action: 'promoted_from_waitlist',
        entityType: 'player',
        entityId: playerId,
        data: { name: p.displayName, automatic: false },
      });
    });
    this.realtime.emit(tournamentId);
    return { ok: true };
  }

  /**
   * Reemplaza a una persona antes de iniciar: el sustituto toma su lugar
   * (misma inscripción, mismo grupo / posición en la llave).
   */
  async replace(playerId: string, dto: AddPlayerDto, user: ActividadesUser) {
    let tournamentId = '';
    const out = await this.prisma.$transaction(async (tx) => {
      const p = await this.loadPlayer(tx, playerId, user);
      tournamentId = p.tournamentId;
      const t = p.tournament;
      if (['IN_PROGRESS', 'FINISHED', 'CANCELLED'].includes(t.status)) {
        throw new BadRequestException('El torneo ya inició; no se puede reemplazar');
      }
      if (p.status === 'WITHDRAWN' && !p.entryId) {
        throw new BadRequestException('Ese participante ya no tiene lugar');
      }
      const participant = await this.resolveParticipant(tx, dto);
      if (!participant && !dto.displayName) throw new BadRequestException('Indica quién lo reemplaza');

      // Si el sustituto estaba en lista de espera, se le quita de ahí.
      let substitute = participant
        ? await tx.tournamentPlayer.findUnique({
            where: { tournamentId_participantId: { tournamentId: t.id, participantId: participant.id } },
          })
        : null;
      if (substitute && substitute.status !== 'WAITLIST' && substitute.status !== 'WITHDRAWN') {
        throw new ConflictException('El sustituto ya está inscrito');
      }
      if (participant) await this.eventChecks(tx, t, participant.id);
      const displayName = participant ? fullName(participant) : dto.displayName!.trim();
      const alias = dto.alias?.trim() || null;
      const status = p.status === 'WAITLIST' ? 'WAITLIST' : 'REGISTERED';
      if (substitute && substitute.entryId && substitute.entryId !== p.entryId && t.modality === 'INDIVIDUAL') {
        await tx.tournamentEntry.update({ where: { id: substitute.entryId }, data: { active: false } });
      }
      const data = {
        displayName,
        alias,
        status,
        waitlistPosition: p.status === 'WAITLIST' ? p.waitlistPosition : null,
        entryId: p.entryId,
        registeredVia: 'ADMIN',
        checkedInAt: null,
      } as const;
      substitute = substitute
        ? await tx.tournamentPlayer.update({ where: { id: substitute.id }, data })
        : await tx.tournamentPlayer.create({
            data: { ...data, tournamentId: t.id, participantId: participant?.id ?? null },
          });
      await tx.tournamentPlayer.update({
        where: { id: playerId },
        data: { status: 'WITHDRAWN', entryId: null, waitlistPosition: null, checkedInAt: null },
      });
      if (p.entryId && t.modality === 'INDIVIDUAL') {
        await tx.tournamentEntry.update({
          where: { id: p.entryId },
          data: {
            active: true,
            name: alias || (participant ? shortName(participant) : shortFromDisplay(displayName)),
          },
        });
      }
      await writeLog(tx, {
        tournamentId,
        participantId: user.id,
        action: 'player_replaced',
        entityType: 'player',
        entityId: substitute.id,
        data: { out: p.displayName, in: displayName },
      });
      return { id: substitute.id };
    });
    this.realtime.emit(tournamentId);
    return out;
  }

  async renameEntry(entryId: string, name: string, user: ActividadesUser) {
    const entry = await this.prisma.tournamentEntry.findUnique({
      where: { id: entryId },
      include: { tournament: { include: { organizers: { select: { participantId: true } } } } },
    });
    if (!entry) throw new NotFoundException('Inscripción no encontrada');
    assertCanManage(user, entry.tournament);
    await this.prisma.$transaction(async (tx) => {
      await tx.tournamentEntry.update({ where: { id: entryId }, data: { name: name.trim() } });
      await writeLog(tx, {
        tournamentId: entry.tournamentId,
        participantId: user.id,
        action: 'entry_renamed',
        entityType: 'entry',
        entityId: entryId,
        data: { before: entry.name, after: name.trim() },
      });
    });
    this.realtime.emit(entry.tournamentId);
    return { ok: true };
  }

  /** Arma parejas / equipos con los inscritos (aleatorio o manual). */
  async formTeams(id: string, dto: FormTeamsDto, user: ActividadesUser) {
    await this.prisma.$transaction(async (tx) => {
      await this.lockTournament(tx, id);
      const t = await this.findForAccess(tx, id);
      assertCanManage(user, t);
      if (t.modality === 'INDIVIDUAL') throw new BadRequestException('El torneo es individual');
      if (t.structureConfirmedAt) throw new BadRequestException('La estructura ya está confirmada');
      const players = await tx.tournamentPlayer.findMany({
        where: { tournamentId: id, status: { in: ACTIVE_PLAYER_STATUSES } },
        orderBy: { createdAt: 'asc' },
      });
      const valid = new Set(players.map((p) => p.id));
      const label = t.modality === 'PAIRS' ? 'Pareja' : 'Equipo';

      let teams: { name: string; playerIds: string[] }[];
      if (dto.mode === 'RANDOM') {
        const ids = shuffle(players.map((p) => p.id));
        teams = [];
        for (let i = 0; i < ids.length; i += t.teamSize) {
          teams.push({ name: `${label} ${teams.length + 1}`, playerIds: ids.slice(i, i + t.teamSize) });
        }
      } else {
        teams = dto.teams ?? [];
        const all = teams.flatMap((x) => x.playerIds);
        if (new Set(all).size !== all.length) throw new BadRequestException('Hay jugadores en dos equipos');
        if (all.some((p) => !valid.has(p))) throw new BadRequestException('Hay jugadores no vigentes');
        if (teams.some((x) => x.playerIds.length === 0)) throw new BadRequestException('Hay equipos vacíos');
      }

      await tx.tournamentPlayer.updateMany({ where: { tournamentId: id }, data: { entryId: null } });
      await tx.tournamentEntry.deleteMany({ where: { tournamentId: id } });
      for (const team of teams) {
        const entry = await tx.tournamentEntry.create({ data: { tournamentId: id, name: team.name.trim() } });
        await tx.tournamentPlayer.updateMany({
          where: { id: { in: team.playerIds } },
          data: { entryId: entry.id },
        });
      }
      await tx.tournament.update({ where: { id }, data: { teamFormation: dto.mode } });
      await writeLog(tx, {
        tournamentId: id,
        participantId: user.id,
        action: 'teams_formed',
        data: {
          mode: dto.mode,
          teams: teams.length,
          incomplete: teams.filter((x) => x.playerIds.length !== t.teamSize).length,
        },
      });
    }, TX_OPTIONS);
    this.realtime.emit(id);
    return { ok: true };
  }

  async report(id: string, user: ActividadesUser) {
    const detail = await this.get(id, user);
    const logs = await this.history(id);
    return { ...detail, history: logs.filter((l) => l.action.startsWith('result_')) };
  }

  // ── Público ───────────────────────────────────────────

  async listPublic() {
    const rows = await this.prisma.tournament.findMany({
      where: { isPublic: true, status: { in: PUBLIC_STATUSES } },
      orderBy: [{ startDate: 'asc' }, { startTime: 'asc' }],
      include: {
        event: true,
        players: { select: { status: true, entryId: true } },
      },
    });
    return rows.map((t) => ({
      id: t.id,
      slug: t.slug,
      name: t.name,
      game: t.game,
      description: t.description,
      coverImageUrl: t.coverImageUrl,
      startDate: calendarDateKey(t.startDate),
      startTime: t.startTime,
      endTime: t.endTime,
      location: t.location,
      status: t.status,
      modality: t.modality,
      teamSize: t.teamSize,
      registrationMode: t.registrationMode,
      prizes: t.prizes,
      rules: t.rules,
      capacity: capacityInfo(t, t.players),
      event: t.event
        ? {
            id: t.event.id,
            name: t.event.name,
            date: calendarDateKey(t.event.date),
            startTime: t.event.startTime,
            endTime: t.event.endTime,
            location: t.event.location,
            allowMultipleTournaments: t.event.allowMultipleTournaments,
          }
        : null,
    }));
  }

  async findPublicBySlug(slug: string) {
    let t = await this.prisma.tournament.findUnique({ where: { slug } });
    // Enlaces cortos: /v/2056 usa el código final del slug.
    if (!t && SHORT_CODE_RE.test(slug)) {
      const matches = await this.prisma.tournament.findMany({
        where: { slug: { endsWith: `-${slug.toLowerCase()}` } },
        take: 2,
      });
      if (matches.length === 1) t = matches[0];
    }
    if (!t || !t.isPublic || t.status === 'DRAFT') throw new NotFoundException('Torneo no encontrado');
    return t;
  }

  /** Slug nuevo cuyo código corto no lo use otro torneo, para que el enlace corto sea único. */
  private async uniqueSlug(name: string) {
    for (let i = 0; i < 20; i++) {
      const slug = slugify(name);
      const code = shortCodeOf(slug)!;
      const taken = await this.prisma.tournament.count({ where: { slug: { endsWith: `-${code}` } } });
      if (taken === 0) return slug;
    }
    return slugify(name);
  }

  async getPublic(slug: string) {
    const base = await this.findPublicBySlug(slug);
    const t = await this.engine.loadFull(this.prisma, base.id);
    const players = await this.prisma.tournamentPlayer.findMany({
      where: { tournamentId: t.id },
      select: { status: true, entryId: true },
    });
    return { ...buildTournamentView(t, { admin: false }), capacity: capacityInfo(t, players) };
  }

  async registerPublic(slug: string, dto: PublicRegisterDto) {
    const base = await this.findPublicBySlug(slug);
    const out = await this.prisma.$transaction(async (tx) => {
      await this.lockTournament(tx, base.id);
      const t = await tx.tournament.findUniqueOrThrow({ where: { id: base.id } });
      if (t.status !== 'REGISTRATION_OPEN') {
        throw new BadRequestException('Las inscripciones de este torneo no están abiertas');
      }
      if (t.rules?.trim() && !dto.acceptedRules) {
        throw new BadRequestException('Para inscribirte debes leer y aceptar las bases del torneo');
      }
      const captain = await this.resolveParticipant(tx, { code: dto.code });

      if (t.registrationMode === 'TEAM' && t.modality !== 'INDIVIDUAL') {
        return this.registerTeamPublic(tx, t, captain!, dto);
      }
      const res = await this.registerPlayer(tx, t, { participant: captain, alias: dto.alias, via: 'PUBLIC' });
      await writeLog(tx, {
        tournamentId: t.id,
        action: 'player_registered_public',
        entityType: 'player',
        entityId: res.player.id,
        data: { name: res.player.displayName, status: res.player.status, acceptedRules: !!dto.acceptedRules },
      });
      return {
        status: res.player.status,
        waitlistPosition: res.player.waitlistPosition,
        name: res.publicName,
        tournament: t.name,
        warnings: res.warnings,
      };
    }, TX_OPTIONS);
    this.realtime.emit(base.id, base.eventId);
    return out;
  }

  private async registerTeamPublic(tx: Tx, t: Tournament, captain: Participant, dto: PublicRegisterDto) {
    const teamName = dto.teamName?.trim() || (t.modality === 'PAIRS' ? dto.alias?.trim() : '');
    if (!teamName) {
      throw new BadRequestException(t.modality === 'PAIRS' ? 'Escribe el nombre de la pareja' : 'Escribe el nombre de tu equipo');
    }
    const codes = Array.from(new Set([captain.code, ...(dto.memberCodes ?? []).map(normalizeCode)]));
    if (codes.length !== t.teamSize) {
      throw new BadRequestException(`El equipo debe tener ${t.teamSize} integrantes (incluyéndote).`);
    }
    const members = [];
    for (const code of codes) {
      const p = await tx.participant.findUnique({ where: { code } });
      if (!p || !p.active) throw new NotFoundException(`No encontramos el código ${code}.`);
      const existing = await tx.tournamentPlayer.findUnique({
        where: { tournamentId_participantId: { tournamentId: t.id, participantId: p.id } },
      });
      if (existing && existing.status !== 'WITHDRAWN') {
        throw new ConflictException(`${shortName(p)} ya está inscrito en este torneo.`);
      }
      await this.eventChecks(tx, t, p.id);
      members.push({ p, existing });
    }
    const players = await tx.tournamentPlayer.findMany({
      where: { tournamentId: t.id },
      select: { status: true, entryId: true },
    });
    const full = capacityInfo(t, players).full;
    const status = full ? 'WAITLIST' : 'REGISTERED';
    const waitlistPosition = full ? await this.nextWaitlistPosition(tx, t.id) : null;
    const entry = await tx.tournamentEntry.create({ data: { tournamentId: t.id, name: teamName } });
    for (const { p, existing } of members) {
      const data = {
        displayName: fullName(p),
        alias: p.id === captain.id ? dto.alias?.trim() || null : null,
        status,
        waitlistPosition,
        registeredVia: 'PUBLIC',
        entryId: entry.id,
        checkedInAt: null,
      } as const;
      if (existing) await tx.tournamentPlayer.update({ where: { id: existing.id }, data });
      else await tx.tournamentPlayer.create({ data: { ...data, tournamentId: t.id, participantId: p.id } });
    }
    await writeLog(tx, {
      tournamentId: t.id,
      action: 'team_registered_public',
      entityType: 'entry',
      entityId: entry.id,
      data: { team: teamName, members: members.length, status, acceptedRules: !!dto.acceptedRules },
    });
    return { status, waitlistPosition, name: teamName, tournament: t.name, warnings: [] as string[] };
  }
}
