export type StageType = 'POINTS' | 'ROUND_ROBIN' | 'SINGLE_ELIM' | 'DOUBLE_ELIM';

export type TournamentFormat =
  | 'SINGLE_ELIMINATION'
  | 'DOUBLE_ELIMINATION'
  | 'ROUND_ROBIN'
  | 'GROUPS_KNOCKOUT'
  | 'GROUPS_POINTS'
  | 'QUALIFIER_SEMIS_FINAL'
  | 'POINTS_LEADERBOARD'
  | 'CUSTOM';

/**
 * POSITION_TABLE: puntos según la posición (tabla configurable).
 * KILLS: puntos = bajas.
 * RAW_POINTS: se capturan directamente los puntos que da el juego.
 * WIN_LOSS: 1 vs 1 por marcador (ganar / empatar / perder).
 */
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
  /** POINTS / ROUND_ROBIN */
  groupCount?: number;
  /** POINTS: partidas (rondas) que juega cada grupo. */
  roundsPerGroup?: number;
  /** Cuántos avanzan por grupo. Se ignora en la última etapa. */
  qualifiersPerGroup?: number;
  /** POINTS: true = la etapa empieza en cero; false = acumula la etapa anterior. */
  resetPoints?: boolean;
  /** ROUND_ROBIN: 1 = solo ida, 2 = ida y vuelta. */
  legs?: number;
  /** SINGLE_ELIM */
  thirdPlaceMatch?: boolean;
}

export interface ScoringConfig {
  mode: ScoringMode;
  positionPoints: number[];
  winPoints: number;
  drawPoints: number;
  lossPoints: number;
}

export interface TournamentConfig {
  stages: StageConfig[];
  scoring: ScoringConfig;
  tiebreakers: Tiebreaker[];
  matchDurationMin: number;
  /** Ajustes propios del juego (mapas, cc, etc.). Solo informativos para el motor. */
  gameSettings: Record<string, unknown>;
  /** Qué estadísticas se capturan por jugador en cada partida. */
  trackStats: { kills: boolean; deaths: boolean; assists: boolean; position: boolean; score: boolean };
}

/** Resultado de un participante en una partida (ya con puntos calculados). */
export interface SlotResult {
  entryId: string;
  position?: number | null;
  points: number;
  kills?: number | null;
  deaths?: number | null;
  assists?: number | null;
  score?: number | null;
}

export interface MatchResultInput {
  matchId: string;
  isTiebreaker?: boolean;
  slots: SlotResult[];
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
  /** Comparte posición con otros después de aplicar todos los criterios. */
  tied: boolean;
  qualified: boolean;
}
