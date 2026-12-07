import type {
  ScoringConfig,
  StageConfig,
  StageType,
  Tiebreaker,
  TournamentConfig,
  TournamentFormat,
} from './types';

export const MARIO_KART_POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export const STAGE_TYPES: StageType[] = ['POINTS', 'ROUND_ROBIN', 'SINGLE_ELIM', 'DOUBLE_ELIM'];

export const TIEBREAKERS: Tiebreaker[] = [
  'KILLS',
  'FEWEST_DEATHS',
  'ASSISTS',
  'WINS',
  'BEST_POSITION',
  'HEAD_TO_HEAD',
  'SCORE_DIFF',
  'SCORE_FOR',
  'PREVIOUS_STAGE',
  'TIEBREAKER_MATCH',
];

export const DEFAULT_SCORING: ScoringConfig = {
  mode: 'WIN_LOSS',
  positionPoints: MARIO_KART_POINTS,
  winPoints: 3,
  drawPoints: 1,
  lossPoints: 0,
};

export function defaultConfig(): TournamentConfig {
  return {
    stages: [{ name: 'Eliminación directa', type: 'SINGLE_ELIM', thirdPlaceMatch: true }],
    scoring: { ...DEFAULT_SCORING },
    tiebreakers: ['HEAD_TO_HEAD', 'SCORE_DIFF', 'SCORE_FOR'],
    matchDurationMin: 15,
    gameSettings: {},
    trackStats: { kills: false, deaths: false, assists: false, position: false, score: true },
  };
}

export function nextPowerOfTwo(n: number) {
  let p = 1;
  while (p < n) p *= 2;
  return p;
}

/** Reparte n en g grupos cuyos tamaños difieren a lo más en 1. */
export function balancedSizes(n: number, g: number): number[] {
  if (g <= 0) return [];
  const base = Math.floor(n / g);
  const extra = n % g;
  return Array.from({ length: g }, (_, i) => base + (i < extra ? 1 : 0));
}

/**
 * Plan de etapas por formato. Es solo un punto de partida:
 * el usuario puede editar cada etapa (formato personalizado).
 */
export function presetStages(
  format: TournamentFormat,
  participants: number,
  playersPerMatch: number,
): StageConfig[] {
  const ffa = playersPerMatch > 2;
  const n = Math.max(2, participants);
  switch (format) {
    case 'SINGLE_ELIMINATION':
      return [{ name: 'Eliminación directa', type: 'SINGLE_ELIM', thirdPlaceMatch: true }];
    case 'DOUBLE_ELIMINATION':
      return [{ name: 'Doble eliminación', type: 'DOUBLE_ELIM' }];
    case 'ROUND_ROBIN':
      return ffa
        ? [
            {
              name: 'Todos contra todos',
              type: 'POINTS',
              groupCount: 1,
              roundsPerGroup: 3,
              resetPoints: true,
            },
          ]
        : [{ name: 'Todos contra todos', type: 'ROUND_ROBIN', groupCount: 1, legs: 1 }];
    case 'GROUPS_KNOCKOUT': {
      const groupCount = Math.max(2, Math.min(4, Math.floor(n / 4)));
      return [
        ffa
          ? {
              name: 'Fase de grupos',
              type: 'POINTS',
              groupCount,
              roundsPerGroup: 2,
              qualifiersPerGroup: 2,
              resetPoints: true,
            }
          : {
              name: 'Fase de grupos',
              type: 'ROUND_ROBIN',
              groupCount,
              qualifiersPerGroup: 2,
              legs: 1,
            },
        { name: 'Eliminación directa', type: 'SINGLE_ELIM', thirdPlaceMatch: true },
      ];
    }
    case 'GROUPS_POINTS': {
      const groupCount = Math.max(2, Math.ceil(n / Math.max(playersPerMatch, 2)));
      const finalSize = Math.min(Math.max(playersPerMatch, 2), n);
      const q = Math.max(1, Math.floor(finalSize / groupCount));
      return [
        {
          name: 'Fase de grupos',
          type: 'POINTS',
          groupCount,
          roundsPerGroup: 2,
          qualifiersPerGroup: q,
          resetPoints: true,
        },
        { name: 'Gran final', type: 'POINTS', groupCount: 1, roundsPerGroup: 2, resetPoints: true },
      ];
    }
    case 'QUALIFIER_SEMIS_FINAL': {
      const groupCount = Math.max(2, Math.ceil(n / Math.max(playersPerMatch, 2)));
      return [
        {
          name: 'Clasificación',
          type: 'POINTS',
          groupCount,
          roundsPerGroup: 3,
          qualifiersPerGroup: 2,
          resetPoints: true,
        },
        {
          name: 'Semifinales',
          type: 'POINTS',
          groupCount: 2,
          roundsPerGroup: 3,
          qualifiersPerGroup: 2,
          resetPoints: true,
        },
        { name: 'Gran final', type: 'POINTS', groupCount: 1, roundsPerGroup: 3, resetPoints: true },
      ];
    }
    case 'POINTS_LEADERBOARD':
      return [
        {
          name: 'Clasificación general',
          type: 'POINTS',
          groupCount: 1,
          roundsPerGroup: 4,
          resetPoints: true,
        },
      ];
    case 'CUSTOM':
    default:
      return [{ name: 'Etapa 1', type: ffa ? 'POINTS' : 'SINGLE_ELIM', groupCount: 1, roundsPerGroup: 2 }];
  }
}

function int(v: unknown, fallback: number, min = 0, max = 1000) {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

/** Sanea la configuración recibida (JSON del cliente / BD). */
export function normalizeConfig(raw: unknown): TournamentConfig {
  const base = defaultConfig();
  const src = (raw && typeof raw === 'object' ? raw : {}) as Partial<TournamentConfig>;

  const stages: StageConfig[] = Array.isArray(src.stages)
    ? src.stages
        .filter((s): s is StageConfig => !!s && typeof s === 'object')
        .map((s, i) => {
          const type: StageType = STAGE_TYPES.includes(s.type) ? s.type : 'POINTS';
          const stage: StageConfig = {
            name: String(s.name || `Etapa ${i + 1}`).slice(0, 80),
            type,
          };
          if (type === 'POINTS' || type === 'ROUND_ROBIN') {
            stage.groupCount = int(s.groupCount, 1, 1, 64);
            stage.qualifiersPerGroup = int(s.qualifiersPerGroup, 0, 0, 256);
          }
          if (type === 'POINTS') {
            stage.roundsPerGroup = int(s.roundsPerGroup, 1, 1, 50);
            stage.resetPoints = s.resetPoints !== false;
          }
          if (type === 'ROUND_ROBIN') stage.legs = int(s.legs, 1, 1, 2);
          if (type === 'SINGLE_ELIM') stage.thirdPlaceMatch = s.thirdPlaceMatch !== false;
          return stage;
        })
    : base.stages;

  const sc = (src.scoring ?? {}) as Partial<ScoringConfig>;
  const scoring: ScoringConfig = {
    mode: (['POSITION_TABLE', 'KILLS', 'RAW_POINTS', 'WIN_LOSS'] as const).includes(
      sc.mode as ScoringConfig['mode'],
    )
      ? (sc.mode as ScoringConfig['mode'])
      : base.scoring.mode,
    positionPoints: Array.isArray(sc.positionPoints)
      ? sc.positionPoints.map((p) => Number(p) || 0).slice(0, 64)
      : base.scoring.positionPoints,
    winPoints: Number.isFinite(Number(sc.winPoints)) ? Number(sc.winPoints) : base.scoring.winPoints,
    drawPoints: Number.isFinite(Number(sc.drawPoints)) ? Number(sc.drawPoints) : base.scoring.drawPoints,
    lossPoints: Number.isFinite(Number(sc.lossPoints)) ? Number(sc.lossPoints) : base.scoring.lossPoints,
  };

  const tiebreakers = Array.isArray(src.tiebreakers)
    ? Array.from(new Set(src.tiebreakers.filter((t) => TIEBREAKERS.includes(t))))
    : base.tiebreakers;

  const ts = (src.trackStats ?? {}) as Partial<TournamentConfig['trackStats']>;
  return {
    stages: stages.length ? stages : base.stages,
    scoring,
    tiebreakers,
    matchDurationMin: int(src.matchDurationMin, base.matchDurationMin, 1, 600),
    gameSettings:
      src.gameSettings && typeof src.gameSettings === 'object' && !Array.isArray(src.gameSettings)
        ? (src.gameSettings as Record<string, unknown>)
        : {},
    trackStats: {
      kills: !!ts.kills,
      deaths: !!ts.deaths,
      assists: !!ts.assists,
      position: !!ts.position,
      score: ts.score === undefined ? base.trackStats.score : !!ts.score,
    },
  };
}

export interface StagePlan {
  index: number;
  name: string;
  type: StageType;
  inputCount: number;
  groupSizes: number[];
  /** Partidas simultáneas por ronda dentro de un grupo (POINTS). */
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

export interface ValidationInput {
  participants: number;
  playersPerMatch: number;
  stations: number;
  minParticipants?: number;
  prizePlaces?: number;
  config: TournamentConfig;
}

function divisorsInRange(n: number, maxGroupSize: number) {
  const out: number[] = [];
  for (let g = 1; g <= n; g++) {
    if (n % g === 0 && n / g >= 2 && n / g <= maxGroupSize) out.push(g);
  }
  return out;
}

/**
 * Verifica que la configuración sea matemáticamente viable y propone alternativas.
 * No toca BD: se usa en el asistente (vista previa) y antes de generar la estructura.
 */
export function validateConfig(input: ValidationInput): ValidationResult {
  const { config } = input;
  const ppm = Math.max(2, input.playersPerMatch || 2);
  const stations = Math.max(1, input.stations || 1);
  const errors: string[] = [];
  const warnings: string[] = [];
  const suggestions: string[] = [];
  const plan: StagePlan[] = [];
  let n = Math.max(0, Math.floor(input.participants));

  if (n < 2) errors.push('Se necesitan al menos 2 participantes.');
  if (input.minParticipants && n < input.minParticipants) {
    warnings.push(`Hay ${n} participantes y el cupo mínimo es ${input.minParticipants}.`);
  }
  if (!config.stages.length) errors.push('Agrega al menos una etapa.');

  config.stages.forEach((stage, index) => {
    const isLast = index === config.stages.length - 1;
    const label = `${stage.name}:`;
    const p: StagePlan = {
      index,
      name: stage.name,
      type: stage.type,
      inputCount: n,
      groupSizes: [],
      heatsPerRound: 1,
      matches: 0,
      advancing: n,
      estimatedMinutes: 0,
      byes: 0,
    };

    if (n < 2) {
      errors.push(`${label} llegan ${n} participantes; no se puede jugar.`);
      plan.push(p);
      return;
    }

    if (stage.type === 'POINTS' || stage.type === 'ROUND_ROBIN') {
      const g = stage.groupCount ?? 1;
      if (g > Math.floor(n / 2)) {
        errors.push(`${label} ${g} grupos son demasiados para ${n} participantes (mínimo 2 por grupo).`);
      }
      const sizes = balancedSizes(n, Math.min(g, Math.max(1, Math.floor(n / 2))));
      p.groupSizes = sizes;
      const minSize = Math.min(...sizes);
      const maxSize = Math.max(...sizes);

      if (maxSize !== minSize) {
        warnings.push(
          `${label} los grupos quedan desiguales (${sizes.join(', ')}). ` +
            'Se reparten lo más parejo posible.',
        );
        const goodGroups = divisorsInRange(n, stage.type === 'POINTS' ? ppm : n);
        if (goodGroups.length) {
          suggestions.push(
            `${label} con ${n} participantes quedan grupos iguales usando ${goodGroups
              .map((x) => `${x} grupo${x === 1 ? '' : 's'} de ${n / x}`)
              .join(' o ')}.`,
          );
        }
        const lower = Math.floor(n / g) * g;
        const upper = Math.ceil(n / g) * g;
        suggestions.push(
          `${label} para ${g} grupos iguales necesitas ${lower >= 2 * g ? `${lower} o ` : ''}${upper} participantes.`,
        );
      }

      if (stage.type === 'POINTS') {
        const rounds = stage.roundsPerGroup ?? 1;
        const heatsMax = Math.ceil(maxSize / ppm);
        p.heatsPerRound = heatsMax;
        if (heatsMax > 1) {
          warnings.push(
            `${label} grupos de ${maxSize} con ${ppm} jugadores simultáneos: cada ronda se divide en ${heatsMax} partidas.`,
          );
          const fit = Math.ceil(n / ppm);
          if (fit <= Math.floor(n / 2)) {
            suggestions.push(`${label} usa ${fit} grupos para que cada grupo quepa en una sola partida.`);
          }
        }
        p.matches = sizes.reduce((sum, s) => sum + Math.ceil(s / ppm) * rounds, 0);
      } else {
        if (ppm !== 2) {
          errors.push(`${label} "todos contra todos" 1 vs 1 requiere 2 jugadores por partida. Usa una etapa por puntos.`);
        }
        const legs = stage.legs ?? 1;
        p.matches = sizes.reduce((sum, s) => sum + ((s * (s - 1)) / 2) * legs, 0);
      }

      if (isLast) {
        p.advancing = n;
      } else {
        const q = stage.qualifiersPerGroup ?? 0;
        if (q < 1) errors.push(`${label} indica cuántos clasifican por grupo.`);
        if (q >= minSize) {
          errors.push(`${label} clasifican ${q} por grupo pero el grupo más chico tiene ${minSize}.`);
        }
        p.advancing = q * sizes.length;
      }
    } else {
      if (ppm !== 2) {
        errors.push(
          `${label} las llaves de eliminación son solo para enfrentamientos 1 vs 1. ` +
            'Con varios jugadores simultáneos usa grupos y clasificación por puntos.',
        );
      }
      if (!isLast) errors.push(`${label} la eliminación debe ser la última etapa.`);
      const size = nextPowerOfTwo(n);
      p.byes = size - n;
      if (stage.type === 'SINGLE_ELIM') {
        p.matches = n - 1 + (stage.thirdPlaceMatch && n >= 4 ? 1 : 0);
      } else {
        if (n < 4) errors.push(`${label} la doble eliminación requiere al menos 4 participantes.`);
        p.matches = 2 * n - 1;
      }
      if (p.byes > 0) {
        warnings.push(`${label} ${p.byes} pase(s) automático(s) (BYE) para completar una llave de ${size}.`);
        if (n > 2) {
          const down = size / 2;
          suggestions.push(`${label} con ${down} o ${size} participantes la llave queda sin BYE.`);
        }
      }
      p.advancing = n;
    }

    // Duración: partidas repartidas entre estaciones, por bloques de duración fija.
    p.estimatedMinutes = Math.ceil(p.matches / stations) * config.matchDurationMin;
    plan.push(p);
    n = p.advancing;
  });

  const finalists = plan.length ? plan[plan.length - 1].inputCount : 0;
  if (input.prizePlaces && finalists && input.prizePlaces > finalists) {
    warnings.push(`Se premian ${input.prizePlaces} lugares pero solo llegan ${finalists} a la etapa final.`);
  }

  const totalMatches = plan.reduce((s, p) => s + p.matches, 0);
  return {
    ok: errors.length === 0,
    errors,
    warnings,
    suggestions: Array.from(new Set(suggestions)),
    plan,
    totalMatches,
    estimatedMinutes: plan.reduce((s, p) => s + p.estimatedMinutes, 0),
    finalists,
  };
}
