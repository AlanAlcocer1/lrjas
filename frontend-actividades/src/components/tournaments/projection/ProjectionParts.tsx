import { useEffect, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import { Crown, MapPin, Swords } from 'lucide-react';
import { cn } from '@/lib/utils';
import { formatTime, statColumns } from '@/lib/tournaments';
import type {
  Prize,
  RankingRow,
  StageType,
  TournamentGroup,
  TournamentMatch,
  TournamentStage,
  TournamentView,
} from '@/types/tournaments';
import { EntryAvatar } from '../TournamentBits';

export function Backdrop() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="projection-orb absolute -top-1/3 -left-1/4 h-[80vh] w-[80vh] rounded-full bg-[#84bd31]/20 blur-[120px]" />
      <div
        className="projection-orb absolute -bottom-1/3 -right-1/4 h-[70vh] w-[70vh] rounded-full bg-emerald-500/10 blur-[120px]"
        style={{ animationDelay: '-9s' }}
      />
      <div className="projection-grid absolute inset-0" />
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#84bd31]/60 to-transparent" />
    </div>
  );
}

export function ProgressRing({ percent, size = 76 }: { percent: number; size?: number }) {
  const stroke = 7;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const value = Math.max(0, Math.min(100, percent));
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={`Avance ${value}%`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={stroke} />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke="url(#ring-grad)"
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={false}
          animate={{ strokeDashoffset: c - (value / 100) * c }}
          transition={{ duration: 0.8, ease: 'easeOut' }}
        />
        <defs>
          <linearGradient id="ring-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#c6f27a" />
            <stop offset="100%" stopColor="#4b7914" />
          </linearGradient>
        </defs>
      </svg>
      <span className="absolute inset-0 flex items-center justify-center text-lg font-black tabular-nums">{value}%</span>
    </div>
  );
}

export function LivePill({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 rounded-full bg-red-500 px-3 py-1 text-xs font-black uppercase tracking-[0.2em] text-white shadow-[0_0_24px_rgba(239,68,68,0.55)]',
        className,
      )}
    >
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white opacity-75" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-white" />
      </span>
      En vivo
    </span>
  );
}

const RANK_STYLE: Record<number, string> = {
  1: 'bg-gradient-to-br from-amber-200 to-amber-500 text-amber-950 shadow-[0_0_20px_rgba(251,191,36,0.45)]',
  2: 'bg-gradient-to-br from-slate-100 to-slate-400 text-slate-900',
  3: 'bg-gradient-to-br from-orange-200 to-orange-500 text-orange-950',
};

function RankBadge({ rank, tied }: { rank: number; tied?: boolean }) {
  return (
    <span
      className={cn(
        'relative flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-lg font-black tabular-nums',
        RANK_STYLE[rank] ?? 'bg-white/5 text-white/70 ring-1 ring-white/10',
      )}
    >
      {rank}
      {tied ? (
        <span
          className="absolute -right-1.5 -top-1.5 flex h-4 w-4 items-center justify-center rounded-full bg-amber-400 text-[11px] font-black leading-none text-amber-950"
          title="Empate"
        >
          =
        </span>
      ) : null}
    </span>
  );
}

/** Tabla de grupo estilo transmisión: filas animadas al reordenarse y zona de clasificación. */
export function ProjectionStandings({
  group,
  stage,
  view,
  names,
  liveEntryIds,
}: {
  group: TournamentGroup;
  stage: TournamentStage;
  view: TournamentView;
  names: Map<string, string>;
  liveEntryIds: Set<string>;
}) {
  const cols = statColumns(view, stage.type);
  const qualifiers = stage.isLast ? view.tournament.prizePlaces : (stage.config.qualifiersPerGroup ?? 0);
  const carried = stage.type === 'POINTS' && stage.config.resetPoints === false;
  const maxPoints = Math.max(1, ...group.standings.map((r) => r.points));
  const groupMatches = stage.matches.filter((m) => m.groupId === group.id && !m.isBye);
  const played = groupMatches.filter((m) => m.status === 'FINISHED' || m.status === 'CANCELLED').length;

  return (
    <section className="projection-glass flex min-h-0 flex-col rounded-2xl p-3 sm:rounded-3xl sm:p-5" aria-label={`Tabla de ${group.name}`}>
      <header className="mb-2 flex items-end justify-between gap-2 sm:mb-3 sm:gap-3">
        <div className="min-w-0">
          <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#a9c48a] sm:text-xs sm:tracking-[0.25em]">{stage.name}</p>
          <h3 className="truncate text-xl font-black tracking-tight sm:text-3xl">{group.name}</h3>
        </div>
        <div className="text-right text-sm text-white/60">
          <p className="font-semibold tabular-nums">
            {played}/{groupMatches.length} partidas
          </p>
          {qualifiers ? (
            <p className="text-[#c6f27a]">{stage.isLast ? `Top ${qualifiers} premiados` : `Clasifican ${qualifiers}`}</p>
          ) : null}
        </div>
      </header>

      <div
        className="grid grid-cols-[2rem_minmax(0,1fr)_3.25rem] items-center gap-x-2 px-1.5 pb-2 text-[10px] font-bold uppercase tracking-widest text-white/40 sm:grid-cols-[2.5rem_1fr_repeat(var(--cols),3.5rem)_5.5rem] sm:gap-x-3 sm:px-2 sm:text-[11px]"
        style={{ ['--cols' as string]: [cols.wins, cols.kills, cols.deaths, cols.assists, cols.diff].filter(Boolean).length + 1 }}
      >
        <span>#</span>
        <span>Jugador</span>
        <span className="hidden text-center sm:block">PJ</span>
        {cols.wins ? <span className="hidden text-center sm:block">{stage.type === 'ROUND_ROBIN' ? 'G' : '1.º'}</span> : null}
        {cols.kills ? <span className="hidden text-center sm:block">K</span> : null}
        {cols.deaths ? <span className="hidden text-center sm:block">D</span> : null}
        {cols.assists ? <span className="hidden text-center sm:block">A</span> : null}
        {cols.diff ? <span className="hidden text-center sm:block">Dif</span> : null}
        <span className="text-right">Pts</span>
      </div>

      <LayoutGroup>
        <ol className="space-y-1.5">
          {group.standings.map((r, i) => {
            const name = names.get(r.entryId) ?? '—';
            const inZone = qualifiers > 0 && r.rank <= qualifiers;
            const cut = qualifiers > 0 && i === qualifiers - 1 && i < group.standings.length - 1;
            const playing = liveEntryIds.has(r.entryId);
            return (
              <motion.li
                key={r.entryId}
                layout
                transition={{ type: 'spring', stiffness: 380, damping: 32 }}
                className="relative"
              >
                <div
                  className={cn(
                    'relative grid items-center gap-x-2 overflow-hidden rounded-xl px-1.5 py-1.5 sm:gap-x-3 sm:px-2 sm:py-2',
                    'grid-cols-[2rem_minmax(0,1fr)_3.25rem] sm:grid-cols-[2.5rem_1fr_repeat(var(--cols),3.5rem)_5.5rem]',
                    inZone ? 'bg-[#84bd31]/12' : 'bg-white/[0.03]',
                  )}
                  style={{ ['--cols' as string]: [cols.wins, cols.kills, cols.deaths, cols.assists, cols.diff].filter(Boolean).length + 1 }}
                >
                  <motion.span
                    aria-hidden
                    className={cn('absolute inset-y-0 left-0 -z-0', inZone ? 'bg-[#84bd31]/15' : 'bg-white/[0.04]')}
                    initial={false}
                    animate={{ width: `${(r.points / maxPoints) * 100}%` }}
                    transition={{ duration: 0.8, ease: 'easeOut' }}
                  />
                  {inZone ? <span aria-hidden className="absolute inset-y-1 left-0 w-1 rounded-full bg-[#84bd31]" /> : null}
                  <span className="relative">
                    <RankBadge rank={r.rank} tied={r.tied} />
                  </span>
                  <span className="relative flex min-w-0 items-center gap-2 sm:gap-3">
                    <span className="relative shrink-0">
                      <EntryAvatar
                        name={name}
                        className={cn(
                          'h-7 w-7 text-[11px] sm:h-9 sm:w-9 sm:text-sm',
                          playing ? 'ring-2 ring-red-400' : 'ring-2 ring-black/30',
                        )}
                      />
                      {playing ? (
                        <span className="absolute -bottom-0.5 -right-0.5 flex h-3 w-3" title="Jugando ahora">
                          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
                          <span className="relative inline-flex h-3 w-3 rounded-full border-2 border-[#14231a] bg-red-500" />
                        </span>
                      ) : null}
                    </span>
                    <span className="min-w-0 break-words text-sm font-bold leading-tight sm:text-xl">{name}</span>
                  </span>
                  <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">{r.played}</span>
                  {cols.wins ? (
                    <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">{r.wins}</span>
                  ) : null}
                  {cols.kills ? (
                    <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">{r.kills}</span>
                  ) : null}
                  {cols.deaths ? (
                    <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">{r.deaths}</span>
                  ) : null}
                  {cols.assists ? (
                    <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">{r.assists}</span>
                  ) : null}
                  {cols.diff ? (
                    <span className="relative hidden text-center text-lg tabular-nums text-white/70 sm:block">
                      {r.scoreFor - r.scoreAgainst > 0 ? '+' : ''}
                      {r.scoreFor - r.scoreAgainst}
                    </span>
                  ) : null}
                  <span className="relative text-right">
                    <motion.span
                      key={r.points}
                      initial={{ scale: 1.35, color: '#c6f27a' }}
                      animate={{ scale: 1, color: '#ffffff' }}
                      transition={{ duration: 0.6 }}
                      className="inline-block text-xl font-black tabular-nums sm:text-3xl"
                    >
                      {r.points}
                    </motion.span>
                    {carried && r.carriedPoints ? (
                      <span className="hidden text-[10px] text-white/40 sm:block">incl. {r.carriedPoints} previos</span>
                    ) : null}
                  </span>
                </div>
                {cut ? (
                  <div className="my-1.5 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.3em] text-[#84bd31]/80">
                    <span className="h-px flex-1 bg-gradient-to-r from-[#84bd31]/70 to-transparent" />
                    Zona de clasificación
                    <span className="h-px flex-1 bg-gradient-to-l from-[#84bd31]/70 to-transparent" />
                  </div>
                ) : null}
              </motion.li>
            );
          })}
        </ol>
      </LayoutGroup>

      {groupMatches.length ? (
        <footer className="mt-auto pt-4">
          <p className="mb-2 text-[11px] font-bold uppercase tracking-[0.25em] text-white/40">Partidas del grupo</p>
          <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-[repeat(var(--n),minmax(0,1fr))]" style={{ ['--n' as string]: Math.min(groupMatches.length, 4) }}>
            {groupMatches.map((m) => {
              const live = m.status === 'IN_PROGRESS';
              const done = m.status === 'FINISHED';
              const winner = done ? m.slots.find((s) => s.position === 1)?.entryId : null;
              return (
                <li
                  key={m.id}
                  className={cn(
                    'rounded-xl px-3 py-2',
                    live && 'bg-red-500/15 ring-1 ring-red-400/50',
                    done && 'bg-[#84bd31]/10 ring-1 ring-[#84bd31]/25',
                    !live && !done && 'bg-white/[0.03] ring-1 ring-white/10',
                    m.status === 'CANCELLED' && 'opacity-50 line-through',
                  )}
                >
                  <p className="flex items-center justify-between gap-2 text-xs font-bold uppercase tracking-widest text-white/50">
                    {m.label}
                    {live ? <span className="text-red-300">● En vivo</span> : done ? <span className="text-[#c6f27a]">✓</span> : null}
                  </p>
                  <p className="mt-0.5 break-words text-base font-semibold leading-tight">
                    {winner ? (
                      <>
                        <Crown className="mr-1 inline h-4 w-4 -translate-y-px text-amber-300" />
                        {names.get(winner)}
                      </>
                    ) : live ? (
                      m.station ?? 'Jugando'
                    ) : (
                      <span className="text-white/40">{formatTime(m.scheduledAt) || 'Pendiente'}</span>
                    )}
                  </p>
                </li>
              );
            })}
          </ol>
        </footer>
      ) : null}
    </section>
  );
}

/** Partida en curso: versus para 1 vs 1, lista ordenada para partidas de varios. */
export function ProjectionLiveMatch({
  match,
  stageType,
  names,
  context,
}: {
  match: TournamentMatch;
  stageType: StageType;
  names: Map<string, string>;
  context?: string;
}) {
  const oneVsOne = stageType !== 'POINTS' && !match.isTiebreaker;
  const players = match.slots.filter((s) => s.entryId);
  const hasResults = match.resultStatus !== 'NONE';

  return (
    <motion.article
      layout
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.96 }}
      className="projection-glass projection-live-ring rounded-2xl p-4"
    >
      <header className="mb-3 flex items-center justify-between gap-2">
        <div className="min-w-0">
          {context ? (
            <p className="truncate text-xs font-bold uppercase tracking-[0.25em] text-[#a9c48a]">{context}</p>
          ) : null}
          <p className="truncate text-lg font-black">{match.isTiebreaker ? '⚖ ' : ''}{match.label}</p>
          {match.station ? (
            <p className="flex items-center gap-1 text-sm text-white/60">
              <MapPin className="h-3.5 w-3.5" /> {match.station}
            </p>
          ) : null}
        </div>
        <LivePill />
      </header>

      {oneVsOne && players.length === 2 ? (
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          {players.map((s, i) => {
            const name = names.get(s.entryId!) ?? '—';
            const side = (
              <div key={s.slot} className={cn('flex min-w-0 flex-col items-center gap-2 text-center', i === 1 && 'order-3')}>
                <EntryAvatar name={name} className="h-14 w-14 text-lg ring-2 ring-white/10" />
                <span className="w-full break-words text-xl font-bold leading-tight">{name}</span>
                {hasResults ? <span className="text-4xl font-black tabular-nums">{s.score ?? 0}</span> : null}
              </div>
            );
            return side;
          })}
          <span className="order-2 flex h-12 w-12 items-center justify-center rounded-full bg-white/5 ring-1 ring-white/10">
            <Swords className="h-5 w-5 text-[#c6f27a]" />
          </span>
        </div>
      ) : (
        <ul className={cn('grid gap-1.5', players.length > 2 && 'grid-cols-2')}>
          {(hasResults
            ? [...players].sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || b.points - a.points)
            : players
          ).map((s) => {
            const name = names.get(s.entryId!) ?? '—';
            return (
              <li key={s.slot} className="flex min-w-0 items-center gap-2 rounded-lg bg-white/[0.04] px-2 py-1.5">
                {hasResults && s.position ? (
                  <span className="w-5 text-center text-lg font-black tabular-nums text-[#c6f27a]">{s.position}</span>
                ) : null}
                <EntryAvatar name={name} className="h-7 w-7 text-[11px]" />
                <span className="min-w-0 flex-1 break-words text-base font-semibold leading-tight">{name}</span>
                {hasResults ? <span className="text-xl font-black tabular-nums">{s.points}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </motion.article>
  );
}

export type TickerItem = { id: string; time: string; label: string; detail: string };

export function Ticker({ items }: { items: TickerItem[] }) {
  if (!items.length) return null;
  const loop = [...items, ...items];
  return (
    <div className="relative flex h-10 items-stretch overflow-hidden border-t border-[#84bd31]/20 bg-black/50 backdrop-blur sm:h-14">
      <div className="z-10 flex shrink-0 items-center bg-[#84bd31] px-3 text-[10px] font-black uppercase tracking-[0.18em] text-[#0b1410] sm:px-5 sm:text-sm sm:tracking-[0.25em]">
        Siguientes
      </div>
      <div className="relative flex-1 overflow-hidden">
        <div className="projection-marquee absolute inset-y-0 left-0 flex w-max items-center">
          {loop.map((it, i) => (
            <span key={`${it.id}-${i}`} className="flex items-center gap-2 px-4 text-sm sm:gap-3 sm:px-8 sm:text-lg">
              <span className="font-black tabular-nums text-[#c6f27a]">{it.time}</span>
              <span className="font-bold">{it.label}</span>
              <span className="text-white/60">{it.detail}</span>
              <span className="text-[#84bd31]/50">◆</span>
            </span>
          ))}
        </div>
        <div className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-black/70 to-transparent sm:w-16" />
        <div className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-black/70 to-transparent sm:w-16" />
      </div>
    </div>
  );
}

export function Countdown({ target }: { target: Date }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const diff = Math.max(0, target.getTime() - now);
  const days = Math.floor(diff / 86_400_000);
  const h = Math.floor((diff % 86_400_000) / 3_600_000);
  const m = Math.floor((diff % 3_600_000) / 60_000);
  const s = Math.floor((diff % 60_000) / 1000);
  if (diff === 0) {
    return <p className="text-4xl font-black text-[#c6f27a] projection-text-glow">¡Estamos por comenzar!</p>;
  }
  const parts: [string, number][] =
    days > 0
      ? [[days === 1 ? 'día' : 'días', days], ['h', h], ['min', m], ['s', s]]
      : h > 0
        ? [['h', h], ['min', m], ['s', s]]
        : [['min', m], ['s', s]];
  return (
    <div className="flex flex-wrap items-end justify-center gap-2 sm:gap-4" aria-live="off">
      {parts.map(([label, v]) => (
        <div
          key={label}
          className={cn(
            'projection-glass rounded-xl px-3 py-3 text-center sm:rounded-2xl sm:px-5 sm:py-4',
            days > 0 ? 'min-w-[4rem] sm:min-w-[7rem]' : 'min-w-[4.75rem] sm:min-w-[8rem]',
          )}
        >
          <span
            className={cn(
              'block font-black tabular-nums leading-none',
              days > 0 ? 'text-3xl sm:text-5xl lg:text-7xl' : 'text-4xl sm:text-6xl lg:text-7xl',
            )}
          >
            {String(v).padStart(2, '0')}
          </span>
          <span className="mt-1 block text-[10px] font-bold uppercase tracking-[0.2em] text-white/50 sm:text-sm sm:tracking-[0.3em]">
            {label}
          </span>
        </div>
      ))}
    </div>
  );
}

export function EntriesWall({ names }: { names: string[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-3">
      <AnimatePresence>
        {names.map((n, i) => (
          <motion.span
            key={n}
            initial={{ opacity: 0, scale: 0.8, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ delay: Math.min(i * 0.03, 0.8) }}
            className="projection-glass inline-flex max-w-full items-center gap-2 rounded-full py-1.5 pl-1.5 pr-3 text-sm font-semibold sm:gap-3 sm:py-2 sm:pl-2 sm:pr-5 sm:text-xl"
          >
            <EntryAvatar name={n} className="h-7 w-7 text-[11px] sm:h-9 sm:w-9 sm:text-sm" />
            <span className="min-w-0 break-words leading-tight">{n}</span>
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}

const PODIUM = [
  { place: 2, height: 'h-[26vh]', grad: 'from-slate-200/90 to-slate-500/80', glow: 'rgba(203,213,225,0.35)', medal: '🥈' },
  { place: 1, height: 'h-[36vh]', grad: 'from-amber-200 to-amber-600', glow: 'rgba(251,191,36,0.55)', medal: '🥇' },
  { place: 3, height: 'h-[19vh]', grad: 'from-orange-200/90 to-orange-600/80', glow: 'rgba(251,146,60,0.35)', medal: '🥉' },
];

export function ProjectionPodium({
  podium,
  names,
  prizes,
}: {
  podium: RankingRow[];
  names: Map<string, string>;
  prizes: Prize[];
}) {
  return (
    <div className="relative flex h-full min-h-[22rem] flex-col items-center justify-end pb-2 sm:min-h-0">
      <div aria-hidden className="pointer-events-none absolute left-1/2 top-0 h-[50vh] w-[90vw] -translate-x-1/2 bg-[radial-gradient(ellipse_at_top,rgba(251,191,36,0.22),transparent_65%)] sm:h-[70vh] sm:w-[60vw]" />
      <div className="relative flex w-full max-w-6xl items-end justify-center gap-2 sm:gap-6">
        {PODIUM.map((p, idx) => {
          const winners = podium.filter((r) => r.place === p.place);
          if (!winners.length) return <div key={p.place} className="flex-1" />;
          const prize = prizes.find((x) => x.place === p.place)?.description;
          return (
            <motion.div
              key={p.place}
              className="flex min-w-0 flex-1 flex-col items-center"
              initial={{ opacity: 0, y: 80 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 + (p.place === 1 ? 0.9 : idx * 0.35), type: 'spring', damping: 16 }}
            >
              {winners.map((w) => {
                const name = names.get(w.entryId) ?? '—';
                return (
                  <div key={w.entryId} className="mb-2 flex w-full flex-col items-center text-center sm:mb-4">
                    {p.place === 1 ? (
                      <motion.div
                        initial={{ rotate: -20, scale: 0 }}
                        animate={{ rotate: 0, scale: 1 }}
                        transition={{ delay: 1.6, type: 'spring' }}
                      >
                        <Crown className="mb-1 h-7 w-7 text-amber-300 drop-shadow-[0_0_18px_rgba(251,191,36,0.8)] sm:h-12 sm:w-12" />
                      </motion.div>
                    ) : null}
                    <EntryAvatar
                      name={name}
                      className={cn(
                        'ring-2 ring-white/15 sm:ring-4',
                        p.place === 1 ? 'h-14 w-14 text-xl sm:h-28 sm:w-28 sm:text-4xl' : 'h-11 w-11 text-base sm:h-20 sm:w-20 sm:text-2xl',
                      )}
                    />
                    <p
                      className={cn(
                        'mt-2 w-full break-words px-0.5 font-black leading-tight sm:mt-3',
                        p.place === 1 ? 'text-base projection-text-glow sm:text-3xl' : 'text-sm sm:text-2xl',
                      )}
                    >
                      {name}
                    </p>
                    {prize ? <p className="mt-0.5 w-full truncate px-0.5 text-[10px] text-white/60 sm:mt-1 sm:text-lg">{prize}</p> : null}
                  </div>
                );
              })}
              <div
                className={cn(
                  'flex w-full flex-col items-center rounded-t-2xl bg-gradient-to-b pt-3 sm:rounded-t-3xl sm:pt-5',
                  p.height,
                  p.grad,
                )}
                style={{ boxShadow: `0 -10px 60px -10px ${p.glow}` }}
              >
                <span className="text-3xl sm:text-6xl">{p.medal}</span>
                <span className="mt-1 text-3xl font-black text-black/70 sm:mt-2 sm:text-6xl">{p.place}</span>
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export function scheduleLabel(m: TournamentMatch) {
  return formatTime(m.scheduledAt) || '—';
}
