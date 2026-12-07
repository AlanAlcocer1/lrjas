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
    <div className={cn('projection-theme relative flex h-dvh flex-col overflow-hidden', idle && 'cursor-none')}>
      <Backdrop />

      {view && t ? (
        <header className="relative z-10 flex items-center gap-6 px-8 pt-6">
          <Logo variant="imagotipo" tone="white" className="h-12 shrink-0" alt="LRJAS" />
          <span aria-hidden className="h-14 w-px bg-white/15" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold uppercase tracking-[0.3em] text-[#a9c48a]">
              {t.event?.name ?? 'Torneos LRJAS'}
            </p>
            <h1 className="truncate text-5xl font-black leading-tight tracking-tight projection-text-glow">{t.name}</h1>
            <p className="mt-0.5 flex items-center gap-3 text-lg text-white/60">
              <span className="inline-flex items-center gap-1.5">
                <Gamepad2 className="h-5 w-5" /> {t.game}
              </span>
              {stage && mode === 'live' ? (
                <span className="rounded-full border border-[#84bd31]/40 bg-[#84bd31]/10 px-3 py-0.5 text-sm font-bold text-[#c6f27a]">
                  {stage.name}
                </span>
              ) : null}
              {mode !== 'live' ? <span>{STATUS_LABEL[t.status]}</span> : null}
            </p>
          </div>
          {t.status === 'IN_PROGRESS' ? <LivePill className="text-sm" /> : null}
          {view.progress.total ? <ProgressRing percent={view.progress.percent} /> : null}
          <div className="text-right">
            <p className="text-4xl font-black tabular-nums leading-none">
              {clock.toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: '2-digit', minute: '2-digit' })}
            </p>
            {view.progress.total ? (
              <p className="mt-1 text-sm tabular-nums text-white/50">
                {view.progress.done}/{view.progress.total} partidas
              </p>
            ) : null}
          </div>
          <button
            type="button"
            onClick={toggleFs}
            className={cn(
              'rounded-xl border border-white/15 p-2.5 text-white/70 transition-opacity hover:bg-white/10',
              idle && 'opacity-0',
            )}
            aria-label={fullscreen ? 'Salir de pantalla completa' : 'Pantalla completa (F)'}
          >
            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
        </header>
      ) : null}

      <main className="relative z-10 flex min-h-0 flex-1 flex-col px-8 py-6">
        {mode === 'loading' || mode === 'error' ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
            <Logo variant="imagotipo" tone="white" className="h-16 opacity-80" alt="LRJAS" />
            <p className="text-3xl font-bold text-white/60">{mode === 'error' ? 'Torneo no disponible' : 'Cargando torneo…'}</p>
          </div>
        ) : null}

        {mode === 'pre' && view ? <PreShow view={view} /> : null}
        {mode === 'final' && view ? (
          <div className="flex flex-1 flex-col">
            <h2 className="flex items-center justify-center gap-4 text-6xl font-black tracking-tight projection-text-glow">
              <Trophy className="h-14 w-14 text-amber-300" /> Campeones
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
  const entries = view.entries.filter((e) => e.active).map((e) => e.name);
  const cap = view.capacity;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
      <div className="space-y-4">
        <p className="text-lg font-bold uppercase tracking-[0.4em] text-[#a9c48a]">
          {start.getTime() > Date.now() ? 'Comienza en' : 'Preparando el torneo'}
        </p>
        {start.getTime() > Date.now() ? <Countdown target={start} /> : null}
      </div>
      <div className="w-full max-w-6xl space-y-5">
        <p className="flex items-center justify-center gap-3 text-2xl font-bold">
          <Users className="h-7 w-7 text-[#84bd31]" />
          {entries.length} {entries.length === 1 ? 'inscrito' : 'inscritos'}
          {cap?.capacity ? <span className="text-white/50">de {cap.capacity}</span> : null}
        </p>
        {entries.length ? (
          <EntriesWall names={entries} />
        ) : (
          <p className="text-xl text-white/50">Las inscripciones aparecerán aquí.</p>
        )}
      </div>
      {view.tournament.status === 'REGISTRATION_OPEN' ? (
        <p className="projection-glass rounded-full px-6 py-3 text-xl">
          Inscríbete con tu número de asistencia en{' '}
          <span className="font-black text-[#c6f27a]">{window.location.host}/torneos</span>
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
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_minmax(0,2.3fr)] gap-6">
      <aside className="flex min-h-0 flex-col gap-4">
        {view.pendingTies.length ? (
          <div className="flex items-center gap-3 rounded-2xl border border-amber-400/40 bg-amber-400/10 px-4 py-3 text-amber-200">
            <Scale className="h-6 w-6 shrink-0" />
            <p className="text-lg font-bold">Desempate en {view.pendingTies.map((x) => x.groupName).join(', ')}</p>
          </div>
        ) : null}

        {live.length ? (
          <h2 className="text-sm font-black uppercase tracking-[0.3em] text-white/50">En juego · {live.length}</h2>
        ) : null}
        <div className="flex min-h-0 flex-col gap-4 overflow-hidden">
          <AnimatePresence mode="popLayout">
            {live.slice(0, maxLive).map(({ m, type, context }) => (
              <ProjectionLiveMatch key={m.id} match={m} stageType={type} names={names} context={context} />
            ))}
          </AnimatePresence>
          {live.length > maxLive ? (
            <p className="text-center text-lg text-white/50">+{live.length - maxLive} partidas más en curso</p>
          ) : null}
          {nextUp ? (
            <motion.article
              key={nextUp.m.id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className="projection-glass relative overflow-hidden rounded-2xl p-5"
            >
              <span aria-hidden className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#c6f27a] to-[#4b7914]" />
              <div className="flex items-baseline justify-between gap-3">
                <p className="text-xs font-black uppercase tracking-[0.3em] text-[#a9c48a]">
                  {live.length ? 'A continuación' : 'Próxima partida'}
                </p>
                <p className="text-2xl font-black tabular-nums text-[#c6f27a]">{scheduleLabel(nextUp.m)}</p>
              </div>
              <p className="mt-1 text-2xl font-black">
                {nextUp.context ? <span className="text-white/50">{nextUp.context} · </span> : null}
                {nextUp.m.label}
              </p>
              {nextUp.m.station ? <p className="text-base text-white/60">{nextUp.m.station}</p> : null}
              <p className="mt-3 text-[11px] font-bold uppercase tracking-[0.3em] text-white/40">Llamado a jugar</p>
              <ul className="mt-2 flex flex-wrap gap-2">
                {nextUp.m.slots.map((s) => {
                  const name = s.entryId ? (names.get(s.entryId) ?? '—') : 'Por definir';
                  return (
                    <li key={s.slot} className="inline-flex items-center gap-2 rounded-full bg-white/[0.06] py-1 pl-1 pr-3 text-lg font-semibold">
                      <EntryAvatar name={name} className="h-7 w-7 text-[11px]" />
                      {name}
                    </li>
                  );
                })}
              </ul>
            </motion.article>
          ) : null}
          {!live.length && !nextUp ? (
            <p className="projection-glass rounded-2xl p-6 text-xl text-white/60">
              Esperando resultados para la siguiente etapa…
            </p>
          ) : null}
        </div>
      </aside>

      <section className="min-h-0 overflow-hidden" aria-label="Tablas">
        {bracket ? (
          <div className="projection-glass h-full overflow-hidden rounded-3xl p-5">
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
  const perPage = stage.groups.length > 1 ? 2 : 1;
  const pages = Math.max(1, Math.ceil(stage.groups.length / perPage));
  const [page, setPage] = useState(0);

  useEffect(() => {
    setPage(0);
    if (pages <= 1) return;
    const t = setInterval(() => setPage((p) => (p + 1) % pages), ROTATE_MS);
    return () => clearInterval(t);
  }, [pages, stage.id]);

  const visible = stage.groups.slice(page * perPage, page * perPage + perPage);

  return (
    <div className="flex h-full flex-col gap-3">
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
          className={cn('grid min-h-0 flex-1 gap-5', visible.length > 1 && 'grid-cols-2')}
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
