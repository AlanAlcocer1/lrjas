import { Card, CardContent } from '@/components/ui/card';
import type { TournamentMatch, TournamentStage, TournamentView } from '@/types/tournaments';
import { cn } from '@/lib/utils';
import { StandingsTable } from './StandingsTable';
import { MatchCard } from './MatchCard';

type Props = {
  stage: TournamentStage;
  names: Map<string, string>;
  view: Pick<TournamentView, 'trackStats' | 'scoring' | 'tournament'>;
  onSelect?: (m: TournamentMatch) => void;
  showMatches?: boolean;
  size?: 'default' | 'lg';
};

/** Cuadros de grupos por puntos (varios jugadores simultáneos) o liga 1 vs 1. */
export function GroupsView({ stage, names, view, onSelect, showMatches = true, size }: Props) {
  const q = stage.isLast ? 0 : (stage.config.qualifiersPerGroup ?? 0);
  return (
    <div className={cn('grid gap-4', stage.groups.length > 1 && 'lg:grid-cols-2')}>
      {stage.groups.map((g) => {
        const matches = stage.matches.filter((m) => m.groupId === g.id);
        return (
          <Card key={g.id}>
            <CardContent className="p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h4 className={cn('font-semibold', size === 'lg' ? 'text-2xl' : 'text-base')}>{g.name}</h4>
                {q ? (
                  <span className="text-xs text-muted-foreground">
                    Clasifican {q} de {g.members.length}
                  </span>
                ) : null}
              </div>
              <StandingsTable
                rows={g.standings}
                names={names}
                view={view}
                stageType={stage.type}
                highlightPodium={stage.isLast ? view.tournament.prizePlaces : undefined}
                carried={stage.type === 'POINTS' && stage.config.resetPoints === false}
                size={size}
                caption={`Tabla de ${g.name}`}
              />
              {g.unresolvedTies.length ? (
                <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
                  Empate por resolver:{' '}
                  {g.unresolvedTies.map((t) => t.map((id) => names.get(id)).join(', ')).join(' · ')}
                </p>
              ) : null}
              {showMatches && matches.length ? (
                <div className="grid gap-2 sm:grid-cols-2">
                  {matches.map((m) => (
                    <MatchCard
                      key={m.id}
                      match={m}
                      names={names}
                      view={view}
                      compact
                      onSelect={onSelect}
                      stageType={stage.type}
                    />
                  ))}
                </div>
              ) : null}
            </CardContent>
          </Card>
        );
      })}
    </div>
  );
}
