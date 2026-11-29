import axios from 'axios';
import { API_URL } from '@/config/api';
import type {
  AuthResponse,
  DashboardStats,
  FieldDefinition,
  PaginatedResponse,
  Participant,
  RegisterFormData,
  ParticipantCompleteness,
  CredentialLookupResult,
  Stake,
  Ward,
  User,
  AdminUser,
  TodayAttendanceResponse,
  SocialPost,
  EventItem,
  RaffleDrawResult,
  RaffleLookupResult,
  RaffleBulkResult,
  RaffleTicket,
  WalletPassAdminItem,
  WalletPassCreateResult,
  WalletPassLookupResult,
  ParticipaYaRanking,
  ParticipaYaEntry,
  ParticipaYaWhatsappStatus,
} from '@/types';

const api = axios.create({
  baseURL: API_URL,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('lrjas_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

export const authApi = {
  login: (username: string, password: string) =>
    api.post<AuthResponse>('/auth/login', { username, password }).then((r) => r.data),
  me: () => api.get<User>('/auth/me').then((r) => r.data),
};

export const catalogApi = {
  getStakes: () => api.get<Stake[]>('/catalog/stakes').then((r) => r.data),
  getAllStakes: () => api.get<Stake[]>('/catalog/stakes?all=true').then((r) => r.data),
  createStake: (name: string) =>
    api.post<Stake>('/catalog/stakes', { name }).then((r) => r.data),
  updateStake: (id: string, data: Partial<{ name: string; active: boolean }>) =>
    api.put<Stake>(`/catalog/stakes/${id}`, data).then((r) => r.data),
  createWard: (stakeId: string, name: string) =>
    api.post<Ward>(`/catalog/stakes/${stakeId}/wards`, { name }).then((r) => r.data),
  updateWard: (id: string, data: Partial<{ name: string; active: boolean }>) =>
    api.put<Ward>(`/catalog/wards/${id}`, data).then((r) => r.data),
};

export const fieldsApi = {
  getActive: () => api.get<FieldDefinition[]>('/fields').then((r) => r.data),
  getAll: () => api.get<FieldDefinition[]>('/fields?all=true').then((r) => r.data),
  create: (data: Partial<FieldDefinition>) => api.post<FieldDefinition>('/fields', data).then((r) => r.data),
  update: (id: string, data: Partial<FieldDefinition>) =>
    api.put<FieldDefinition>(`/fields/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/fields/${id}`).then((r) => r.data),
};

export const participantsApi = {
  register: (data: RegisterFormData) =>
    api.post<Participant>('/participants', data).then((r) => r.data),
  getAll: (params?: Record<string, string>) =>
    api.get<PaginatedResponse<Participant>>('/participants', { params }).then((r) => r.data),
  getByCode: (code: string) =>
    api.get<Participant>(`/participants/code/${code}`).then((r) => r.data),
  lookupCredential: (q: string) =>
    api.get<CredentialLookupResult>('/participants/lookup/credential', { params: { q } }).then((r) => r.data),
  getCompleteness: (code: string) =>
    api.get<ParticipantCompleteness>(`/participants/code/${code}/completeness`).then((r) => r.data),
  getById: (id: string) => api.get<Participant>(`/participants/${id}`).then((r) => r.data),
  update: (id: string, data: Partial<RegisterFormData & { active: boolean }>) =>
    api.put<Participant>(`/participants/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/participants/${id}`).then((r) => r.data),
};

export const eventsApi = {
  getActive: () => api.get<EventItem[]>('/events').then((r) => r.data),
  getAll: () => api.get<EventItem[]>('/events?all=true').then((r) => r.data),
  create: (data: { name: string; active?: boolean; sortOrder?: number }) =>
    api.post<EventItem>('/events', data).then((r) => r.data),
  update: (id: string, data: Partial<{ name: string; active: boolean; sortOrder: number }>) =>
    api.put<EventItem>(`/events/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/events/${id}`).then((r) => r.data),
};

export type BulkAttendanceItem = {
  code: string;
  status: 'registered' | 'already' | 'not_found' | 'inactive' | 'error';
  fullName: string | null;
  message?: string;
};

export type BulkAttendanceResult = {
  total: number;
  registered: number;
  already: number;
  failed: number;
  items: BulkAttendanceItem[];
};

export const attendanceApi = {
  register: (code: string, method: 'QR' | 'MANUAL', eventId?: string) =>
    api.post<{
      alreadyRegistered: boolean;
      participant: { id: string; code: string; fullName: string };
      attendance: { id: string; createdAt: string; event?: { id: string; name: string } };
    }>('/attendance', { code, method, ...(eventId ? { eventId } : {}) }).then((r) => r.data),
  registerBulk: (codes: string[], method: 'QR' | 'MANUAL', eventId?: string) =>
    api
      .post<BulkAttendanceResult>('/attendance/bulk', {
        codes,
        method,
        ...(eventId ? { eventId } : {}),
      })
      .then((r) => r.data),
  getHistory: (participantId: string) =>
    api.get<{ id: string; method: string; createdAt: string; event?: { id: string; name: string } }[]>(`/attendance/history/${participantId}`).then((r) => r.data),
  getToday: () =>
    api.get<TodayAttendanceResponse>('/attendance/today').then((r) => r.data),
  getRange: (
    period: 'day' | 'week' | 'month',
    date?: string,
    opts?: { eventId?: string; weekday?: number },
  ) =>
    api
      .get<TodayAttendanceResponse>('/attendance/range', {
        params: {
          period,
          date,
          ...(opts?.eventId ? { eventId: opts.eventId } : {}),
          ...(opts?.weekday !== undefined ? { weekday: opts.weekday } : {}),
        },
      })
      .then((r) => r.data),
  remove: (id: string) => api.delete(`/attendance/${id}`).then((r) => r.data),
};

export const usersApi = {
  getAll: () => api.get<AdminUser[]>('/users').then((r) => r.data),
  create: (data: { username: string; password: string; name: string }) =>
    api.post<AdminUser>('/users', data).then((r) => r.data),
  update: (id: string, data: Partial<{ username: string; password: string; name: string }>) =>
    api.put<AdminUser>(`/users/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/users/${id}`).then((r) => r.data),
};

export const dashboardApi = {
  getStats: (params?: { from?: string; to?: string }) =>
    api.get<DashboardStats>('/dashboard/stats', { params }).then((r) => r.data),
};

export const devApi = {
  executeSql: (query: string) =>
    api
      .post<{ rows: Record<string, unknown>[]; rowCount: number; durationMs: number }>(
        '/dev/sql',
        { query },
      )
      .then((r) => r.data),
};

export const socialApi = {
  getFeed: () => api.get<SocialPost[]>('/social/feed').then((r) => r.data),
  getAll: () => api.get<SocialPost[]>('/social/posts').then((r) => r.data),
  create: (data: Omit<SocialPost, 'id' | 'createdAt' | 'updatedAt'>) =>
    api.post<SocialPost>('/social/posts', data).then((r) => r.data),
  update: (id: string, data: Partial<Omit<SocialPost, 'id' | 'createdAt' | 'updatedAt'>>) =>
    api.put<SocialPost>(`/social/posts/${id}`, data).then((r) => r.data),
  remove: (id: string) => api.delete(`/social/posts/${id}`).then((r) => r.data),
};

export const raffleApi = {
  create: (code: string) =>
    api.post<RaffleTicket>('/raffle-tickets', { code }).then((r) => r.data),
  createBulk: (codes: string[], quantity: number) =>
    api
      .post<RaffleBulkResult>('/raffle-tickets/bulk', { codes, quantity })
      .then((r) => r.data),
  lookup: (code: string) =>
    api.get<RaffleLookupResult>(`/raffle-tickets/lookup/${encodeURIComponent(code)}`).then((r) => r.data),
  recent: (opts?: { limit?: number; code?: string; date?: string }) =>
    api
      .get<RaffleTicket[]>('/raffle-tickets/recent', {
        params: {
          limit: opts?.limit ?? 100,
          ...(opts?.code ? { code: opts.code } : {}),
          ...(opts?.date ? { date: opts.date } : {}),
        },
      })
      .then((r) => r.data),
  drawPool: (date?: string) =>
    api
      .get<RaffleTicket[]>('/raffle-tickets/draw-pool', {
        params: date ? { date } : undefined,
      })
      .then((r) => r.data),
  draw: (opts?: { date?: string; excludeIds?: string[] }) =>
    api
      .post<RaffleDrawResult>('/raffle-tickets/draw', {
        ...(opts?.date ? { date: opts.date } : {}),
        ...(opts?.excludeIds?.length ? { excludeIds: opts.excludeIds } : {}),
      })
      .then((r) => r.data),
  remove: (id: string) =>
    api.delete<{ ok: boolean; folioLabel: string }>(`/raffle-tickets/${id}`).then((r) => r.data),
};

export const walletPassesApi = {
  get: (code: string) =>
    api
      .get<WalletPassLookupResult>(`/wallet-passes/code/${encodeURIComponent(code)}`)
      .then((r) => r.data),
  create: (code: string) =>
    api
      .post<WalletPassCreateResult>(`/wallet-passes/code/${encodeURIComponent(code)}`)
      .then((r) => r.data),
};

export const participaYaApi = {
  ranking: (limit = 50) =>
    api
      .get<ParticipaYaRanking>('/participa-ya/ranking', { params: { limit } })
      .then((r) => r.data),
  listEntries: () =>
    api.get<ParticipaYaRanking>('/participa-ya/entries').then((r) => r.data),
  upsertEntry: (code: string, score: number) =>
    api
      .put<Omit<ParticipaYaEntry, 'rank'>>('/participa-ya/entries', { code, score })
      .then((r) => r.data),
  removeEntry: (id: string) =>
    api.delete<{ ok: boolean }>(`/participa-ya/entries/${id}`).then((r) => r.data),
  whatsappStatus: () =>
    api
      .get<ParticipaYaWhatsappStatus>('/participa-ya/whatsapp/status')
      .then((r) => r.data),
  whatsappQr: () =>
    api
      .get<{ qr: string | null; dataUrl: string | null }>('/participa-ya/whatsapp/qr')
      .then((r) => r.data),
  whatsappReconnect: () =>
    api
      .post<ParticipaYaWhatsappStatus>('/participa-ya/whatsapp/reconnect')
      .then((r) => r.data),
  whatsappResetSession: () =>
    api
      .post<ParticipaYaWhatsappStatus>('/participa-ya/whatsapp/reset-session')
      .then((r) => r.data),
  sendRankingNow: () =>
    api
      .post<{ ok: boolean; message: string }>('/participa-ya/whatsapp/send-now')
      .then((r) => r.data),
};

export const walletPassesAdminApi = {
  list: (opts?: { limit?: number; code?: string }) =>
    api
      .get<WalletPassAdminItem[]>('/wallet-passes/admin', {
        params: {
          limit: opts?.limit ?? 200,
          ...(opts?.code ? { code: opts.code } : {}),
        },
      })
      .then((r) => r.data),
  remove: (id: string) =>
    api.delete<{ ok: boolean; participantCode: string }>(`/wallet-passes/admin/${id}`).then((r) => r.data),
  regenerate: (id: string) =>
    api
      .post<{ ok: boolean; participantCode: string; pass: WalletPassCreateResult['pass'] }>(
        `/wallet-passes/admin/${id}/regenerate`,
      )
      .then((r) => r.data),
};

export type DataTransferCounters = {
  created: number;
  updated: number;
  skipped: number;
};

export type DataTransferImportSummary = {
  stakes: DataTransferCounters;
  wards: DataTransferCounters;
  events: DataTransferCounters;
  fieldDefinitions: DataTransferCounters;
  participants: DataTransferCounters;
  attendances: DataTransferCounters;
  admins: DataTransferCounters;
  errors: string[];
};

export const dataTransferApi = {
  exportBlob: async () => {
    const res = await api.get<Blob>('/data-transfer/export', { responseType: 'blob' });
    const disposition = String(res.headers['content-disposition'] ?? '');
    const match = /filename="?([^";]+)"?/i.exec(disposition);
    const filename =
      match?.[1] ?? `lrjas-asistencias-${new Date().toISOString().slice(0, 10)}.json`;
    return { blob: res.data, filename };
  },
  importJson: (payload: unknown) =>
    api.post<DataTransferImportSummary>('/data-transfer/import', payload).then((r) => r.data),
};

export function getApiErrorMessage(error: unknown, fallback = 'Error inesperado'): string {
  if (!axios.isAxiosError(error)) return fallback;
  const data = error.response?.data as { message?: string | string[] };
  if (Array.isArray(data?.message)) return data.message.join(', ');
  if (typeof data?.message === 'string') return data.message;
  return fallback;
}

export function getDuplicateRegistrationError(
  error: unknown,
): { code: string; fullName: string } | null {
  if (!axios.isAxiosError(error) || error.response?.status !== 409) return null;

  const data = error.response.data as {
    message?: string | { message?: string; existingCode?: string; fullName?: string };
    existingCode?: string;
    fullName?: string;
  };

  const payload = typeof data.message === 'object' && data.message !== null ? data.message : data;
  const code = payload.existingCode;
  if (!code) return null;

  return {
    code,
    fullName: payload.fullName ?? 'Usuario registrado',
  };
}

export default api;
