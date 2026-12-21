import { cn } from '@/lib/utils';
import { MATCH_STATUS_LABEL, formatTime } from '@/lib/tournaments';
import type { TournamentView } from '@/types/tournaments';
import { LiveDot } from './TournamentBits';

export function ScheduleView({ view, names }: { view: TournamentView; names: Map<string, string> }) {
  const rows = view.stages
    .flatMap((s) => {
      const groups = new Map(s.groups.length > 1 ? s.groups.map((g) => [g.id, g.name] as const) : []);
      return s.matches
        .filter((m) => !m.isBye)
        .map((m) => {
          const group = m.groupId ? groups.get(m.groupId) : undefined;
          return { m, stage: group ? `${s.name} · ${group}` : s.name };
        });
    })
    .sort(
      (a, b) =>
        (a.m.scheduledAt ? new Date(a.m.scheduledAt).getTime() : Infinity) -
        (b.m.scheduledAt ? new Date(b.m.scheduledAt).getTime() : Infinity),
    );
  if (!rows.length) {
    return <p className="text-sm text-muted-foreground">El cronograma aparece al confirmar la estructura.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-xs uppercase tracking-wide text-muted-foreground">
            <th scope="col" className="py-2 pr-3">Hora</th>
            <th scope="col" className="py-2 pr-3">Estación</th>
            <th scope="col" className="py-2 pr-3">Partida</th>
            <th scope="col" className="py-2 pr-3">Participantes</th>
            <th scope="col" className="py-2">Estado</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ m, stage }) => (
            <tr key={m.id} className={cn('border-t border-border', m.status === 'IN_PROGRESS' && 'bg-red-50')}>
              <td className="py-2 pr-3 tabular-nums whitespace-nowrap">{formatTime(m.scheduledAt) || '—'}</td>
              <td className="py-2 pr-3 whitespace-nowrap">{m.station ?? '—'}</td>
              <td className="py-2 pr-3">
                <p className="font-medium">{m.label}</p>
                <p className="text-xs text-muted-foreground">{stage}</p>
              </td>
              <td className="py-2 pr-3 text-muted-foreground">
                {m.slots.map((s) => (s.entryId ? names.get(s.entryId) : s.isBye ? 'BYE' : 'Por definir')).join(' vs ')}
              </td>
              <td className="py-2 whitespace-nowrap">
                <span className="inline-flex items-center gap-1.5">
                  {m.status === 'IN_PROGRESS' ? <LiveDot /> : null}
                  {m.resultStatus === 'PROVISIONAL' ? 'Provisional' : MATCH_STATUS_LABEL[m.status]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
