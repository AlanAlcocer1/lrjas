import { cn } from '@/lib/utils';
import type { TournamentMatch, TournamentStage, TournamentView } from '@/types/tournaments';
import { MatchCard } from './MatchCard';

type Props = {
  stage: TournamentStage;
  names: Map<string, string>;
  view: Pick<TournamentView, 'trackStats' | 'scoring'>;
  onSelect?: (m: TournamentMatch) => void;
  size?: 'default' | 'lg';
};

function byRound(matches: TournamentMatch[]) {
  const rounds = new Map<number, TournamentMatch[]>();
  for (const m of matches) {
    const list = rounds.get(m.round) ?? [];
    list.push(m);
    rounds.set(m.round, list);
  }
  return [...rounds.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([, list]) => list.sort((a, b) => a.order - b.order));
}

function chunk<T>(arr: T[], n: number) {
  const out: T[][] = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}

/**
 * Llave con líneas de conexión. Cada columna tiene la misma altura y los
 * partidos se reparten con justify-around, así el centro de cada par
 * coincide con el partido al que alimenta en la siguiente ronda.
 */
function ConnectedRounds({
  rounds,
  names,
  view,
  onSelect,
  size,
}: {
  rounds: TournamentMatch[][];
  names: Map<string, string>;
  view: Props['view'];
  onSelect?: Props['onSelect'];
  size?: Props['size'];
}) {
  const firstCount = rounds[0]?.length ?? 1;
  const minHeight = Math.max(1, firstCount) * (size === 'lg' ? 150 : 120);
  return (
    <div className="overflow-x-auto pb-2">
      <div className="flex gap-8 min-w-max" style={{ minHeight }}>
        {rounds.map((matches, ri) => {
          const last = ri === rounds.length - 1;
          return (
            <div key={ri} className="flex flex-col w-56">
              <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-2 text-center">
                {matches[0]?.label.replace(/\s·\s\d+$/, '').replace(/\s\d+$/, '')}
              </p>
              <div className="flex flex-1 flex-col justify-around">
                {chunk(matches, 2).map((pair, pi) => (
                  <div key={pi} className="relative flex flex-1 flex-col justify-around">
                    {pair.map((m) => (
                      <div key={m.id} className="relative py-2">
                        {ri > 0 ? (
                          <span aria-hidden className="absolute top-1/2 -left-4 w-4 border-t-2 border-border" />
                        ) : null}
                        <MatchCard
                          match={m}
                          names={names}
                          view={view}
                          compact
                          onSelect={onSelect}
                          size={size}
                          stageType="SINGLE_ELIM"
                        />
                        {!last ? (
                          <span aria-hidden className="absolute top-1/2 -right-4 w-4 border-t-2 border-border" />
                        ) : null}
                      </div>
                    ))}
                    {!last && pair.length === 2 ? (
                      <span
                        aria-hidden
                        className="absolute -right-4 top-1/4 bottom-1/4 border-r-2 border-border"
                      />
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function BracketView({ stage, names, view, onSelect, size }: Props) {
  const winners = byRound(stage.matches.filter((m) => m.bracket === 'W'));
  const losers = byRound(stage.matches.filter((m) => m.bracket === 'L'));
  const third = stage.matches.find((m) => m.bracket === '3P');
  const grandFinal = stage.matches.find((m) => m.bracket === 'GF');

  return (
    <div className="space-y-6">
      <section aria-label={stage.type === 'DOUBLE_ELIM' ? 'Llave de ganadores' : 'Llave'}>
        {stage.type === 'DOUBLE_ELIM' ? (
          <h4 className="text-sm font-semibold mb-2">Llave de ganadores</h4>
        ) : null}
        <ConnectedRounds rounds={winners} names={names} view={view} onSelect={onSelect} size={size} />
      </section>

      {losers.length ? (
        <section aria-label="Llave de perdedores">
          <h4 className="text-sm font-semibold mb-2">Llave de perdedores</h4>
          <div className="overflow-x-auto pb-2">
            <div className="flex gap-4 min-w-max">
              {losers.map((matches, ri) => (
                <div key={ri} className="w-52 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground text-center">
                    Ronda {ri + 1}
                  </p>
                  {matches.map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      names={names}
                      view={view}
                      compact
                      onSelect={onSelect}
                      size={size}
                      stageType="DOUBLE_ELIM"
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {grandFinal || third ? (
        <div className={cn('grid gap-4', grandFinal && third ? 'sm:grid-cols-2' : '')}>
          {grandFinal ? (
            <section aria-label="Gran final" className="max-w-xs">
              <h4 className="text-sm font-semibold mb-2">🏆 Gran final</h4>
              <MatchCard match={grandFinal} names={names} view={view} onSelect={onSelect} size={size} stageType="DOUBLE_ELIM" />
            </section>
          ) : null}
          {third ? (
            <section aria-label="Tercer lugar" className="max-w-xs">
              <h4 className="text-sm font-semibold mb-2">🥉 Tercer lugar</h4>
              <MatchCard match={third} names={names} view={view} onSelect={onSelect} size={size} stageType="SINGLE_ELIM" />
            </section>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
