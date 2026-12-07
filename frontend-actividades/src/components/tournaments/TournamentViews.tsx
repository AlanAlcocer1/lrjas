import { useMemo, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn } from '@/lib/utils';
import { STAGE_TYPE_LABEL, entryNameMap } from '@/lib/tournaments';
import type { TournamentMatch, TournamentView } from '@/types/tournaments';
import { BracketView } from './BracketView';
import { GroupsView } from './GroupsView';
import { MatchCard } from './MatchCard';
import { PodiumView, RankingTable } from './PodiumView';
import { ScheduleView } from './ScheduleView';

type Props = {
  view: TournamentView;
  onSelectMatch?: (m: TournamentMatch) => void;
};

/**
 * Vistas del torneo según formato: llaves solo para eliminación 1 vs 1,
 * cuadros por puntos para varios jugadores simultáneos.
 */
export function TournamentViews({ view, onSelectMatch }: Props) {
  const names = useMemo(() => entryNameMap(view), [view]);
  const generated = view.stages.filter((s) => s.generated);
  const current = [...generated].reverse().find((s) => !s.complete) ?? generated[generated.length - 1];
  const [stageId, setStageId] = useState<string | null>(null);
  const stage = generated.find((s) => s.id === stageId) ?? current;
  const finished = view.tournament.status === 'FINISHED';

  if (!generated.length) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        La estructura del torneo aún no se ha generado.
      </p>
    );
  }

  const stageMatches = stage?.matches.filter((m) => !m.isBye) ?? [];
  const groupNames = new Map(
    (stage?.groups.length ?? 0) > 1 ? stage!.groups.map((g) => [g.id, g.name] as const) : [],
  );

  return (
    <Tabs defaultValue={finished ? 'podium' : 'structure'}>
      <TabsList>
        <TabsTrigger value="structure">
          {stage && (stage.type === 'SINGLE_ELIM' || stage.type === 'DOUBLE_ELIM') ? 'Llaves' : 'Grupos'}
        </TabsTrigger>
        <TabsTrigger value="matches">Partidas</TabsTrigger>
        <TabsTrigger value="schedule">Cronograma</TabsTrigger>
        <TabsTrigger value="ranking">Clasificación</TabsTrigger>
        <TabsTrigger value="podium">Podio</TabsTrigger>
      </TabsList>

      {generated.length > 1 ? (
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Etapas">
          {generated.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setStageId(s.id)}
              aria-pressed={stage?.id === s.id}
              className={cn(
                'rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                stage?.id === s.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border hover:bg-muted',
              )}
            >
              {s.name}
              {s.complete ? ' ✓' : ''}
            </button>
          ))}
        </div>
      ) : null}

      <TabsContent value="structure">
        {stage ? (
          <div className="space-y-2">
            <p className="text-xs text-muted-foreground">{STAGE_TYPE_LABEL[stage.type]}</p>
            {stage.type === 'SINGLE_ELIM' || stage.type === 'DOUBLE_ELIM' ? (
              <BracketView stage={stage} names={names} view={view} onSelect={onSelectMatch} />
            ) : (
              <GroupsView stage={stage} names={names} view={view} onSelect={onSelectMatch} />
            )}
          </div>
        ) : null}
      </TabsContent>

      <TabsContent value="matches">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {stageMatches.map((m) => (
            <MatchCard
              key={m.id}
              match={m}
              names={names}
              view={view}
              onSelect={onSelectMatch}
              stageType={stage?.type}
              context={m.groupId ? groupNames.get(m.groupId) : undefined}
            />
          ))}
        </div>
      </TabsContent>

      <TabsContent value="schedule">
        <ScheduleView view={view} names={names} />
      </TabsContent>

      <TabsContent value="ranking">
        <RankingTable ranking={view.ranking} names={names} />
      </TabsContent>

      <TabsContent value="podium">
        <PodiumView podium={view.podium} names={names} prizes={view.tournament.prizes} />
      </TabsContent>
    </Tabs>
  );
}
