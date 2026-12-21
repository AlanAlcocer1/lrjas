import { cn } from '@/lib/utils';
import { statColumns } from '@/lib/tournaments';
import type { StageType, StandingRow, TournamentView } from '@/types/tournaments';
import { EntryAvatar } from './TournamentBits';

type Props = {
  rows: StandingRow[];
  names: Map<string, string>;
  view: Pick<TournamentView, 'trackStats' | 'scoring'>;
  stageType: StageType;
  /** Etapa final: resalta podio en lugar de clasificados. */
  highlightPodium?: number;
  carried?: boolean;
  size?: 'default' | 'lg';
  caption?: string;
};

export function StandingsTable({
  rows,
  names,
  view,
  stageType,
  highlightPodium,
  carried,
  size = 'default',
  caption,
}: Props) {
  const cols = statColumns(view, stageType);
  const lg = size === 'lg';
  const pointsLabel = view.scoring.mode === 'KILLS' ? 'Bajas' : 'Pts';
  const medal = ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-900', 'bg-orange-400 text-orange-950'];

  return (
    <div className="overflow-x-auto">
      <table className={cn('w-full text-left', lg ? 'text-lg' : 'text-sm')}>
        {caption ? <caption className="sr-only">{caption}</caption> : null}
        <thead>
          <tr className="text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="py-2 pr-2 w-8">#</th>
            <th scope="col" className="py-2 pr-2">Participante</th>
            {carried ? <th scope="col" className="py-2 px-2 text-right">Prev.</th> : null}
            <th scope="col" className="py-2 px-2 text-right">PJ</th>
            {cols.wins ? <th scope="col" className="py-2 px-2 text-right" title="Partidas ganadas">G</th> : null}
            {stageType === 'ROUND_ROBIN' ? (
              <>
                <th scope="col" className="py-2 px-2 text-right">E</th>
                <th scope="col" className="py-2 px-2 text-right">P</th>
              </>
            ) : null}
            {cols.kills ? <th scope="col" className="py-2 px-2 text-right">Bajas</th> : null}
            {cols.deaths ? <th scope="col" className="py-2 px-2 text-right">Muertes</th> : null}
            {cols.assists ? <th scope="col" className="py-2 px-2 text-right">Asist.</th> : null}
            {cols.diff ? <th scope="col" className="py-2 px-2 text-right">Dif.</th> : null}
            <th scope="col" className="py-2 pl-2 text-right">{pointsLabel}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const name = names.get(r.entryId) ?? '—';
            const podium = highlightPodium && r.rank <= highlightPodium;
            return (
              <tr
                key={r.entryId}
                className={cn(
                  'border-t border-border transition-colors',
                  r.qualified && 'bg-leaf/10',
                  podium && 'bg-amber-50',
                )}
              >
                <td className="py-2 pr-2">
                  <span
                    className={cn(
                      'inline-flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-xs font-semibold',
                      podium && r.rank <= 3 ? medal[r.rank - 1] : 'bg-muted text-muted-foreground',
                      lg && 'h-8 min-w-8 text-sm',
                    )}
                  >
                    {r.rank}
                  </span>
                </td>
                <td className="py-2 pr-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <EntryAvatar name={name} className={lg ? 'h-9 w-9 text-sm' : undefined} />
                    <span className="min-w-0 break-words font-medium">{name}</span>
                    {r.qualified ? (
                      <span className="shrink-0 rounded bg-leaf/20 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-leaf-darker">
                        Clasifica
                      </span>
                    ) : null}
                    {r.tied ? (
                      <span className="shrink-0 rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-700">
                        Empate
                      </span>
                    ) : null}
                  </div>
                </td>
                {carried ? <td className="py-2 px-2 text-right tabular-nums">{r.carriedPoints}</td> : null}
                <td className="py-2 px-2 text-right tabular-nums">{r.played}</td>
                {cols.wins ? <td className="py-2 px-2 text-right tabular-nums">{r.wins}</td> : null}
                {stageType === 'ROUND_ROBIN' ? (
                  <>
                    <td className="py-2 px-2 text-right tabular-nums">{r.draws}</td>
                    <td className="py-2 px-2 text-right tabular-nums">{r.losses}</td>
                  </>
                ) : null}
                {cols.kills ? <td className="py-2 px-2 text-right tabular-nums">{r.kills}</td> : null}
                {cols.deaths ? <td className="py-2 px-2 text-right tabular-nums">{r.deaths}</td> : null}
                {cols.assists ? <td className="py-2 px-2 text-right tabular-nums">{r.assists}</td> : null}
                {cols.diff ? (
                  <td className="py-2 px-2 text-right tabular-nums">{r.scoreFor - r.scoreAgainst}</td>
                ) : null}
                <td className={cn('py-2 pl-2 text-right font-bold tabular-nums', lg && 'text-xl')}>{r.points}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
