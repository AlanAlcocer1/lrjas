import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { calendarDateKey } from '../../common/mexico-time';
import type { ActividadesUser } from '../actividades/guards/permissions.guard';
import { computeTournament, fullTournamentInclude } from './tournament-compute';
import {
  ACTIVE_PLAYER_STATUSES,
  capacityInfo,
  fullName,
  timeWindow,
  windowsOverlap,
} from './tournament.helpers';
import type { UpsertTournamentEventDto } from './dto/tournament.dto';

@Injectable()
export class TournamentEventsService {
  constructor(private prisma: PrismaService) {}

  async list() {
    const rows = await this.prisma.tournamentEvent.findMany({
      orderBy: { date: 'desc' },
      include: {
        tournaments: {
          select: { id: true, name: true, status: true, players: { select: { status: true, participantId: true } } },
        },
      },
    });
    return rows.map((e) => {
      const people = new Set(
        e.tournaments.flatMap((t) =>
          t.players
            .filter((p) => ACTIVE_PLAYER_STATUSES.includes(p.status))
            .map((p, i) => p.participantId ?? `${t.id}-${i}`),
        ),
      );
      return {
        id: e.id,
        name: e.name,
        date: calendarDateKey(e.date),
        startTime: e.startTime,
        endTime: e.endTime,
        location: e.location,
        allowMultipleTournaments: e.allowMultipleTournaments,
        tournaments: e.tournaments.map((t) => ({ id: t.id, name: t.name, status: t.status })),
        totalParticipants: people.size,
      };
    });
  }

  async get(id: string) {
    const event = await this.prisma.tournamentEvent.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Jornada no encontrada');
    const tournaments = await this.prisma.tournament.findMany({
      where: { eventId: id },
      orderBy: { startTime: 'asc' },
      include: fullTournamentInclude,
    });
    const players = await this.prisma.tournamentPlayer.findMany({
      where: { tournament: { eventId: id }, status: { in: [...ACTIVE_PLAYER_STATUSES, 'WAITLIST'] } },
      include: {
        participant: {
          select: { id: true, code: true, firstName: true, middleName: true, lastName: true, motherLastName: true },
        },
      },
    });

    const summaries = tournaments.map((t) => {
      const computed = computeTournament(t);
      const matches = t.stages.flatMap((s) => s.matches).filter((m) => !m.isBye);
      const done = matches.filter((m) => m.status === 'CANCELLED' || m.resultStatus === 'CONFIRMED').length;
      const names = new Map(t.entries.map((e) => [e.id, e.name]));
      const tPlayers = players.filter((p) => p.tournamentId === t.id);
      return {
        id: t.id,
        slug: t.slug,
        name: t.name,
        game: t.game,
        status: t.status,
        startTime: t.startTime,
        endTime: t.endTime,
        responsible: t.responsible ? { id: t.responsible.id, name: fullName(t.responsible) } : null,
        capacity: capacityInfo(t, tPlayers),
        progress: {
          total: matches.length,
          done,
          percent: matches.length ? Math.round((done / matches.length) * 100) : 0,
        },
        podium:
          t.status === 'FINISHED'
            ? computed.ranking
                .filter((r) => r.place <= Math.max(1, t.prizePlaces))
                .map((r) => ({ place: r.place, name: names.get(r.entryId) ?? '' }))
            : [],
        schedule: t.stages.flatMap((s) =>
          s.matches
            .filter((m) => !m.isBye)
            .map((m) => ({
              id: m.id,
              tournamentId: t.id,
              tournament: t.name,
              stage: s.name,
              label: m.label,
              station: m.station,
              scheduledAt: m.scheduledAt,
              status: m.status,
              participants: m.slots.map((sl) => (sl.entryId ? names.get(sl.entryId) ?? '' : null)).filter(Boolean),
            })),
        ),
      };
    });

    const active = players.filter((p) => ACTIVE_PLAYER_STATUSES.includes(p.status));
    const byPerson = new Map<string, typeof players>();
    for (const p of players) {
      if (!p.participantId) continue;
      const list = byPerson.get(p.participantId) ?? [];
      list.push(p);
      byPerson.set(p.participantId, list);
    }
    const conflicts = [...byPerson.values()]
      .filter((list) => new Set(list.map((p) => p.tournamentId)).size > 1)
      .map((list) => {
        const ts = list.map((p) => tournaments.find((t) => t.id === p.tournamentId)!);
        let overlap = false;
        for (let i = 0; i < ts.length; i++) {
          for (let j = i + 1; j < ts.length; j++) {
            if (windowsOverlap(timeWindow(ts[i]), timeWindow(ts[j]))) overlap = true;
          }
        }
        const person = list[0].participant!;
        return {
          participantId: person.id,
          code: person.code,
          name: fullName(person),
          tournaments: ts.map((t) => t.name),
          overlap,
        };
      });

    const people = new Set(active.map((p) => p.participantId ?? p.id));
    const allMatches = summaries.flatMap((s) => s.schedule);
    const done = summaries.reduce((s, t) => s + t.progress.done, 0);
    const total = summaries.reduce((s, t) => s + t.progress.total, 0);
    const responsibles = new Map<string, string>();
    summaries.forEach((s) => s.responsible && responsibles.set(s.responsible.id, s.responsible.name));

    return {
      id: event.id,
      name: event.name,
      description: event.description,
      date: calendarDateKey(event.date),
      startTime: event.startTime,
      endTime: event.endTime,
      location: event.location,
      coverImageUrl: event.coverImageUrl,
      allowMultipleTournaments: event.allowMultipleTournaments,
      tournaments: summaries.map(({ schedule: _schedule, ...rest }) => rest),
      totalParticipants: people.size,
      responsibles: [...responsibles.entries()].map(([rid, name]) => ({ id: rid, name })),
      progress: { total, done, percent: total ? Math.round((done / total) * 100) : 0 },
      schedule: allMatches.sort(
        (a, b) =>
          (a.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER) -
          (b.scheduledAt?.getTime() ?? Number.MAX_SAFE_INTEGER),
      ),
      podiums: summaries
        .filter((s) => s.podium.length)
        .map((s) => ({ tournamentId: s.id, tournament: s.name, podium: s.podium })),
      conflicts,
    };
  }

  async create(dto: UpsertTournamentEventDto, user: ActividadesUser) {
    if (!dto.name || !dto.date || !dto.startTime) {
      throw new BadRequestException('Nombre, fecha y hora son obligatorios');
    }
    const event = await this.prisma.tournamentEvent.create({
      data: {
        name: dto.name,
        description: dto.description ?? null,
        date: new Date(dto.date.slice(0, 10)),
        startTime: dto.startTime,
        endTime: dto.endTime ?? null,
        location: dto.location ?? null,
        coverImageUrl: dto.coverImageUrl ?? null,
        allowMultipleTournaments: dto.allowMultipleTournaments ?? true,
        createdById: user.id,
      },
    });
    if (dto.tournamentIds?.length) {
      await this.prisma.tournament.updateMany({
        where: { id: { in: dto.tournamentIds } },
        data: { eventId: event.id },
      });
    }
    return { id: event.id };
  }

  async update(id: string, dto: UpsertTournamentEventDto) {
    const event = await this.prisma.tournamentEvent.findUnique({ where: { id } });
    if (!event) throw new NotFoundException('Jornada no encontrada');
    await this.prisma.$transaction(async (tx) => {
      await tx.tournamentEvent.update({
        where: { id },
        data: {
          name: dto.name,
          description: dto.description,
          date: dto.date ? new Date(dto.date.slice(0, 10)) : undefined,
          startTime: dto.startTime,
          endTime: dto.endTime,
          location: dto.location,
          coverImageUrl: dto.coverImageUrl,
          allowMultipleTournaments: dto.allowMultipleTournaments,
        },
      });
      if (dto.tournamentIds) {
        await tx.tournament.updateMany({
          where: { eventId: id, id: { notIn: dto.tournamentIds } },
          data: { eventId: null },
        });
        await tx.tournament.updateMany({
          where: { id: { in: dto.tournamentIds } },
          data: { eventId: id },
        });
      }
    });
    return this.get(id);
  }

  async remove(id: string) {
    await this.prisma.tournamentEvent.delete({ where: { id } });
    return { ok: true };
  }
}
