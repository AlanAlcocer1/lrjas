export type TournamentStatus =
  | 'DRAFT'
  | 'REGISTRATION_OPEN'
  | 'REGISTRATION_CLOSED'
  | 'PREPARATION'
  | 'IN_PROGRESS'
  | 'FINISHED'
  | 'CANCELLED';

export type TournamentModality = 'INDIVIDUAL' | 'PAIRS' | 'TEAMS';
export type TournamentFormat =
  | 'SINGLE_ELIMINATION'
  | 'DOUBLE_ELIMINATION'
  | 'ROUND_ROBIN'
  | 'GROUPS_KNOCKOUT'
  | 'GROUPS_POINTS'
  | 'QUALIFIER_SEMIS_FINAL'
  | 'POINTS_LEADERBOARD'
  | 'CUSTOM';
export type RegistrationMode = 'INDIVIDUAL' | 'TEAM';
export type TeamFormation = 'MANUAL' | 'RANDOM';
export type PlayerStatus = 'REGISTERED' | 'WAITLIST' | 'CHECKED_IN' | 'WITHDRAWN';
export type StageType = 'POINTS' | 'ROUND_ROBIN' | 'SINGLE_ELIM' | 'DOUBLE_ELIM';
export type MatchStatus = 'PENDING' | 'IN_PROGRESS' | 'FINISHED' | 'CANCELLED';
export type ResultStatus = 'NONE' | 'PROVISIONAL' | 'CONFIRMED';
export type ScoringMode = 'POSITION_TABLE' | 'KILLS' | 'RAW_POINTS' | 'WIN_LOSS';
export type Tiebreaker =
  | 'KILLS'
  | 'FEWEST_DEATHS'
  | 'ASSISTS'
  | 'WINS'
  | 'BEST_POSITION'
  | 'HEAD_TO_HEAD'
  | 'SCORE_DIFF'
  | 'SCORE_FOR'
  | 'PREVIOUS_STAGE'
  | 'TIEBREAKER_MATCH';

export interface StageConfig {
  name: string;
  type: StageType;
  groupCount?: number;
  roundsPerGroup?: number;
  qualifiersPerGroup?: number;
  resetPoints?: boolean;
  legs?: number;
  thirdPlaceMatch?: boolean;
}

export interface ScoringConfig {
  mode: ScoringMode;
  positionPoints: number[];
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
}

export interface TrackStats {
  kills: boolean;
  deaths: boolean;
  assists: boolean;
  position: boolean;
  score: boolean;
}

export interface TournamentConfig {
  stages: StageConfig[];
  scoring: ScoringConfig;
  tiebreakers: Tiebreaker[];
  matchDurationMin: number;
  gameSettings: Record<string, unknown>;
  trackStats: TrackStats;
}

export interface Prize {
  place: number;
  description: string;
}

export interface GameSettingField {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'list' | 'boolean';
  options?: string[];
  help?: string;
}

export interface TournamentTemplate {
  key: string;
  name: string;
  game: string;
  description: string;
  modality: TournamentModality;
  teamSize: number;
  registrationMode?: RegistrationMode;
  format: TournamentFormat;
  minParticipants: number;
  maxParticipants: number;
  playersPerMatch: number;
  stations: number;
  prizePlaces: number;
  prizes: Prize[];
  config: TournamentConfig;
  gameSettingFields: GameSettingField[];
}

export interface StagePlan {
  index: number;
  name: string;
  type: StageType;
  inputCount: number;
  groupSizes: number[];
  heatsPerRound: number;
  matches: number;
  advancing: number;
  estimatedMinutes: number;
  byes: number;
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
  suggestions: string[];
  plan: StagePlan[];
  totalMatches: number;
  estimatedMinutes: number;
  finalists: number;
}

export interface CapacityInfo {
  unit: 'players' | 'teams';
  capacity: number | null;
  used: number;
  waitlist: number;
  full: boolean;
}

export interface Progress {
  total: number;
  done: number;
  percent: number;
}

export interface TournamentListItem {
  id: string;
  slug: string;
  name: string;
  game: string;
  status: TournamentStatus;
  format: TournamentFormat;
  modality: TournamentModality;
  startDate: string;
  startTime: string;
  endTime: string | null;
  location: string | null;
  coverImageUrl: string | null;
  isPublic: boolean;
  responsible: { id: string; name: string } | null;
  event: { id: string; name: string; date: string } | null;
  capacity: CapacityInfo;
  progress: Progress;
  canManage: boolean;
}

export interface StandingRow {
  entryId: string;
  rank: number;
  points: number;
  carriedPoints: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  kills: number;
  deaths: number;
  assists: number;
  bestPosition: number | null;
  scoreFor: number;
  scoreAgainst: number;
  tiebreakPoints: number;
  tied: boolean;
  qualified: boolean;
}

export interface MatchSlot {
  slot: number;
  entryId: string | null;
  isBye: boolean;
  position: number | null;
  points: number;
  kills: number | null;
  deaths: number | null;
  assists: number | null;
  score: number | null;
  /** Puntos de cada integrante en cada canción: [integrante][canción]. */
  scoreDetails?: (number | null)[][] | null;
}

export interface TournamentMatch {
  id: string;
  stageId: string;
  groupId: string | null;
  bracket: string;
  round: number;
  order: number;
  label: string;
  status: MatchStatus;
  resultStatus: ResultStatus;
  isBye: boolean;
  isTiebreaker: boolean;
  station: string | null;
  scheduledAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  notes?: string | null;
  winnerEntryId: string | null;
  loserEntryId: string | null;
  nextMatchId: string | null;
  nextSlot: number | null;
  loserNextMatchId: string | null;
  slots: MatchSlot[];
}

export interface TournamentGroup {
  id: string;
  name: string;
  order: number;
  members: string[];
  standings: StandingRow[];
  unresolvedTies: string[][];
}

export interface TournamentStage {
  id: string;
  order: number;
  name: string;
  type: StageType;
  status: 'PENDING' | 'IN_PROGRESS' | 'FINISHED';
  config: StageConfig;
  generated: boolean;
  complete: boolean;
  isLast: boolean;
  placements: { entryId: string; place: number }[];
  groups: TournamentGroup[];
  matches: TournamentMatch[];
}

export interface EntryView {
  id: string;
  name: string;
  /** Nombre completo con gamertag, para mostrar en vistas y proyección. */
  label?: string;
  active: boolean;
  seed: number | null;
  members: string[];
}

export interface RankingRow {
  entryId: string;
  place: number;
  stageOrder: number;
}

export interface TournamentInfo {
  id: string;
  slug: string;
  name: string;
  game: string;
  templateKey: string | null;
  description: string | null;
  coverImageUrl: string | null;
  startDate: string;
  endDate: string | null;
  startTime: string;
  endTime: string | null;
  location: string | null;
  rules: string | null;
  prizes: Prize[];
  prizePlaces: number;
  status: TournamentStatus;
  modality: TournamentModality;
  teamSize: number;
  format: TournamentFormat;
  playersPerMatch: number;
  stations: number;
  minParticipants: number;
  maxParticipants: number | null;
  registrationMode: RegistrationMode;
  structureConfirmedAt: string | null;
  event: { id: string; name: string; date: string; startTime: string; endTime: string | null } | null;
}

export interface TournamentView {
  tournament: TournamentInfo;
  scoring: ScoringConfig;
  tiebreakers: Tiebreaker[];
  trackStats: TrackStats;
  gameSettings: Record<string, unknown>;
  matchDurationMin: number;
  entries: EntryView[];
  stages: TournamentStage[];
  ranking: RankingRow[];
  podium: RankingRow[];
  pendingTies: { stageId: string; groupId: string; groupName: string; entryIds: string[] }[];
  progress: Progress;
  liveMatchIds: string[];
  upcomingMatchIds: string[];
  capacity?: CapacityInfo;
}

export interface TournamentPlayer {
  id: string;
  participantId: string | null;
  code: string | null;
  fullName: string;
  displayName: string;
  alias: string | null;
  isGuest: boolean;
  status: PlayerStatus;
  waitlistPosition: number | null;
  checkedInAt: string | null;
  registeredVia: string;
  entryId: string | null;
  createdAt: string;
}

export interface PersonRef {
  id: string;
  code: string;
  name: string;
}

export interface TournamentDetail extends TournamentView {
  config: TournamentConfig;
  isPublic: boolean;
  eventId: string | null;
  teamFormation: TeamFormation;
  responsible: PersonRef | null;
  organizers: PersonRef[];
  players: TournamentPlayer[];
  capacity: CapacityInfo;
  validation: ValidationResult;
  canManage: boolean;
}

export interface TournamentPayload {
  name?: string;
  game?: string;
  templateKey?: string | null;
  description?: string | null;
  coverImageUrl?: string | null;
  startDate?: string;
  endDate?: string | null;
  startTime?: string;
  endTime?: string | null;
  location?: string | null;
  rules?: string | null;
  prizes?: Prize[];
  prizePlaces?: number;
  modality?: TournamentModality;
  teamSize?: number;
  minParticipants?: number;
  maxParticipants?: number | null;
  playersPerMatch?: number;
  stations?: number;
  registrationMode?: RegistrationMode;
  teamFormation?: TeamFormation;
  format?: TournamentFormat;
  config?: TournamentConfig;
  isPublic?: boolean;
  eventId?: string | null;
  responsibleId?: string | null;
  organizerIds?: string[];
  status?: 'DRAFT' | 'REGISTRATION_OPEN';
}

export interface StructurePreview {
  onlyCheckedIn: boolean;
  structureConfirmed: boolean;
  validation: ValidationResult;
  stage: {
    name: string;
    type: StageType;
    groups?: string[][];
    groupNames?: string[];
    seeds?: string[];
    bracket?: {
      key: string;
      bracket: string;
      round: number;
      order: number;
      label: string;
      isBye: boolean;
      slots: { entryId: string | null; bye: boolean }[];
    }[];
  };
  entries: { id: string; name: string }[];
}

export interface AdvanceInfo {
  stageComplete: boolean;
  pendingTies?: { groupId: string; entryIds: string[] }[];
  nextStage?: string;
  finished?: boolean;
}

export interface TournamentLogEntry {
  id: string;
  action: string;
  entityType: string | null;
  entityId: string | null;
  data: Record<string, unknown> | null;
  createdAt: string;
  participant: PersonRef | null;
}

export interface PublicTournamentItem {
  id: string;
  slug: string;
  name: string;
  game: string;
  description: string | null;
  coverImageUrl: string | null;
  startDate: string;
  startTime: string;
  endTime: string | null;
  location: string | null;
  status: TournamentStatus;
  modality: TournamentModality;
  teamSize: number;
  registrationMode: RegistrationMode;
  prizes: Prize[];
  rules: string | null;
  capacity: CapacityInfo;
  event: {
    id: string;
    name: string;
    date: string;
    startTime: string;
    endTime: string | null;
    location: string | null;
    allowMultipleTournaments: boolean;
  } | null;
}

export interface PublicRegisterResult {
  status: PlayerStatus;
  waitlistPosition: number | null;
  name: string;
  tournament: string;
  warnings: string[];
}

export interface TournamentEventListItem {
  id: string;
  name: string;
  date: string;
  startTime: string;
  endTime: string | null;
  location: string | null;
  allowMultipleTournaments: boolean;
  tournaments: { id: string; name: string; status: TournamentStatus }[];
  totalParticipants: number;
}

export interface TournamentEventDetail {
  id: string;
  name: string;
  description: string | null;
  date: string;
  startTime: string;
  endTime: string | null;
  location: string | null;
  coverImageUrl: string | null;
  allowMultipleTournaments: boolean;
  tournaments: {
    id: string;
    slug: string;
    name: string;
    game: string;
    status: TournamentStatus;
    startTime: string;
    endTime: string | null;
    responsible: { id: string; name: string } | null;
    capacity: CapacityInfo;
    progress: Progress;
    podium: { place: number; name: string }[];
  }[];
  totalParticipants: number;
  responsibles: { id: string; name: string }[];
  progress: Progress;
  schedule: {
    id: string;
    tournamentId: string;
    tournament: string;
    stage: string;
    label: string;
    station: string | null;
    scheduledAt: string | null;
    status: MatchStatus;
    participants: string[];
  }[];
  podiums: { tournamentId: string; tournament: string; podium: { place: number; name: string }[] }[];
  conflicts: { participantId: string; code: string; name: string; tournaments: string[]; overlap: boolean }[];
}

export interface TournamentEventPayload {
  name?: string;
  description?: string | null;
  date?: string;
  startTime?: string;
  endTime?: string | null;
  location?: string | null;
  coverImageUrl?: string | null;
  allowMultipleTournaments?: boolean;
  tournamentIds?: string[];
}
