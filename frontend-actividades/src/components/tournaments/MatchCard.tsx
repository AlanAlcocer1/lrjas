import { Clock, MapPin } from 'lucide-react';
import { cn } from '@/lib/utils';
import { MATCH_STATUS_LABEL, formatTime } from '@/lib/tournaments';
import type { StageType, TournamentMatch, TournamentView } from '@/types/tournaments';
import { LiveDot } from './TournamentBits';

type Props = {
  match: TournamentMatch;
  names: Map<string, string>;
  view: Pick<TournamentView, 'trackStats' | 'scoring'>;
  compact?: boolean;
  onSelect?: (m: TournamentMatch) => void;
  size?: 'default' | 'lg';
  stageType?: StageType;
  context?: string;
};

export function MatchCard({ match, names, view, compact, onSelect, size = 'default', stageType, context }: Props) {
  const live = match.status === 'IN_PROGRESS';
  const confirmed = match.resultStatus === 'CONFIRMED';
  const hasResults = match.resultStatus !== 'NONE';
  const oneVsOne = stageType ? stageType !== 'POINTS' && !match.isTiebreaker : match.slots.length === 2;
  const slots = hasResults && !oneVsOne
    ? [...match.slots].sort((a, b) => (a.position ?? 99) - (b.position ?? 99) || b.points - a.points)
    : match.slots;
  const lg = size === 'lg';

  const body = (
    <div
      className={cn(
        'rounded-xl border bg-card text-card-foreground shadow-sm transition-shadow',
        live ? 'border-red-300 ring-2 ring-red-200' : 'border-border',
        match.isBye && 'opacity-60',
        onSelect && 'hover:shadow-md',
        compact ? 'p-2' : 'p-3',
      )}
    >
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <p className={cn('font-semibold truncate', lg ? 'text-base' : 'text-xs')}>
          {match.isTiebreaker ? '⚖ ' : ''}
          {context ? <span className="text-leaf-darker">{context} · </span> : null}
          {match.label}
        </p>
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase',
            live && 'bg-red-500/10 text-red-600',
            match.status === 'PENDING' && 'bg-muted text-muted-foreground',
            match.status === 'FINISHED' && (confirmed ? 'bg-leaf/15 text-leaf-darker' : 'bg-amber-500/15 text-amber-700'),
            match.status === 'CANCELLED' && 'bg-red-500/10 text-red-600 line-through',
          )}
        >
          {live ? <LiveDot /> : null}
          {match.isBye
            ? 'Pase'
            : match.resultStatus === 'PROVISIONAL'
              ? 'Provisional'
              : MATCH_STATUS_LABEL[match.status]}
        </span>
      </div>
      <ul className="space-y-1">
        {slots.map((s) => {
          const name = s.entryId ? names.get(s.entryId) ?? '—' : s.isBye ? 'BYE' : 'Por definir';
          const winner = match.winnerEntryId && s.entryId === match.winnerEntryId;
          const loser = match.loserEntryId && s.entryId === match.loserEntryId;
          const value = oneVsOne ? s.score : s.points;
          return (
            <li
              key={s.slot}
              className={cn(
                'flex items-center justify-between gap-2 rounded-md px-1.5',
                lg ? 'text-base py-1' : 'text-sm',
                winner && 'bg-leaf/10 font-semibold',
                loser && 'text-muted-foreground',
                !s.entryId && 'italic text-muted-foreground',
              )}
            >
              <span className="flex items-center gap-1.5 min-w-0">
                {hasResults && !oneVsOne && s.position ? (
                  <span className="text-xs text-muted-foreground tabular-nums w-5">{s.position}.</span>
                ) : null}
                <span className="min-w-0 break-words">{name}</span>
              </span>
              {hasResults && s.entryId ? (
                <span className="tabular-nums font-semibold">
                  {value ?? '–'}
                  {!oneVsOne && view.trackStats.deaths && s.deaths !== null ? (
                    <span className="ml-1 text-xs font-normal text-muted-foreground">/{s.deaths}</span>
                  ) : null}
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      {!compact && (match.station || match.scheduledAt) && !match.isBye ? (
        <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {match.scheduledAt ? (
            <span className="inline-flex items-center gap-1">
              <Clock className="h-3 w-3" /> {formatTime(match.scheduledAt)}
            </span>
          ) : null}
          {match.station ? (
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3 w-3" /> {match.station}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );

  if (!onSelect || match.isBye) return body;
  return (
    <button
      type="button"
      onClick={() => onSelect(match)}
      className="block w-full text-left rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-leaf"
      aria-label={`Capturar resultado de ${match.label}`}
    >
      {body}
    </button>
  );
}
