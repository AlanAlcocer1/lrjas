import type {
  MatchStatus,
  PlayerStatus,
  ScoringMode,
  StageType,
  Tiebreaker,
  TournamentFormat,
  TournamentModality,
  TournamentStatus,
  TournamentView,
} from '@/types/tournaments';

export const STATUS_LABEL: Record<TournamentStatus, string> = {
  DRAFT: 'Borrador',
  REGISTRATION_OPEN: 'Inscripciones abiertas',
  REGISTRATION_CLOSED: 'Inscripciones cerradas',
  PREPARATION: 'En preparación',
  IN_PROGRESS: 'En curso',
  FINISHED: 'Finalizado',
  CANCELLED: 'Cancelado',
};

export const STATUS_VARIANT: Record<
  TournamentStatus,
  'default' | 'secondary' | 'success' | 'destructive' | 'outline' | 'warning'
> = {
  DRAFT: 'outline',
  REGISTRATION_OPEN: 'success',
  REGISTRATION_CLOSED: 'secondary',
  PREPARATION: 'warning',
  IN_PROGRESS: 'default',
  FINISHED: 'secondary',
  CANCELLED: 'destructive',
};

/** Siguientes estados permitidos (espejo de la regla del backend, solo para mostrar botones). */
export const NEXT_STATUS: Record<TournamentStatus, TournamentStatus[]> = {
  DRAFT: ['REGISTRATION_OPEN'],
  REGISTRATION_OPEN: ['REGISTRATION_CLOSED', 'DRAFT'],
  REGISTRATION_CLOSED: ['PREPARATION', 'REGISTRATION_OPEN'],
  PREPARATION: ['IN_PROGRESS'],
  IN_PROGRESS: [],
  FINISHED: [],
  CANCELLED: ['DRAFT'],
};

export const STATUS_ACTION_LABEL: Partial<Record<TournamentStatus, string>> = {
  DRAFT: 'Regresar a borrador',
  REGISTRATION_OPEN: 'Abrir inscripciones',
  REGISTRATION_CLOSED: 'Cerrar inscripciones',
  PREPARATION: 'Pasar a preparación',
  IN_PROGRESS: 'Iniciar torneo',
};

export const FORMAT_LABEL: Record<TournamentFormat, string> = {
  SINGLE_ELIMINATION: 'Eliminación directa',
  DOUBLE_ELIMINATION: 'Doble eliminación',
  ROUND_ROBIN: 'Todos contra todos (Free-for-All / liga)',
  GROUPS_KNOCKOUT: 'Fase de grupos y eliminación directa',
  GROUPS_POINTS: 'Fase de grupos y clasificación por puntos',
  QUALIFIER_SEMIS_FINAL: 'Clasificación, semifinales y final',
  POINTS_LEADERBOARD: 'Clasificación general por puntos',
  CUSTOM: 'Formato personalizado',
};

export const FORMAT_HELP: Record<TournamentFormat, string> = {
  SINGLE_ELIMINATION: 'Llave 1 vs 1: quien pierde queda fuera.',
  DOUBLE_ELIMINATION: 'Llave 1 vs 1 con segunda oportunidad en la llave de perdedores.',
  ROUND_ROBIN: 'Todos juegan contra todos. Con varios jugadores por partida, todos comparten cada partida.',
  GROUPS_KNOCKOUT: 'Grupos y después llave de eliminación con los clasificados.',
  GROUPS_POINTS: 'Grupos por puntos y una gran final por puntos.',
  QUALIFIER_SEMIS_FINAL: 'Grupos de clasificación, semifinales por puntos y gran final.',
  POINTS_LEADERBOARD: 'Una sola tabla general: suman puntos en varias rondas.',
  CUSTOM: 'Arma tus propias etapas.',
};

export const MODALITY_LABEL: Record<TournamentModality, string> = {
  INDIVIDUAL: 'Individual',
  PAIRS: 'Parejas',
  TEAMS: 'Equipos',
};

export const STAGE_TYPE_LABEL: Record<StageType, string> = {
  POINTS: 'Grupos por puntos',
  ROUND_ROBIN: 'Todos contra todos 1 vs 1',
  SINGLE_ELIM: 'Eliminación directa',
  DOUBLE_ELIM: 'Doble eliminación',
};

export const SCORING_LABEL: Record<ScoringMode, string> = {
  POSITION_TABLE: 'Puntos por posición (tabla)',
  KILLS: 'Suma de bajas',
  RAW_POINTS: 'Puntos que da el juego',
  WIN_LOSS: 'Marcador (ganar / empatar / perder)',
};

export const TIEBREAKER_LABEL: Record<Tiebreaker, string> = {
  KILLS: 'Más bajas',
  FEWEST_DEATHS: 'Menos muertes',
  ASSISTS: 'Más asistencias',
  WINS: 'Más partidas ganadas (1.er lugar)',
  BEST_POSITION: 'Mejor posición obtenida',
  HEAD_TO_HEAD: 'Enfrentamiento directo',
  SCORE_DIFF: 'Diferencia de marcador',
  SCORE_FOR: 'Más puntos a favor',
  PREVIOUS_STAGE: 'Mejor posición en la etapa anterior',
  TIEBREAKER_MATCH: 'Partida de desempate',
};

export const PLAYER_STATUS_LABEL: Record<PlayerStatus, string> = {
  REGISTERED: 'Inscrito',
  WAITLIST: 'Lista de espera',
  CHECKED_IN: 'Asistencia confirmada',
  WITHDRAWN: 'Retirado',
};

export const MATCH_STATUS_LABEL: Record<MatchStatus, string> = {
  PENDING: 'Pendiente',
  IN_PROGRESS: 'En curso',
  FINISHED: 'Finalizada',
  CANCELLED: 'Cancelada',
};

export const LOG_ACTION_LABEL: Record<string, string> = {
  created: 'Torneo creado',
  updated: 'Torneo editado',
  duplicated: 'Torneo duplicado',
  status_changed: 'Cambio de estado',
  player_added: 'Participante agregado',
  player_registered_public: 'Inscripción pública',
  team_registered_public: 'Equipo inscrito (público)',
  player_updated: 'Participante editado',
  checked_in: 'Check-in',
  check_in_undone: 'Check-in deshecho',
  player_withdrawn: 'Participante retirado',
  promoted_from_waitlist: 'Subió de lista de espera',
  player_replaced: 'Participante reemplazado',
  entry_renamed: 'Nombre cambiado',
  teams_formed: 'Equipos formados',
  structure_confirmed: 'Estructura confirmada',
  structure_reset: 'Estructura reiniciada',
  result_provisional: 'Resultado provisional',
  result_confirmed: 'Resultado confirmado',
  result_corrected: 'Resultado corregido',
  match_updated: 'Partida actualizada',
  tie_resolved_manual: 'Empate resuelto manualmente',
  tiebreak_match_created: 'Partida de desempate creada',
  stage_generated: 'Siguiente etapa generada',
  tournament_finished: 'Torneo finalizado',
};

/** Código corto del slug: `torneo-halo-reach-2056` → `2056`. */
export function tournamentShortCode(slug: string) {
  const m = slug.match(/-([0-9a-f]{4})$/i);
  return m ? m[1].toLowerCase() : slug;
}

/** Enlace corto de la página pública del torneo: /t/2056 */
export function tournamentPublicPath(slug: string) {
  const code = tournamentShortCode(slug);
  return code === slug ? `/torneos/${slug}` : `/t/${code}`;
}

/** Enlace corto para ver el torneo en vivo (proyección): /v/2056 */
export function tournamentLivePath(slug: string) {
  const code = tournamentShortCode(slug);
  return code === slug ? `/torneos/${slug}/proyeccion` : `/v/${code}`;
}

export function formatMinutes(min: number) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function formatTime(iso: string | null | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleTimeString('es-MX', {
    timeZone: 'America/Mexico_City',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function placeLabel(place: number) {
  return `${place}.º`;
}

export function entryNameMap(view: Pick<TournamentView, 'entries'>) {
  return new Map(view.entries.map((e) => [e.id, e.label || e.name]));
}

/** ¿Qué columnas de estadísticas mostrar? Lo decide la config del torneo, no el componente. */
export function statColumns(view: Pick<TournamentView, 'trackStats' | 'scoring'>, stageType: StageType) {
  if (stageType === 'ROUND_ROBIN') return { kills: false, deaths: false, assists: false, wins: true, diff: true };
  return {
    kills: view.trackStats.kills && view.scoring.mode !== 'KILLS',
    deaths: view.trackStats.deaths,
    assists: view.trackStats.assists,
    wins: view.trackStats.position || view.scoring.mode === 'POSITION_TABLE',
    diff: false,
  };
}

export function capacityLabel(c: { capacity: number | null; used: number; unit: 'players' | 'teams' }) {
  const unit = c.unit === 'teams' ? 'equipos' : 'lugares';
  return c.capacity === null ? `${c.used} inscritos` : `${c.used} / ${c.capacity} ${unit}`;
}

/** Reglamento general del Día de Torneos LRJAS (texto por defecto al crear). */
export const DEFAULT_TOURNAMENT_RULES = `Reglamento general

El propósito de esta actividad es fomentar la sana competitividad, la integración y la convivencia entre los Jóvenes Adultos Solteros y sus amigos, manteniendo un ambiente de respeto y compañerismo.

Todos los participantes deberán cumplir con las siguientes disposiciones:

1. Conducta y respeto
- Respetar las normas y principios de La Iglesia de Jesucristo de los Santos de los Últimos Días durante toda la actividad.
- Mantener una actitud respetuosa hacia los participantes, organizadores y espectadores.
- Evitar el lenguaje ofensivo, las groserías, los insultos, las burlas, las provocaciones y cualquier tipo de agresión física o verbal.
- Demostrar una actitud de compañerismo y deportividad, independientemente de los resultados.

2. Puntualidad y asistencia
- Los participantes deberán presentarse al menos 15 minutos antes del inicio del torneo para confirmar su asistencia y recibir las indicaciones correspondientes.
- Cada participante será responsable de estar presente cuando sea convocado a su partida.
- La ausencia o impuntualidad podrá ocasionar la pérdida de la partida o la descalificación del torneo.

3. Desarrollo de la competencia
- Todos los participantes deberán respetar las modalidades, configuraciones y reglas establecidas para cada videojuego.
- No se permitirá realizar trampas, aprovechar errores del videojuego intencionalmente ni modificar las configuraciones sin autorización.
- Los participantes deberán respetar los turnos, grupos y enfrentamientos asignados por los organizadores.
- En caso de empate o falla técnica, los organizadores determinarán el procedimiento correspondiente, procurando condiciones equitativas.

4. Cuidado de los equipos e instalaciones
- Utilizar responsablemente las consolas, controles, proyectores y demás materiales proporcionados.
- Evitar golpear, lanzar o manipular inadecuadamente los equipos.
- Mantener limpias y ordenadas las instalaciones del LRJAS.

5. Decisiones y aclaraciones
- Las decisiones tomadas por el comité organizador y los matrimonios responsables del LRJAS deberán ser respetadas.
- En caso de inconformidad, el participante involucrado podrá solicitar una revisión de manera respetuosa y directamente con el comité.
- Las aclaraciones relacionadas con resultados, sanciones o decisiones del torneo se atenderán de manera privada entre el participante involucrado y los responsables de la actividad, sin intervención de terceros ajenos a la competencia.
- Una vez revisada la situación, la resolución de los responsables será definitiva.
- No se permitirán confrontaciones, intimidaciones ni discusiones que alteren el desarrollo de la actividad.

6. Sanciones
El incumplimiento del presente reglamento podrá dar lugar a las siguientes medidas, dependiendo de la gravedad de la situación:

- Advertencia verbal.
- Penalización en la partida.
- Pérdida de la partida.
- Descalificación del torneo.

En situaciones graves, los matrimonios responsables y el comité podrán solicitar al participante que se retire de la actividad.

7. Aceptación del reglamento
Al inscribirse y participar en cualquiera de los torneos, los concursantes aceptan conocer y respetar el presente reglamento.

Recordemos que, más allá de ganar o perder, el objetivo principal de esta actividad es disfrutar, fortalecer nuestras amistades y convivir en un ambiente agradable, respetuoso y acorde con los principios del LRJAS.`;
