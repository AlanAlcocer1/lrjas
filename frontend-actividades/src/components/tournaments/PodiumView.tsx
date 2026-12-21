import { motion } from 'framer-motion';
import { Trophy } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { Prize, RankingRow } from '@/types/tournaments';
import { EntryAvatar } from './TournamentBits';

const STYLES = [
  { h: 'h-36', bg: 'bg-amber-400', text: 'text-amber-950', label: '1.º' },
  { h: 'h-28', bg: 'bg-slate-300', text: 'text-slate-900', label: '2.º' },
  { h: 'h-20', bg: 'bg-orange-400', text: 'text-orange-950', label: '3.º' },
];

export function PodiumView({
  podium,
  names,
  prizes,
  size = 'default',
}: {
  podium: RankingRow[];
  names: Map<string, string>;
  prizes?: Prize[];
  size?: 'default' | 'lg';
}) {
  if (!podium.length) {
    return (
      <div className="flex flex-col items-center py-10 text-center text-muted-foreground">
        <Trophy className="h-10 w-10 mb-2" />
        <p>El podio se mostrará cuando termine el torneo.</p>
      </div>
    );
  }
  const top = [1, 0, 2]
    .map((i) => podium.filter((r) => r.place === i + 1).map((r) => ({ ...r, style: STYLES[i] })))
    .filter((x) => x.length);
  const rest = podium.filter((r) => r.place > 3);
  const prizeFor = (place: number) => prizes?.find((p) => p.place === place)?.description;
  const lg = size === 'lg';

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-center gap-3 sm:gap-6">
        {top.map((group, gi) => (
          <motion.div
            key={gi}
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 * gi, type: 'spring', damping: 18 }}
            className="flex flex-col items-center"
          >
            {group.map((r) => {
              const name = names.get(r.entryId) ?? '—';
              return (
                <div key={r.entryId} className="flex flex-col items-center mb-2 text-center">
                  <EntryAvatar name={name} className={lg ? 'h-16 w-16 text-xl' : 'h-11 w-11 text-sm'} />
                  <p className={cn('font-semibold mt-1 max-w-[9rem] break-words leading-tight', lg && 'text-2xl max-w-[16rem]')}>
                    {name}
                  </p>
                  {prizeFor(r.place) ? (
                    <p className="text-xs text-muted-foreground max-w-[9rem] truncate">{prizeFor(r.place)}</p>
                  ) : null}
                </div>
              );
            })}
            <div
              className={cn(
                'w-24 sm:w-32 rounded-t-xl flex items-start justify-center pt-2 font-bold text-2xl shadow-inner',
                group[0].style.h,
                group[0].style.bg,
                group[0].style.text,
                lg && 'w-40 sm:w-56 text-4xl',
              )}
            >
              {group[0].style.label}
            </div>
          </motion.div>
        ))}
      </div>
      {rest.length ? (
        <ol className="mx-auto max-w-sm space-y-1">
          {rest.map((r) => (
            <li key={r.entryId} className="flex justify-between rounded-lg bg-muted px-3 py-2 text-sm">
              <span>
                {r.place}.º {names.get(r.entryId)}
              </span>
              <span className="text-muted-foreground">{prizeFor(r.place)}</span>
            </li>
          ))}
        </ol>
      ) : null}
    </div>
  );
}

export function RankingTable({ ranking, names }: { ranking: RankingRow[]; names: Map<string, string> }) {
  if (!ranking.length) return <p className="text-sm text-muted-foreground">Aún no hay clasificación.</p>;
  return (
    <ol className="divide-y divide-border rounded-xl border border-border">
      {ranking.map((r) => {
        const name = names.get(r.entryId) ?? '—';
        return (
          <li key={r.entryId} className="flex items-center gap-3 px-3 py-2 text-sm">
            <span className="w-8 text-right font-semibold tabular-nums">{r.place}.º</span>
            <EntryAvatar name={name} />
            <span className="min-w-0 break-words">{name}</span>
          </li>
        );
      })}
    </ol>
  );
}
