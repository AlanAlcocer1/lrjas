import { ForbiddenException } from '@nestjs/common';
import { Prisma, TournamentPlayerStatus } from '@prisma/client';
import { randomBytes } from 'crypto';
import type { ActividadesUser } from '../actividades/guards/permissions.guard';
import { calendarDateKey, zonedLocalToUtc } from '../../common/mexico-time';

export type Tx = Prisma.TransactionClient;

export const ACTIVE_PLAYER_STATUSES: TournamentPlayerStatus[] = ['REGISTERED', 'CHECKED_IN'];

export type NameParts = {
  firstName: string;
  middleName: string | null;
  lastName: string;
  motherLastName: string;
};

export function fullName(p: NameParts) {
  return [p.firstName, p.middleName, p.lastName, p.motherLastName].filter(Boolean).join(' ');
}

/** Nombre público sin datos personales completos: "Ana L." */
export function shortName(p: { firstName: string; lastName: string }) {
  const first = p.firstName.trim().split(/\s+/)[0] ?? '';
  const initial = p.lastName.trim().charAt(0);
  return initial ? `${first} ${initial.toUpperCase()}.` : first;
}

/** Igual que shortName para invitados capturados como texto libre. */
export function shortFromDisplay(displayName: string) {
  const parts = displayName.trim().split(/\s+/);
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts[0]} ${parts[1].charAt(0).toUpperCase()}.`;
}

export function slugify(text: string) {
  const base = text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50);
  return `${base || 'torneo'}-${randomBytes(2).toString('hex')}`;
}

/** Código corto del enlace público: los 4 caracteres finales del slug (`torneo-halo-reach-2056` → `2056`). */
export function shortCodeOf(slug: string) {
  const m = slug.match(/-([0-9a-f]{4})$/i);
  return m ? m[1].toLowerCase() : null;
}

export const SHORT_CODE_RE = /^[0-9a-f]{4}$/i;

export type ManageableTournament = {
  responsibleId: string | null;
  createdById: string | null;
  organizers: { participantId: string }[];
};

export function canManageTournament(user: ActividadesUser, t: ManageableTournament) {
  if (user.permissions.includes('tournaments.manage_all')) return true;
  if (t.responsibleId === user.id || t.createdById === user.id) return true;
  return t.organizers.some((o) => o.participantId === user.id);
}

export function assertCanManage(user: ActividadesUser, t: ManageableTournament) {
  if (!canManageTournament(user, t)) {
    throw new ForbiddenException('Solo el responsable, los organizadores o un administrador pueden hacer esto');
  }
}

export function normalizeCode(raw: string) {
  return raw.trim().padStart(3, '0');
}

/** Inicio del torneo en UTC a partir de fecha calendario + hora local de México. */
export function tournamentStartUtc(startDate: Date, startTime: string) {
  const [h, m] = startTime.split(':').map(Number);
  return zonedLocalToUtc(calendarDateKey(startDate), h || 0, m || 0, 0);
}

export function timeWindow(t: { startDate: Date; startTime: string; endTime: string | null }) {
  const start = tournamentStartUtc(t.startDate, t.startTime);
  const end = t.endTime
    ? tournamentStartUtc(t.startDate, t.endTime)
    : new Date(start.getTime() + 2 * 60 * 60 * 1000);
  return { start, end: end > start ? end : new Date(start.getTime() + 2 * 60 * 60 * 1000) };
}

export function windowsOverlap(
  a: { start: Date; end: Date },
  b: { start: Date; end: Date },
) {
  return a.start < b.end && b.start < a.end;
}

export async function writeLog(
  tx: Tx,
  data: {
    tournamentId: string;
    participantId?: string | null;
    action: string;
    entityType?: string;
    entityId?: string;
    data?: unknown;
  },
) {
  await tx.tournamentLog.create({
    data: {
      tournamentId: data.tournamentId,
      participantId: data.participantId ?? null,
      action: data.action,
      entityType: data.entityType,
      entityId: data.entityId,
      data: data.data === undefined ? undefined : (data.data as Prisma.InputJsonValue),
    },
  });
}

export type CapacityInfo = {
  unit: 'players' | 'teams';
  capacity: number | null;
  used: number;
  waitlist: number;
  full: boolean;
};

export function capacityInfo(
  t: {
    maxParticipants: number | null;
    modality: string;
    teamSize: number;
    registrationMode: string;
  },
  players: { status: TournamentPlayerStatus; entryId: string | null }[],
): CapacityInfo {
  const active = players.filter((p) => ACTIVE_PLAYER_STATUSES.includes(p.status));
  const waitlist = players.filter((p) => p.status === 'WAITLIST').length;
  if (t.registrationMode === 'TEAM' && t.modality !== 'INDIVIDUAL') {
    const teams = new Set(active.map((p) => p.entryId).filter(Boolean)).size;
    const capacity = t.maxParticipants ?? null;
    return { unit: 'teams', capacity, used: teams, waitlist, full: capacity !== null && teams >= capacity };
  }
  const perEntry = t.modality === 'INDIVIDUAL' ? 1 : t.teamSize;
  const capacity = t.maxParticipants ? t.maxParticipants * perEntry : null;
  return {
    unit: 'players',
    capacity,
    used: active.length,
    waitlist,
    full: capacity !== null && active.length >= capacity,
  };
}
