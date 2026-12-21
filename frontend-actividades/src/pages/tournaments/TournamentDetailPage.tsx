import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  ArrowLeft,
  CalendarDays,
  Copy,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  Gamepad2,
  Link2,
  MapPin,
  MonitorPlay,
  Pencil,
  Swords,
  Trash2,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type { AdvanceInfo, TournamentDetail, TournamentLogEntry, TournamentMatch, TournamentStatus } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { ProgressBar, TournamentStatusBadge } from '@/components/tournaments/TournamentBits';
import { TournamentViews } from '@/components/tournaments/TournamentViews';
import { ParticipantsPanel } from '@/components/tournaments/ParticipantsPanel';
import { StructurePanel } from '@/components/tournaments/StructurePanel';
import { ResultDialog } from '@/components/tournaments/ResultDialog';
import { useAuth } from '@/hooks/useAuth';
import { useTournamentLive } from '@/hooks/useTournamentLive';
import { formatDate, getErrorMessage } from '@/lib/utils';
import {
  FORMAT_LABEL,
  LOG_ACTION_LABEL,
  MODALITY_LABEL,
  NEXT_STATUS,
  SCORING_LABEL,
  STATUS_ACTION_LABEL,
  STATUS_LABEL,
  TIEBREAKER_LABEL,
  capacityLabel,
  entryNameMap,
  tournamentLivePath,
  tournamentPublicPath,
} from '@/lib/tournaments';
import { REPORT_LABEL, exportCsv, exportExcel, exportPdf, type ReportKey } from '@/lib/tournament-export';

export function TournamentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [t, setT] = useState<TournamentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<TournamentMatch | null>(null);
  const [statusTarget, setStatusTarget] = useState<TournamentStatus | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    tournamentsApi
      .get(id)
      .then(setT)
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  useTournamentLive(t?.isPublic && t.tournament.status !== 'DRAFT' ? t.tournament.slug : undefined, load);

  // Mantiene el diálogo de resultados sincronizado con los datos frescos.
  const selectedFresh = useMemo(() => {
    if (!selected || !t) return selected;
    for (const s of t.stages) {
      const m = s.matches.find((x) => x.id === selected.id);
      if (m) return m;
    }
    return selected;
  }, [selected, t]);
  const selectedStageType = t?.stages.find((s) => s.id === selectedFresh?.stageId)?.type;

  const onAdvance = (advance?: AdvanceInfo) => {
    load();
    if (!advance) return;
    if (advance.finished) toast.success('¡Torneo finalizado! Ya puedes ver el podio.');
    else if (advance.nextStage) toast.success(`Se generó la siguiente etapa: ${advance.nextStage}`);
    else if (advance.pendingTies?.length) toast.warning('Hay empates por resolver antes de avanzar.');
  };

  const changeStatus = async () => {
    if (!t || !statusTarget) return;
    try {
      await tournamentsApi.setStatus(t.tournament.id, statusTarget);
      toast.success(`Estado: ${STATUS_LABEL[statusTarget]}`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (loading) {
    return (
      <div className="space-y-3">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-40" />
        <Skeleton className="h-64" />
      </div>
    );
  }
  if (!t) {
    return <p className="text-sm text-muted-foreground">No se encontró el torneo.</p>;
  }

  const info = t.tournament;
  const closed = info.status === 'FINISHED' || info.status === 'CANCELLED';
  const canCapture = t.canManage && hasPermission('tournaments.results') && !closed;
  const names = entryNameMap(t);
  const nextStatuses = NEXT_STATUS[info.status].filter((s) => s !== 'IN_PROGRESS' || !!info.structureConfirmedAt);

  return (
    <div className="space-y-5">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/torneos')}>
          <ArrowLeft className="h-4 w-4" /> Torneos
        </Button>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold">{info.name}</h1>
              <TournamentStatusBadge status={info.status} />
            </div>
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Gamepad2 className="h-4 w-4" /> {info.game}
              </span>
              <span className="flex items-center gap-1">
                <CalendarDays className="h-4 w-4" /> {formatDate(info.startDate)} · {info.startTime}
                {info.endTime ? `–${info.endTime}` : ''}
              </span>
              {info.location ? (
                <span className="flex items-center gap-1">
                  <MapPin className="h-4 w-4" /> {info.location}
                </span>
              ) : null}
              <span className="flex items-center gap-1">
                <Users className="h-4 w-4" /> {capacityLabel(t.capacity)}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {t.isPublic && info.status !== 'DRAFT' ? (
              <>
                <Button variant="outline" size="sm" asChild>
                  <a href={tournamentPublicPath(info.slug)} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-3.5 w-3.5" /> Público
                  </a>
                </Button>
                <Button variant="outline" size="sm" asChild>
                  <a href={tournamentLivePath(info.slug)} target="_blank" rel="noreferrer">
                    <MonitorPlay className="h-3.5 w-3.5" /> Proyección
                  </a>
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={async () => {
                    const url = `${window.location.origin}${tournamentLivePath(info.slug)}`;
                    try {
                      await navigator.clipboard.writeText(url);
                      toast.success(`Enlace en vivo copiado: ${url}`);
                    } catch {
                      toast.message(url);
                    }
                  }}
                >
                  <Link2 className="h-3.5 w-3.5" /> Copiar enlace en vivo
                </Button>
              </>
            ) : null}
            {t.canManage && !closed ? (
              <Button variant="outline" size="sm" asChild>
                <Link to={`/app/torneos/${info.id}/editar`}>
                  <Pencil className="h-3.5 w-3.5" /> Editar
                </Link>
              </Button>
            ) : null}
            {hasPermission('tournaments.create') ? (
              <Button
                variant="outline"
                size="sm"
                onClick={async () => {
                  try {
                    const res = await tournamentsApi.duplicate(info.id);
                    toast.success('Torneo duplicado');
                    navigate(`/app/torneos/${res.id}/editar`);
                  } catch (err) {
                    toast.error(getErrorMessage(err));
                  }
                }}
              >
                <Copy className="h-3.5 w-3.5" /> Duplicar
              </Button>
            ) : null}
          </div>
        </div>
      </div>

      {t.canManage ? (
        <div className="flex flex-wrap gap-2">
          {nextStatuses.map((s) => (
            <Button
              key={s}
              size="sm"
              variant={s === 'DRAFT' || (s === 'REGISTRATION_OPEN' && info.status === 'REGISTRATION_CLOSED') ? 'outline' : 'default'}
              onClick={() => setStatusTarget(s)}
            >
              {STATUS_ACTION_LABEL[s] ?? STATUS_LABEL[s]}
            </Button>
          ))}
          {!closed && hasPermission('tournaments.cancel') ? (
            <Button size="sm" variant="ghost" onClick={() => setStatusTarget('CANCELLED')}>
              <XCircle className="h-3.5 w-3.5" /> Cancelar torneo
            </Button>
          ) : null}
          {info.status === 'DRAFT' || info.status === 'CANCELLED' ? (
            <Button size="sm" variant="ghost" onClick={() => setDeleteOpen(true)}>
              <Trash2 className="h-3.5 w-3.5" /> Eliminar
            </Button>
          ) : null}
        </div>
      ) : null}

      {t.pendingTies.length ? (
        <PendingTies t={t} names={names} canResolve={canCapture} onResolved={onAdvance} />
      ) : null}

      <Tabs defaultValue={info.structureConfirmedAt ? 'play' : 'participants'}>
        <TabsList className="flex-wrap h-auto">
          <TabsTrigger value="summary">Resumen</TabsTrigger>
          <TabsTrigger value="participants">Participantes</TabsTrigger>
          <TabsTrigger value="structure">Estructura</TabsTrigger>
          <TabsTrigger value="play">Partidas y tablas</TabsTrigger>
          <TabsTrigger value="history">Historial</TabsTrigger>
          <TabsTrigger value="export">Exportar</TabsTrigger>
        </TabsList>

        <TabsContent value="summary">
          <SummaryTab t={t} />
        </TabsContent>
        <TabsContent value="participants">
          <ParticipantsPanel t={t} onChange={load} />
        </TabsContent>
        <TabsContent value="structure">
          <StructurePanel t={t} onChange={load} />
        </TabsContent>
        <TabsContent value="play">
          {canCapture && info.structureConfirmedAt ? (
            <p className="mb-2 text-xs text-muted-foreground">Toca una partida para capturar o corregir su resultado.</p>
          ) : null}
          <TournamentViews view={t} onSelectMatch={canCapture ? setSelected : undefined} />
        </TabsContent>
        <TabsContent value="history">
          <HistoryTab id={info.id} />
        </TabsContent>
        <TabsContent value="export">
          <ExportTab id={info.id} />
        </TabsContent>
      </Tabs>

      <ResultDialog
        match={selectedFresh}
        stageType={selectedStageType}
        view={t}
        names={names}
        open={!!selected}
        onOpenChange={(o) => !o && setSelected(null)}
        onSaved={onAdvance}
      />

      <ConfirmDialog
        open={!!statusTarget}
        onOpenChange={(o) => !o && setStatusTarget(null)}
        title={statusTarget === 'CANCELLED' ? '¿Cancelar torneo?' : `¿${STATUS_ACTION_LABEL[statusTarget ?? 'DRAFT'] ?? 'Cambiar estado'}?`}
        description={
          statusTarget === 'CANCELLED'
            ? 'El torneo queda cancelado; los datos se conservan.'
            : statusTarget === 'IN_PROGRESS'
              ? 'El torneo empieza: ya no se podrán reemplazar participantes ni reiniciar la estructura.'
              : `El torneo pasará a "${statusTarget ? STATUS_LABEL[statusTarget] : ''}".`
        }
        confirmLabel={statusTarget === 'CANCELLED' ? 'Cancelar torneo' : 'Continuar'}
        cancelLabel="Volver"
        variant={statusTarget === 'CANCELLED' ? 'destructive' : 'default'}
        onConfirm={changeStatus}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="¿Eliminar torneo?"
        description="Se borra el torneo con sus inscripciones. No se puede deshacer."
        onConfirm={async () => {
          try {
            await tournamentsApi.remove(info.id);
            toast.success('Torneo eliminado');
            navigate('/app/torneos');
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

function PendingTies({
  t,
  names,
  canResolve,
  onResolved,
}: {
  t: TournamentDetail;
  names: Map<string, string>;
  canResolve: boolean;
  onResolved: (a?: AdvanceInfo) => void;
}) {
  const [orders, setOrders] = useState<Record<string, string[]>>({});
  const resolve = async (groupId: string, mode: 'MANUAL' | 'MATCH', entryIds: string[]) => {
    try {
      const res = await tournamentsApi.tiebreak(groupId, { mode, entryIds });
      toast.success(mode === 'MATCH' ? 'Partida de desempate creada' : 'Empate resuelto');
      onResolved(res.advance);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  return (
    <Card className="border-amber-500/40">
      <CardContent className="p-4 space-y-3">
        <p className="flex items-center gap-2 font-semibold text-amber-800">
          <Swords className="h-4 w-4" /> Empates por resolver antes de avanzar
        </p>
        {t.pendingTies.map((tie) => {
          const order = orders[tie.groupId + tie.entryIds.join()] ?? tie.entryIds;
          const key = tie.groupId + tie.entryIds.join();
          const move = (i: number, d: -1 | 1) => {
            const next = [...order];
            const j = i + d;
            if (j < 0 || j >= next.length) return;
            [next[i], next[j]] = [next[j], next[i]];
            setOrders((o) => ({ ...o, [key]: next }));
          };
          return (
            <div key={key} className="rounded-lg border border-border p-3 space-y-2">
              <p className="text-sm font-medium">{tie.groupName}</p>
              <ol className="space-y-1">
                {order.map((id, i) => (
                  <li key={id} className="flex items-center gap-2 text-sm">
                    <span className="w-6 text-muted-foreground">{i + 1}.</span>
                    <span className="flex-1">{names.get(id)}</span>
                    {canResolve ? (
                      <>
                        <Button size="sm" variant="ghost" className="h-7 px-2" disabled={i === 0} onClick={() => move(i, -1)} aria-label={`Subir a ${names.get(id)}`}>
                          ↑
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2" disabled={i === order.length - 1} onClick={() => move(i, 1)} aria-label={`Bajar a ${names.get(id)}`}>
                          ↓
                        </Button>
                      </>
                    ) : null}
                  </li>
                ))}
              </ol>
              {canResolve ? (
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="outline" onClick={() => resolve(tie.groupId, 'MANUAL', order)}>
                    Usar este orden
                  </Button>
                  {t.tiebreakers.includes('TIEBREAKER_MATCH') ? (
                    <Button size="sm" onClick={() => resolve(tie.groupId, 'MATCH', tie.entryIds)}>
                      Crear partida de desempate
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </CardContent>
    </Card>
  );
}

function SummaryTab({ t }: { t: TournamentDetail }) {
  const info = t.tournament;
  const settings = Object.entries(t.gameSettings).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardContent className="p-4 space-y-2 text-sm">
          <h3 className="font-semibold">Detalles</h3>
          {info.description ? <p className="whitespace-pre-line text-muted-foreground">{info.description}</p> : null}
          <Row label="Modalidad" value={`${MODALITY_LABEL[info.modality]}${info.teamSize > 1 ? ` (${info.teamSize})` : ''}`} />
          <Row label="Formato" value={FORMAT_LABEL[info.format]} />
          <Row label="Por partida" value={`${info.playersPerMatch} · ${info.stations} estación(es)`} />
          <Row label="Puntuación" value={SCORING_LABEL[t.scoring.mode]} />
          <Row label="Desempate" value={t.tiebreakers.map((x) => TIEBREAKER_LABEL[x]).join(', ')} />
          <Row label="Responsable" value={t.responsible?.name ?? '—'} />
          {t.organizers.length ? <Row label="Organizadores" value={t.organizers.map((o) => o.name).join(', ')} /> : null}
          {info.event ? <Row label="Jornada" value={info.event.name} /> : null}
          {t.progress.total ? (
            <div className="pt-2 space-y-1">
              <ProgressBar percent={t.progress.percent} label="Progreso del torneo" />
              <p className="text-xs text-muted-foreground">
                {t.progress.done}/{t.progress.total} partidas
              </p>
            </div>
          ) : null}
        </CardContent>
      </Card>
      <div className="space-y-4">
        {info.prizes.length ? (
          <Card>
            <CardContent className="p-4 space-y-1 text-sm">
              <h3 className="flex items-center gap-1.5 font-semibold">
                <Trophy className="h-4 w-4" /> Premios
              </h3>
              {info.prizes.map((p) => (
                <Row key={p.place} label={`${p.place}.º lugar`} value={p.description} />
              ))}
            </CardContent>
          </Card>
        ) : null}
        {settings.length ? (
          <Card>
            <CardContent className="p-4 space-y-1 text-sm">
              <h3 className="font-semibold">Configuración del juego</h3>
              {settings.map(([k, v]) => (
                <Row key={k} label={k} value={Array.isArray(v) ? v.join(', ') : typeof v === 'boolean' ? (v ? 'Sí' : 'No') : String(v)} />
              ))}
            </CardContent>
          </Card>
        ) : null}
        {info.rules ? (
          <Card>
            <CardContent className="p-4 text-sm">
              <h3 className="font-semibold mb-1">Bases del torneo</h3>
              <p className="whitespace-pre-line text-muted-foreground">{info.rules}</p>
            </CardContent>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-32 shrink-0 text-muted-foreground">{label}</span>
      <span>{value}</span>
    </div>
  );
}

function HistoryTab({ id }: { id: string }) {
  const [items, setItems] = useState<TournamentLogEntry[] | null>(null);
  useEffect(() => {
    tournamentsApi
      .history(id)
      .then(setItems)
      .catch((err) => toast.error(getErrorMessage(err)));
  }, [id]);
  if (!items) return <Skeleton className="h-40" />;
  if (!items.length) return <p className="text-sm text-muted-foreground">Sin movimientos.</p>;
  return (
    <ol className="divide-y divide-border rounded-xl border border-border">
      {items.map((h) => (
        <li key={h.id} className="flex flex-wrap gap-x-3 px-3 py-2 text-sm">
          <span className="w-36 shrink-0 tabular-nums text-muted-foreground">
            {new Date(h.createdAt).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' })}
          </span>
          <span className="font-medium">{LOG_ACTION_LABEL[h.action] ?? h.action}</span>
          {h.data && typeof h.data.reason === 'string' ? <span className="text-muted-foreground">· {h.data.reason}</span> : null}
          {h.data && typeof h.data.label === 'string' ? <span className="text-muted-foreground">· {h.data.label}</span> : null}
          <span className="ml-auto text-muted-foreground">{h.participant?.name ?? 'Sistema / público'}</span>
        </li>
      ))}
    </ol>
  );
}

function ExportTab({ id }: { id: string }) {
  const keys = Object.keys(REPORT_LABEL) as ReportKey[];
  const [selected, setSelected] = useState<ReportKey[]>(keys);
  const [busy, setBusy] = useState(false);

  const run = async (kind: 'pdf' | 'xlsx' | 'csv') => {
    setBusy(true);
    try {
      const report = await tournamentsApi.report(id);
      if (kind === 'pdf') await exportPdf(report, selected);
      else if (kind === 'xlsx') await exportExcel(report, selected);
      else selected.forEach((k) => exportCsv(report, k));
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <CardContent className="p-4 space-y-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {keys.map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={selected.includes(k)}
                onCheckedChange={(v) => setSelected((s) => (v === true ? [...s, k] : s.filter((x) => x !== k)))}
              />
              {REPORT_LABEL[k]}
            </label>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => run('pdf')} disabled={busy || !selected.length}>
            <FileText className="h-4 w-4" /> PDF
          </Button>
          <Button variant="secondary" onClick={() => run('xlsx')} disabled={busy || !selected.length}>
            <FileSpreadsheet className="h-4 w-4" /> Excel
          </Button>
          <Button variant="outline" onClick={() => run('csv')} disabled={busy || !selected.length}>
            <Download className="h-4 w-4" /> CSV
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
