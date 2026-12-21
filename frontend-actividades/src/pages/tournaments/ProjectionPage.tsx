import { useCallback, useEffect, useMemo, useState } from 'react';
import { useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Gamepad2, Maximize, Minimize, Scale, Trophy, Users } from 'lucide-react';
import { publicTournamentsApi } from '@/services/tournaments';
import type { TournamentStage, TournamentView } from '@/types/tournaments';
import { Logo } from '@/components/brand/Logo';
import { BracketView } from '@/components/tournaments/BracketView';
import {
  Backdrop,
  Countdown,
  EntriesWall,
  LivePill,
  ProgressRing,
  ProjectionLiveMatch,
  ProjectionPodium,
  ProjectionStandings,
  Ticker,
  scheduleLabel,
  type TickerItem,
} from '@/components/tournaments/projection/ProjectionParts';
import { EntryAvatar } from '@/components/tournaments/TournamentBits';
import { useTournamentLive } from '@/hooks/useTournamentLive';
import { STATUS_LABEL, entryNameMap } from '@/lib/tournaments';
import { cn } from '@/lib/utils';

const ROTATE_MS = 15000;

function startDateOf(view: TournamentView) {
  const t = view.tournament;
  // México centro sin horario de verano (UTC-6).
  return new Date(`${t.startDate.slice(0, 10)}T${t.startTime}:00-06:00`);
}

/** Pantalla para proyector/TV: solo lectura, sin datos personales, se actualiza sola. */
export function ProjectionPage() {
  const { slug } = useParams<{ slug: string }>();
  const [view, setView] = useState<TournamentView | null>(null);
  const [error, setError] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const [idle, setIdle] = useState(false);
  const [clock, setClock] = useState(() => new Date());

  const load = useCallback(() => {
    if (!slug) return;
    publicTournamentsApi
      .get(slug)
      .then((v) => {
        setView(v);
        setError(false);
      })
      .catch(() => setError(true));
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);
  useTournamentLive(slug, load, 10000);

  useEffect(() => {
    const tick = setInterval(() => setClock(new Date()), 10000);
    const onFs = () => setFullscreen(!!document.fullscreenElement);
    let idleTimer = setTimeout(() => setIdle(true), 3000);
    const onMove = () => {
      setIdle(false);
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => setIdle(true), 3000);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'f') toggleFs();
    };
    document.addEventListener('fullscreenchange', onFs);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('keydown', onKey);
    return () => {
      clearInterval(tick);
      clearTimeout(idleTimer);
      document.removeEventListener('fullscreenchange', onFs);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const names = useMemo(() => (view ? entryNameMap(view) : new Map<string, string>()), [view]);
  const generated = view?.stages.filter((s) => s.generated) ?? [];
  const stage = [...generated].reverse().find((s) => !s.complete) ?? generated[generated.length - 1];

  const t = view?.tournament;
  const mode: 'loading' | 'error' | 'pre' | 'live' | 'final' = !view
    ? error
      ? 'error'
      : 'loading'
    : t?.status === 'FINISHED'
      ? 'final'
      : !t?.structureConfirmedAt
        ? 'pre'
        : 'live';

  const ticker: TickerItem[] = useMemo(() => {
    if (!view) return [];
    const byId = new Map(view.stages.flatMap((s) => s.matches.map((m) => [m.id, m] as const)));
    return view.upcomingMatchIds
      .map((id) => byId.get(id))
      .filter((m): m is NonNullable<typeof m> => !!m)
      .slice(0, 8)
      .map((m) => ({
        id: m.id,
        time: scheduleLabel(m),
        label: `${m.label}${m.station ? ` · ${m.station}` : ''}`,
        detail: m.slots.map((s) => (s.entryId ? names.get(s.entryId) : 'Por definir')).join(' · '),
      }));
  }, [view, names]);

  return (
    <div
      className={cn(
        'projection-theme relative flex min-h-dvh flex-col lg:h-dvh lg:min-h-0 lg:overflow-hidden',
        idle && 'cursor-none',
      )}
    >
      <Backdrop />

      {view && t ? (
        <header className="relative z-10 flex flex-wrap items-center gap-3 px-4 pt-4 sm:gap-4 sm:px-6 lg:gap-6 lg:px-8 lg:pt-6">
          <Logo variant="imagotipo" tone="white" className="h-8 shrink-0 sm:h-10 lg:h-12" alt="LRJAS" />
          <span aria-hidden className="hidden h-10 w-px bg-white/15 sm:block lg:h-14" />
          <div className="min-w-0 flex-1 basis-[min(100%,12rem)]">
            <p className="truncate text-[10px] font-bold uppercase tracking-[0.22em] text-[#a9c48a] sm:text-xs lg:text-sm lg:tracking-[0.3em]">
              {t.event?.name ?? 'Torneos LRJAS'}
            </p>
            <h1 className="truncate text-xl font-black leading-tight tracking-tight projection-text-glow sm:text-3xl lg:text-5xl">
              {t.name}
            </h1>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-white/60 sm:text-sm lg:gap-3 lg:text-lg">
              <span className="inline-flex items-center gap-1.5">
                <Gamepad2 className="h-3.5 w-3.5 lg:h-5 lg:w-5" /> {t.game}
              </span>
              {stage && mode === 'live' ? (
                <span className="rounded-full border border-[#84bd31]/40 bg-[#84bd31]/10 px-2 py-0.5 text-[10px] font-bold text-[#c6f27a] sm:text-xs lg:px-3 lg:text-sm">
                  {stage.name}
                </span>
              ) : null}
              {mode !== 'live' ? <span>{STATUS_LABEL[t.status]}</span> : null}
            </p>
          </div>
          <div className="ml-auto flex items-center gap-2 sm:gap-3">
            {t.status === 'IN_PROGRESS' ? <LivePill className="text-[10px] sm:text-xs lg:text-sm" /> : null}
            {view.progress.total ? (
              <span className="hidden sm:inline-flex">
                <ProgressRing percent={view.progress.percent} />
              </span>
            ) : null}
            <div className="text-right">
              <p className="text-lg font-black tabular-nums leading-none sm:text-2xl lg:text-4xl">
                {clock.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' })}
              </p>
              {view.progress.total ? (
                <p className="mt-0.5 text-[10px] tabular-nums text-white/50 sm:text-xs lg:mt-1 lg:text-sm">
                  {view.progress.done}/{view.progress.total} partidas
                </p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={toggleFs}
              className={cn(
                'hidden rounded-xl border border-white/15 p-2 text-white/70 transition-opacity hover:bg-white/10 sm:inline-flex lg:p-2.5',
                idle && 'opacity-0',
              )}
              aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa (F)'}
            >
              {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
            </button>
          </div>
        </header>
      ) : null}

      <main className="relative z-10 flex min-h-0 flex-1 flex-col px-4 py-4 sm:px-6 lg:overflow-hidden lg:px-8 lg:py-6">
        {mode === 'loading' || mode === 'error' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 px-4 text-center">
            <Logo variant="imagotipo" tone="white" className="h-12 opacity-80 sm:h-16" alt="LRJAS" />
            <p className="text-xl font-bold text-white/60 sm:text-3xl">
              {mode === 'error' ? 'Torneo no disponible' : 'Cargando torneo…'}
            </p>
          </div>
        ) : null}

        {mode === 'pre' && view ? <PreShow view={view} /> : null}
        {mode === 'final' && view ? (
          <div className="flex flex-1 flex-col gap-4">
            <h2 className="flex items-center justify-center gap-2 text-3xl font-black tracking-tight projection-text-glow sm:gap-4 sm:text-5xl lg:text-6xl">
              <Trophy className="h-8 w-8 text-amber-300 sm:h-12 sm:w-12 lg:h-14 lg:w-14" /> Campeones
            </h2>
            <div className="min-h-0 flex-1">
              <ProjectionPodium podium={view.podium} names={names} prizes={view.tournament.prizes} />
            </div>
          </div>
        ) : null}
        {mode === 'live' && view && stage ? <LiveShow view={view} stage={stage} names={names} /> : null}
      </main>

      {mode === 'live' ? <Ticker items={ticker} /> : null}
    </div>
  );
}

function toggleFs() {
  if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
  else document.documentElement.requestFullscreen().catch(() => undefined);
}

function PreShow({ view }: { view: TournamentView }) {
  const start = startDateOf(view);
  const entries = view.entries.filter((e) => e.active).map((e) => e.label || e.name);
  const cap = view.capacity;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center sm:gap-8 lg:gap-10">
      <div className="w-full space-y-3 sm:space-y-4">
        <p className="text-xs font-bold uppercase tracking-[0.28em] text-[#a9c48a] sm:text-sm lg:text-lg lg:tracking-[0.4em]">
          {start.getTime() > Date.now() ? 'Comienza en' : 'Preparando el torneo'}
        </p>
        {start.getTime() > Date.now() ? <Countdown target={start} /> : null}
      </div>
      <div className="w-full max-w-6xl space-y-3 sm:space-y-5">
        <p className="flex flex-wrap items-center justify-center gap-2 text-base font-bold sm:gap-3 sm:text-xl lg:text-2xl">
          <Users className="h-5 w-5 text-[#84bd31] sm:h-7 sm:w-7" />
          {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'}
          {cap?.capacity ? <span className="text-white/50">de {cap.capacity}</span> : null}
        </p>
        {entries.length ? (
          <EntriesWall names={entries} />
        ) : (
          <p className="text-sm text-white/50 sm:text-xl">Las inscripciones aparecerán aquí.</p>
        )}
      </div>
      {view.tournament.status === 'REGISTRATION_OPEN' ? (
        <p className="projection-glass max-w-full rounded-2xl px-4 py-3 text-sm leading-snug sm:rounded-full sm:px-6 sm:text-lg lg:text-xl">
          Inscríbete con tu número de asistencia en{' '}
          <span className="break-all font-black text-[#c6f27a]">{window.location.host}/torneos</span>
        </p>
      ) : null}
    </div>
  );
}

function LiveShow({ view, stage, names }: { view: TournamentView; stage: TournamentStage; names: Map<string, string> }) {
  const groupNames = new Map(view.stages.flatMap((s) => s.groups.map((g) => [g.id, g.name] as const)));
  const matches = view.stages.flatMap((s) =>
    s.matches.map((m) => ({ m, type: s.type, context: m.groupId ? groupNames.get(m.groupId) : s.name })),
  );
  const live = matches.filter(({ m }) => view.liveMatchIds.includes(m.id));
  const nextUp = matches.find(({ m }) => view.upcomingMatchIds.find((id) => !view.liveMatchIds.includes(id)) === m.id);
  const maxLive = nextUp ? 2 : 3;
  const liveEntryIds = useMemo(
    () => new Set(live.flatMap(({ m }) => m.slots.map((s) => s.entryId).filter((x): x is string => !!x))),
    [live],
  );
  const bracket = stage.type === 'SINGLE_ELIM' || stage.type === 'DOUBLE_ELIM';

  return (
    <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] lg:gap-6">
      <aside className="flex min-h-0 flex-col gap-3 lg:gap-4">
        {view.pendingTies.length ? (
          <div className="flex items-center gap-2 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-3 py-2.5 text-amber-200 sm:gap-3 sm:px-4 sm:py-3">
            <Scale className="h-5 w-5 shrink-0 sm:h-6 sm:w-6" />
            <p className="text-sm font-bold sm:text-lg">
              Desempate en {view.pendingTies.map((x) => x.groupName).join(', ')}
            </p>
          </div>
        ) : null}

        {live.length ? (
          <h2 className="text-[10px] font-black uppercase tracking-[0.25em] text-white/50 sm:text-sm sm:tracking-[0.3em]">
            En juego · {live.length}
          </h2>
        ) : null}
        <div className="flex min-h-0 flex-col gap-3 overflow-visible lg:gap-4 lg:overflow-hidden">
          <AnimatePresence mode="popLayout">
            {live.slice(0, maxLive).map(({ m, type, context }) => (
              <ProjectionLiveMatch key={m.id} match={m} stageType={type} names={names} context={context} />
            ))}
          </AnimatePresence>
          {live.length > maxLive ? (
            <p className="text-center text-sm text-white/50 sm:text-lg">+{live.length - maxLive} partidas más en curso</p>
          ) : null}
          {nextUp ? (
            <motion.article
              key={nextUp.m.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="projection-glass relative overflow-hidden rounded-2xl p-3 sm:p-5"
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#c6f27a] to-[#4b7914]" />
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-[10px] font-black uppercase tracking-[0.25em] text-[#a9c48a] sm:text-xs sm:tracking-[0.3em]">
                  {live.length ? 'A continuación' : 'Próxima partida'}
                </p>
                <p className="text-lg font-black tabular-nums text-[#c6f27a] sm:text-2xl">{scheduleLabel(nextUp.m)}</p>
              </div>
              <p className="mt-1 text-lg font-black sm:text-2xl">
                {nextUp.context ? <span className="text-white/50">{nextUp.context} · </span> : null}
                {nextUp.m.label}
              </p>
              {nextUp.m.station ? <p className="text-sm text-white/60 sm:text-base">{nextUp.m.station}</p> : null}
              <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.25em] text-white/40 sm:mt-3 sm:text-[11px] sm:tracking-[0.3em]">
                Llamado a jugar
              </p>
              <ul className="mt-2 flex flex-wrap gap-1.5 sm:gap-2">
                {nextUp.m.slots.map((s) => {
                  const name = s.entryId ? (names.get(s.entryId) ?? '—') : 'Por definir';
                  return (
                    <li
                      key={s.slot}
                      className="inline-flex max-w-full items-center gap-2 rounded-full bg-white/[0.06] py-1 pl-1 pr-2.5 text-sm font-semibold sm:pr-3 sm:text-lg"
                    >
                      <EntryAvatar name={name} className="h-6 w-6 text-[10px] sm:h-7 sm:w-7 sm:text-[11px]" />
                      <span className="truncate">{name}</span>
                    </li>
                  );
                })}
              </ul>
            </motion.article>
          ) : null}
          {!live.length && !nextUp ? (
            <p className="projection-glass rounded-2xl p-4 text-sm text-white/60 sm:p-6 sm:text-xl">
              Esperando resultados para la siguiente etapa…
            </p>
          ) : null}
        </div>
      </aside>

      <section className="min-h-[50vh] overflow-x-auto lg:min-h-0 lg:overflow-hidden" aria-label="Tablas">
        {bracket ? (
          <div className="projection-glass h-full min-w-[36rem] overflow-hidden rounded-2xl p-3 sm:rounded-3xl sm:p-5 lg:min-w-0">
            <BracketView stage={stage} names={names} view={view} size="lg" />
          </div>
        ) : (
          <RotatingGroups view={view} stage={stage} names={names} liveEntryIds={liveEntryIds} />
        )}
      </section>
    </div>
  );
}

function RotatingGroups({
  view,
  stage,
  names,
  liveEntryIds,
}: {
  view: TournamentView;
  stage: TournamentStage;
  names: Map<string, string>;
  liveEntryIds: Set<string>;
}) {
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)');
    const sync = () => setWide(mq.matches);
    sync();
    mq.addEventListener('change', sync);
    return () => mq.removeEventListener('change', sync);
  }, []);

  // En celular una tabla a la vez; en pantallas grandes hasta dos.
  const perPage = wide && stage.groups.length > 1 ? 2 : 1;
  const pages = Math.max(1, Math.ceil(stage.groups.length / perPage));
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
    if (pages <= 1) return;
    const t = setInterval(() => setPage((p) => (p + 1) % pages), ROTATE_MS);
    return () => clearInterval(t);
  }, [pages, stage.id, perPage]);

  const visible = stage.groups.slice(page * perPage, page * perPage + perPage);

  return (
    <div className="flex h-full min-h-[20rem] flex-col gap-3">
      {pages > 1 ? (
        <div className="flex items-center gap-2" aria-hidden>
          {Array.from({ length: pages }, (_, i) => (
            <span key={i} className="relative h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
              {i === page ? (
                <motion.span
                  key={`${stage.id}-${page}`}
                  className="absolute inset-y-0 left-0 bg-[#84bd31]"
                  initial={{ width: '0%' }}
                  animate={{ width: '100%' }}
                  transition={{ duration: ROTATE_MS / 1000, ease: 'linear' }}
                />
              ) : i < page ? (
                <span className="absolute inset-0 bg-[#84bd31]/50" />
              ) : null}
            </span>
          ))}
        </div>
      ) : null}
      <AnimatePresence mode="wait">
        <motion.div
          key={`${stage.id}-${page}`}
          className={cn('grid min-h-0 flex-1 gap-3 sm:gap-5', visible.length > 1 && 'grid-cols-2')}
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -40 }}
          transition={{ duration: 0.45 }}
        >
          {visible.map((g) => (
            <ProjectionStandings key={g.id} group={g} stage={stage} view={view} names={names} liveEntryIds={liveEntryIds} />
          ))}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
