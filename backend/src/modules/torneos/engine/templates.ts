import { MARIO_KART_POINTS } from './config';
import type { TournamentConfig, TournamentFormat } from './types';

export type GameSettingField = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select' | 'list' | 'boolean';
  options?: string[];
  help?: string;
};

export interface TournamentTemplate {
  key: string;
  name: string;
  game: string;
  description: string;
  modality: 'INDIVIDUAL' | 'PAIRS' | 'TEAMS';
  teamSize: number;
  /** Solo parejas/equipos: TEAM = se inscriben ya formados. */
  registrationMode?: 'INDIVIDUAL' | 'TEAM';
  format: TournamentFormat;
  minParticipants: number;
  maxParticipants: number;
  playersPerMatch: number;
  stations: number;
  prizePlaces: number;
  prizes: { place: number; description: string }[];
  config: TournamentConfig;
  gameSettingFields: GameSettingField[];
}

export const TOURNAMENT_TEMPLATES: TournamentTemplate[] = [
  {
    key: 'halo-reach',
    name: 'Torneo Halo: Reach',
    game: 'Halo: Reach',
    description:
      'Free-for-All (todos contra todos en cada partida). 2 grupos de 8, clasifican 4 por grupo a una gran final de 8. Gana quien sume más bajas.',
    modality: 'INDIVIDUAL',
    teamSize: 1,
    format: 'GROUPS_POINTS',
    minParticipants: 8,
    maxParticipants: 16,
    playersPerMatch: 8,
    stations: 1,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Primer lugar' },
      { place: 2, description: 'Segundo lugar' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [
        {
          name: 'Fase de grupos',
          type: 'POINTS',
          groupCount: 2,
          roundsPerGroup: 2,
          qualifiersPerGroup: 4,
          resetPoints: true,
        },
        { name: 'Gran final', type: 'POINTS', groupCount: 1, roundsPerGroup: 2, resetPoints: true },
      ],
      scoring: { mode: 'KILLS', positionPoints: [], winPoints: 3, drawPoints: 1, lossPoints: 0 },
      tiebreakers: ['FEWEST_DEATHS', 'ASSISTS', 'TIEBREAKER_MATCH'],
      matchDurationMin: 12,
      gameSettings: {
        gameMode: 'Slayer FFA',
        timeLimitMin: 10,
        killLimit: 25,
        maps: ['Sword Base', 'Powerhouse', 'Countdown', 'Reflection'],
      },
      trackStats: { kills: true, deaths: true, assists: true, position: false, score: false },
    },
    gameSettingFields: [
      { key: 'gameMode', label: 'Modo de juego', type: 'text' },
      { key: 'timeLimitMin', label: 'Límite de tiempo por partida (min)', type: 'number' },
      { key: 'killLimit', label: 'Límite de bajas', type: 'number' },
      { key: 'maps', label: 'Mapas', type: 'list', help: 'Uno por línea' },
    ],
  },
  {
    key: 'mario-kart-8',
    name: 'Torneo Mario Kart 8 Deluxe',
    game: 'Mario Kart 8 Deluxe',
    description:
      '4 grupos de 4 con 3 circuitos por ronda. Clasifican 2 por grupo a 2 semifinales de 4; los 2 mejores de cada semifinal van a la gran final.',
    modality: 'INDIVIDUAL',
    teamSize: 1,
    format: 'QUALIFIER_SEMIS_FINAL',
    minParticipants: 8,
    maxParticipants: 16,
    playersPerMatch: 4,
    stations: 1,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Primer lugar' },
      { place: 2, description: 'Segundo lugar' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [
        {
          name: 'Clasificación',
          type: 'POINTS',
          groupCount: 4,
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
      ],
      scoring: {
        mode: 'POSITION_TABLE',
        positionPoints: MARIO_KART_POINTS,
        winPoints: 3,
        drawPoints: 1,
        lossPoints: 0,
      },
      tiebreakers: ['WINS', 'BEST_POSITION', 'TIEBREAKER_MATCH'],
      matchDurationMin: 5,
      gameSettings: {
        cc: '150cc',
        tracks: [],
        items: 'Normales',
        cpu: 'Sin CPU',
        smartSteering: 'Permitida',
      },
      trackStats: { kills: false, deaths: false, assists: false, position: true, score: false },
    },
    gameSettingFields: [
      { key: 'cc', label: 'Velocidad', type: 'select', options: ['50cc', '100cc', '150cc', '200cc', 'Espejo'] },
      { key: 'tracks', label: 'Circuitos', type: 'list', help: 'Uno por línea' },
      {
        key: 'items',
        label: 'Objetos',
        type: 'select',
        options: ['Normales', 'Frenéticos', 'Solo plátanos', 'Solo caparazones', 'Sin objetos'],
      },
      { key: 'cpu', label: 'Uso de CPU', type: 'select', options: ['Sin CPU', 'Fácil', 'Normal', 'Difícil'] },
      {
        key: 'smartSteering',
        label: 'Conducción asistida',
        type: 'select',
        options: ['Permitida', 'No permitida'],
      },
    ],
  },
  {
    key: 'fifa-mundial',
    name: 'Torneo FIFA · Formato Mundial',
    game: 'EA Sports FC / FIFA',
    description:
      'Formato Mundial de 32 jugadores: 8 grupos de 4, todos contra todos dentro del grupo (victoria 3, empate 1, derrota 0). Clasifican los 2 primeros de cada grupo y los 16 pasan a eliminatorias: octavos, cuartos, semifinales, partido por el tercer lugar y final.',
    modality: 'INDIVIDUAL',
    teamSize: 1,
    format: 'GROUPS_KNOCKOUT',
    minParticipants: 24,
    maxParticipants: 32,
    playersPerMatch: 2,
    stations: 2,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Campeón' },
      { place: 2, description: 'Subcampeón' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [
        {
          name: 'Fase de grupos',
          type: 'ROUND_ROBIN',
          groupCount: 8,
          qualifiersPerGroup: 2,
          legs: 1,
        },
        { name: 'Eliminatorias', type: 'SINGLE_ELIM', thirdPlaceMatch: true },
      ],
      scoring: { mode: 'WIN_LOSS', positionPoints: [], winPoints: 3, drawPoints: 1, lossPoints: 0 },
      tiebreakers: ['SCORE_DIFF', 'SCORE_FOR', 'HEAD_TO_HEAD', 'TIEBREAKER_MATCH'],
      matchDurationMin: 12,
      gameSettings: {
        halfLengthMin: 6,
        difficulty: 'Profesional',
        extraTime: 'Solo en eliminatorias',
        penalties: 'Si persiste el empate en eliminatorias',
      },
      trackStats: { kills: false, deaths: false, assists: false, position: false, score: true },
    },
    gameSettingFields: [
      { key: 'halfLengthMin', label: 'Duración de cada tiempo (min)', type: 'number' },
      {
        key: 'difficulty',
        label: 'Dificultad',
        type: 'select',
        options: ['Principiante', 'Amateur', 'Semiprofesional', 'Profesional', 'Clase mundial', 'Leyenda'],
      },
      { key: 'extraTime', label: 'Tiempo extra', type: 'text' },
      { key: 'penalties', label: 'Penales', type: 'text' },
    ],
  },
  {
    key: 'fifa-eliminatorias-32',
    name: 'Torneo FIFA · Eliminatorias de 32',
    game: 'EA Sports FC / FIFA',
    description:
      '32 jugadores en eliminación directa, sin fase de grupos. Empieza en dieciseisavos de final (16avos) y sigue con octavos, cuartos, semifinales, partido por el tercer lugar y final. En eliminatorias no hay empate: se define con tiempo extra o penales.',
    modality: 'INDIVIDUAL',
    teamSize: 1,
    format: 'SINGLE_ELIMINATION',
    minParticipants: 17,
    maxParticipants: 32,
    playersPerMatch: 2,
    stations: 2,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Campeón' },
      { place: 2, description: 'Subcampeón' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [{ name: 'Eliminatorias', type: 'SINGLE_ELIM', thirdPlaceMatch: true }],
      scoring: { mode: 'WIN_LOSS', positionPoints: [], winPoints: 3, drawPoints: 1, lossPoints: 0 },
      tiebreakers: ['SCORE_DIFF', 'SCORE_FOR', 'HEAD_TO_HEAD', 'TIEBREAKER_MATCH'],
      matchDurationMin: 12,
      gameSettings: {
        halfLengthMin: 6,
        difficulty: 'Profesional',
        extraTime: 'Si hay empate',
        penalties: 'Si persiste el empate',
      },
      trackStats: { kills: false, deaths: false, assists: false, position: false, score: true },
    },
    gameSettingFields: [
      { key: 'halfLengthMin', label: 'Duración de cada tiempo (min)', type: 'number' },
      {
        key: 'difficulty',
        label: 'Dificultad',
        type: 'select',
        options: ['Principiante', 'Amateur', 'Semiprofesional', 'Profesional', 'Clase mundial', 'Leyenda'],
      },
      { key: 'extraTime', label: 'Tiempo extra', type: 'text' },
      { key: 'penalties', label: 'Penales', type: 'text' },
    ],
  },
  {
    key: 'fifa-champions',
    name: 'Torneo FIFA · Formato Champions League',
    game: 'EA Sports FC / FIFA',
    description:
      'Inspirado en la Champions League actual: una fase de liga con una sola tabla y los 8 mejores pasan a eliminatorias (cuartos, semifinales, tercer lugar y final). En esta versión cada jugador enfrenta a todos los demás. No incluye el repechaje de los puestos 9 a 24 ni las eliminatorias a ida y vuelta.',
    modality: 'INDIVIDUAL',
    teamSize: 1,
    format: 'GROUPS_KNOCKOUT',
    minParticipants: 10,
    maxParticipants: 12,
    playersPerMatch: 2,
    stations: 2,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Campeón' },
      { place: 2, description: 'Subcampeón' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [
        {
          name: 'Fase de liga',
          type: 'ROUND_ROBIN',
          groupCount: 1,
          qualifiersPerGroup: 8,
          legs: 1,
        },
        { name: 'Eliminatorias', type: 'SINGLE_ELIM', thirdPlaceMatch: true },
      ],
      scoring: { mode: 'WIN_LOSS', positionPoints: [], winPoints: 3, drawPoints: 1, lossPoints: 0 },
      tiebreakers: ['SCORE_DIFF', 'SCORE_FOR', 'HEAD_TO_HEAD', 'TIEBREAKER_MATCH'],
      matchDurationMin: 12,
      gameSettings: {
        halfLengthMin: 6,
        difficulty: 'Profesional',
        extraTime: 'Solo en eliminatorias',
        penalties: 'Si persiste el empate en eliminatorias',
      },
      trackStats: { kills: false, deaths: false, assists: false, position: false, score: true },
    },
    gameSettingFields: [
      { key: 'halfLengthMin', label: 'Duración de cada tiempo (min)', type: 'number' },
      {
        key: 'difficulty',
        label: 'Dificultad',
        type: 'select',
        options: ['Principiante', 'Amateur', 'Semiprofesional', 'Profesional', 'Clase mundial', 'Leyenda'],
      },
      { key: 'extraTime', label: 'Tiempo extra', type: 'text' },
      { key: 'penalties', label: 'Penales', type: 'text' },
    ],
  },
  {
    key: 'just-dance-parejas',
    name: 'Torneo Just Dance · Parejas',
    game: 'Just Dance',
    description:
      'Por parejas. Cada pareja se inscribe junta con el número de asistencia de ambos. Cada enfrentamiento es de 2 canciones y el puntaje de la pareja es la suma de los puntos de sus 2 integrantes en las 2 canciones. Gana la pareja con más puntos. Eliminación directa hasta la final, con partido por el tercer lugar.',
    modality: 'PAIRS',
    teamSize: 2,
    registrationMode: 'TEAM',
    format: 'SINGLE_ELIMINATION',
    minParticipants: 4,
    maxParticipants: 16,
    playersPerMatch: 2,
    stations: 1,
    prizePlaces: 3,
    prizes: [
      { place: 1, description: 'Primer lugar' },
      { place: 2, description: 'Segundo lugar' },
      { place: 3, description: 'Tercer lugar' },
    ],
    config: {
      stages: [{ name: 'Eliminación directa', type: 'SINGLE_ELIM', thirdPlaceMatch: true }],
      scoring: { mode: 'WIN_LOSS', positionPoints: [], winPoints: 3, drawPoints: 1, lossPoints: 0 },
      tiebreakers: ['SCORE_DIFF', 'SCORE_FOR', 'HEAD_TO_HEAD', 'TIEBREAKER_MATCH'],
      matchDurationMin: 10,
      gameSettings: {
        songsPerMatch: 2,
        mode: 'Duelo por parejas',
        scoring: 'Suma de los puntos de ambos integrantes en las 2 canciones',
        scoreByMember: true,
      },
      trackStats: { kills: false, deaths: false, assists: false, position: false, score: true },
    },
    gameSettingFields: [
      { key: 'songsPerMatch', label: 'Canciones por enfrentamiento', type: 'number' },
      { key: 'mode', label: 'Modo', type: 'text' },
      { key: 'songs', label: 'Canciones', type: 'list', help: 'Una por línea' },
    ],
  },
];

export function findTemplate(key?: string | null) {
  return TOURNAMENT_TEMPLATES.find((t) => t.key === key) ?? null;
}
