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
];

export function findTemplate(key?: string | null) {
  return TOURNAMENT_TEMPLATES.find((t) => t.key === key) ?? null;
}
