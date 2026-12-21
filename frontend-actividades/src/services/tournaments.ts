import api from '@/services/api';
import { API_URL, PUBLIC_API_URL } from '@/config/api';
import type {
  AdvanceInfo,
  PersonRef,
  PublicRegisterResult,
  PublicTournamentItem,
  StageConfig,
  StructurePreview,
  TournamentDetail,
  TournamentEventDetail,
  TournamentEventListItem,
  TournamentEventPayload,
  TournamentFormat,
  TournamentListItem,
  TournamentLogEntry,
  TournamentPayload,
  TournamentStatus,
  TournamentTemplate,
  TournamentView,
  ValidationResult,
  TournamentConfig,
  MatchStatus,
} from '@/types/tournaments';

export type SlotResultInput = {
  entryId: string;
  position?: number | null;
  kills?: number | null;
  deaths?: number | null;
  assists?: number | null;
  score?: number | null;
  scoreDetails?: (number | null)[][] | null;
};

export const tournamentsApi = {
  templates: () => api.get<TournamentTemplate[]>('/torneos/templates').then((r) => r.data),
  preset: (format: TournamentFormat, participants: number, playersPerMatch: number) =>
    api
      .get<{ stages: StageConfig[] }>('/torneos/preset', { params: { format, participants, playersPerMatch } })
      .then((r) => r.data),
  validate: (data: {
    participants: number;
    playersPerMatch: number;
    stations?: number;
    minParticipants?: number;
    prizePlaces?: number;
    config: TournamentConfig;
  }) => api.post<ValidationResult>('/torneos/validate', data).then((r) => r.data),
  searchPeople: (q: string) =>
    api.get<PersonRef[]>('/torneos/participants/search', { params: { q } }).then((r) => r.data),

  list: () => api.get<TournamentListItem[]>('/torneos').then((r) => r.data),
  get: (id: string) => api.get<TournamentDetail>(`/torneos/${id}`).then((r) => r.data),
  create: (data: TournamentPayload) =>
    api.post<{ id: string; slug: string }>('/torneos', data).then((r) => r.data),
  update: (id: string, data: TournamentPayload) =>
    api.patch<TournamentDetail>(`/torneos/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/torneos/${id}`).then((r) => r.data),
  duplicate: (id: string) =>
    api.post<{ id: string; slug: string }>(`/torneos/${id}/duplicate`).then((r) => r.data),
  setStatus: (id: string, status: TournamentStatus) =>
    api.post(`/torneos/${id}/status`, { status }).then((r) => r.data),
  history: (id: string) => api.get<TournamentLogEntry[]>(`/torneos/${id}/history`).then((r) => r.data),
  report: (id: string) =>
    api
      .get<TournamentDetail & { history: TournamentLogEntry[] }>(`/torneos/${id}/report`)
      .then((r) => r.data),

  addPlayer: (
    id: string,
    data: { participantId?: string; code?: string; displayName?: string; alias?: string },
  ) =>
    api
      .post<{ id: string; status: string; waitlistPosition: number | null; warnings: string[] }>(
        `/torneos/${id}/players`,
        data,
      )
      .then((r) => r.data),
  updatePlayer: (playerId: string, data: { displayName?: string; alias?: string | null }) =>
    api.patch(`/torneos/players/${playerId}`, data).then((r) => r.data),
  checkIn: (playerId: string, undo = false) =>
    api.post(`/torneos/players/${playerId}/check-in`, { undo }).then((r) => r.data),
  withdraw: (playerId: string) =>
    api
      .post<{ ok: boolean; promotedPlayerId: string | null }>(`/torneos/players/${playerId}/withdraw`)
      .then((r) => r.data),
  promote: (playerId: string) => api.post(`/torneos/players/${playerId}/promote`).then((r) => r.data),
  replace: (
    playerId: string,
    data: { participantId?: string; code?: string; displayName?: string; alias?: string },
  ) => api.post(`/torneos/players/${playerId}/replace`, data).then((r) => r.data),
  renameEntry: (entryId: string, name: string) =>
    api.patch(`/torneos/entries/${entryId}`, { name }).then((r) => r.data),
  formTeams: (id: string, data: { mode: 'RANDOM' | 'MANUAL'; teams?: { name: string; playerIds: string[] }[] }) =>
    api.post(`/torneos/${id}/teams`, data).then((r) => r.data),

  previewStructure: (id: string, data: { random?: boolean; onlyCheckedIn?: boolean }) =>
    api.post<StructurePreview>(`/torneos/${id}/structure/preview`, data).then((r) => r.data),
  confirmStructure: (id: string, data: { groups?: string[][]; seeds?: string[]; onlyCheckedIn?: boolean }) =>
    api.post(`/torneos/${id}/structure/confirm`, data).then((r) => r.data),
  resetStructure: (id: string) => api.delete(`/torneos/${id}/structure`).then((r) => r.data),

  updateMatch: (
    matchId: string,
    data: { status?: MatchStatus; station?: string | null; scheduledAt?: string | null; notes?: string | null },
  ) => api.patch<{ ok: boolean; advance?: AdvanceInfo }>(`/torneos/matches/${matchId}`, data).then((r) => r.data),
  saveResults: (
    matchId: string,
    data: { results: SlotResultInput[]; confirm: boolean; notes?: string; correctionReason?: string },
  ) =>
    api
      .post<{ ok: boolean; advance?: AdvanceInfo }>(`/torneos/matches/${matchId}/results`, data)
      .then((r) => r.data),
  tiebreak: (groupId: string, data: { mode: 'MANUAL' | 'MATCH'; entryIds: string[] }) =>
    api
      .post<{ ok: boolean; advance?: AdvanceInfo; matchId?: string }>(`/torneos/groups/${groupId}/tiebreak`, data)
      .then((r) => r.data),
  advanceStage: (stageId: string) =>
    api.post<AdvanceInfo>(`/torneos/stages/${stageId}/advance`).then((r) => r.data),

  // Jornadas
  listEvents: () => api.get<TournamentEventListItem[]>('/torneos/events').then((r) => r.data),
  getEvent: (id: string) => api.get<TournamentEventDetail>(`/torneos/events/${id}`).then((r) => r.data),
  createEvent: (data: TournamentEventPayload) =>
    api.post<{ id: string }>('/torneos/events', data).then((r) => r.data),
  updateEvent: (id: string, data: TournamentEventPayload) =>
    api.patch<TournamentEventDetail>(`/torneos/events/${id}`, data).then((r) => r.data),
  removeEvent: (id: string) => api.delete(`/torneos/events/${id}`).then((r) => r.data),
};

export const publicTournamentsApi = {
  list: () => api.get<PublicTournamentItem[]>('/torneos/public').then((r) => r.data),
  get: (slug: string) => api.get<TournamentView>(`/torneos/public/${encodeURIComponent(slug)}`).then((r) => r.data),
  register: (
    slug: string,
    data: { code: string; alias?: string; teamName?: string; memberCodes?: string[]; acceptedRules?: boolean },
  ) => api.post<PublicRegisterResult>(`/torneos/public/${encodeURIComponent(slug)}/register`, data).then((r) => r.data),
  streamUrl: (slug: string) => {
    const base = (PUBLIC_API_URL || API_URL).replace(/\/$/, '');
    return `${base}/torneos/public/${encodeURIComponent(slug)}/stream`;
  },
};
