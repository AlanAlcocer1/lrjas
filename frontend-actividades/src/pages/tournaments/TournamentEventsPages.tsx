import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AlertTriangle, ArrowLeft, CalendarDays, MapPin, Pencil, Plus, Trash2, Trophy, Users } from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type {
  TournamentEventDetail,
  TournamentEventListItem,
  TournamentEventPayload,
  TournamentListItem,
} from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/badge';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { LiveDot, ProgressBar, TournamentStatusBadge } from '@/components/tournaments/TournamentBits';
import { useAuth } from '@/hooks/useAuth';
import { formatDate, getErrorMessage } from '@/lib/utils';
import { MATCH_STATUS_LABEL, capacityLabel, formatTime } from '@/lib/tournaments';

function EventFormDialog({
  open,
  onOpenChange,
  initial,
  onSaved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  initial?: TournamentEventDetail;
  onSaved: (id: string) => void;
}) {
  const [form, setForm] = useState<TournamentEventPayload>({});
  const [tournaments, setTournaments] = useState<TournamentListItem[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setForm(
      initial
        ? {
            name: initial.name,
            description: initial.description,
            date: initial.date.slice(0, 10),
            startTime: initial.startTime,
            endTime: initial.endTime,
            location: initial.location,
            allowMultipleTournaments: initial.allowMultipleTournaments,
            tournamentIds: initial.tournaments.map((t) => t.id),
          }
        : { name: '', date: '', startTime: '19:00', endTime: '22:00', allowMultipleTournaments: true, tournamentIds: [] },
    );
    tournamentsApi
      .list()
      .then(setTournaments)
      .catch(() => setTournaments([]));
  }, [open, initial]);

  const set = <K extends keyof TournamentEventPayload>(k: K, v: TournamentEventPayload[K]) => setForm((f) => ({ ...f, [k]: v }));
  const selectable = tournaments.filter(
    (t) => !['FINISHED', 'CANCELLED'].includes(t.status) && (!t.event || t.event.id === initial?.id),
  );

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...form,
        description: form.description?.trim() || null,
        location: form.location?.trim() || null,
        endTime: form.endTime || null,
      };
      if (initial) {
        await tournamentsApi.updateEvent(initial.id, payload);
        toast.success('Jornada actualizada');
        onSaved(initial.id);
      } else {
        const res = await tournamentsApi.createEvent(payload);
        toast.success('Jornada creada');
        onSaved(res.id);
      }
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{initial ? 'Editar jornada' : 'Nueva jornada de torneos'}</DialogTitle>
        </DialogHeader>
        <form className="space-y-3" onSubmit={submit}>
          <div className="space-y-1.5">
            <Label htmlFor="ev-name">Nombre</Label>
            <Input id="ev-name" value={form.name ?? ''} onChange={(e) => set('name', e.target.value)} placeholder="Día de Torneos LRJAS" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div className="space-y-1.5">
              <Label htmlFor="ev-date">Fecha</Label>
              <Input id="ev-date" type="date" value={form.date ?? ''} onChange={(e) => set('date', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-start">Inicio</Label>
              <Input id="ev-start" type="time" value={form.startTime ?? ''} onChange={(e) => set('startTime', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="ev-end">Fin</Label>
              <Input id="ev-end" type="time" value={form.endTime ?? ''} onChange={(e) => set('endTime', e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-loc">Lugar</Label>
            <Input id="ev-loc" value={form.location ?? ''} onChange={(e) => set('location', e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="ev-desc">Descripción</Label>
            <Textarea id="ev-desc" rows={2} value={form.description ?? ''} onChange={(e) => set('description', e.target.value)} />
          </div>
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={form.allowMultipleTournaments ?? true}
              onCheckedChange={(v) => set('allowMultipleTournaments', v === true)}
            />
            Una persona puede inscribirse en varios torneos de la jornada
          </label>
          <div className="space-y-1.5">
            <Label>Torneos de la jornada</Label>
            {selectable.length === 0 ? (
              <p className="text-xs text-muted-foreground">No hay torneos disponibles para asociar.</p>
            ) : (
              <div className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-border p-2">
                {selectable.map((t) => (
                  <label key={t.id} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={form.tournamentIds?.includes(t.id) ?? false}
                      onCheckedChange={(v) =>
                        set(
                          'tournamentIds',
                          v === true
                            ? [...(form.tournamentIds ?? []), t.id]
                            : (form.tournamentIds ?? []).filter((x) => x !== t.id),
                        )
                      }
                    />
                    <span className="truncate">{t.name}</span>
                    <span className="ml-auto text-xs text-muted-foreground">{t.startTime}</span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="flex justify-end">
            <Button type="submit" disabled={saving || !form.name?.trim() || !form.date || !form.startTime}>
              Guardar
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TournamentEventsPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<TournamentEventListItem[] | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    tournamentsApi
      .listEvents()
      .then(setItems)
      .catch((err) => {
        toast.error(getErrorMessage(err));
        setItems([]);
      });
  }, []);

  const canEdit = hasPermission('tournaments.events');

  return (
    <div className="space-y-5">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/torneos')}>
          <ArrowLeft className="h-4 w-4" /> Torneos
        </Button>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">Jornadas de torneos</h1>
            <p className="text-sm text-muted-foreground">Agrupa varios torneos en un mismo evento</p>
          </div>
          {canEdit ? (
            <Button onClick={() => setOpen(true)}>
              <Plus className="h-4 w-4" /> Nueva jornada
            </Button>
          ) : null}
        </div>
      </div>
      {items === null ? (
        <Skeleton className="h-32" />
      ) : items.length === 0 ? (
        <EmptyState icon={CalendarDays} title="Sin jornadas" description="Crea una jornada para agrupar torneos del mismo día." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {items.map((e) => (
            <Link key={e.id} to={`/app/torneos/jornadas/${e.id}`}>
              <Card className="h-full transition-colors hover:border-primary">
                <CardContent className="p-4 space-y-1.5">
                  <p className="font-semibold">{e.name}</p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" /> {formatDate(e.date)} · {e.startTime}
                    {e.endTime ? `–${e.endTime}` : ''}
                  </p>
                  {e.location ? (
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {e.location}
                    </p>
                  ) : null}
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Trophy className="h-3.5 w-3.5" /> {e.tournaments.map((t) => t.name).join(' · ') || 'Sin torneos'}
                  </p>
                  <p className="text-xs text-muted-foreground flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" /> {e.totalParticipants} inscritos
                  </p>
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      )}
      <EventFormDialog open={open} onOpenChange={setOpen} onSaved={(id) => navigate(`/app/torneos/jornadas/${id}`)} />
    </div>
  );
}

export function TournamentEventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const [ev, setEv] = useState<TournamentEventDetail | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const load = useCallback(() => {
    if (!id) return;
    tournamentsApi
      .getEvent(id)
      .then(setEv)
      .catch((err) => toast.error(getErrorMessage(err)));
  }, [id]);

  useEffect(() => {
    load();
    const poll = setInterval(load, 30000);
    return () => clearInterval(poll);
  }, [load]);

  if (!ev) return <Skeleton className="h-64" />;
  const canEdit = hasPermission('tournaments.events');
  const overlaps = ev.conflicts.filter((c) => c.overlap);

  return (
    <div className="space-y-5">
      <div>
        <Button variant="ghost" size="sm" onClick={() => navigate('/app/torneos/jornadas')}>
          <ArrowLeft className="h-4 w-4" /> Jornadas
        </Button>
        <div className="mt-2 flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold">{ev.name}</h1>
            <p className="text-sm text-muted-foreground">
              {formatDate(ev.date)} · {ev.startTime}
              {ev.endTime ? `–${ev.endTime}` : ''}
              {ev.location ? ` · ${ev.location}` : ''}
            </p>
          </div>
          {canEdit ? (
            <div className="flex gap-2">
              <Button variant="outline" size="sm" onClick={() => setEditOpen(true)}>
                <Pencil className="h-3.5 w-3.5" /> Editar
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setDeleteOpen(true)}>
                <Trash2 className="h-3.5 w-3.5" /> Eliminar
              </Button>
            </div>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Stat label="Torneos" value={ev.tournaments.length} />
        <Stat label="Inscritos" value={ev.totalParticipants} />
        <Stat label="Avance" value={`${ev.progress.percent}%`} />
      </div>
      <ProgressBar percent={ev.progress.percent} label="Avance de la jornada" />
      {ev.responsibles.length ? (
        <p className="text-sm text-muted-foreground">Responsables: {ev.responsibles.map((r) => r.name).join(', ')}</p>
      ) : null}

      {overlaps.length ? (
        <Card className="border-amber-500/40">
          <CardContent className="p-4 space-y-1 text-sm">
            <p className="flex items-center gap-2 font-semibold text-amber-800">
              <AlertTriangle className="h-4 w-4" /> Conflictos de horario
            </p>
            {overlaps.map((c) => (
              <p key={c.participantId}>
                {c.name} (#{c.code}): {c.tournaments.join(' y ')}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Torneos</h2>
        <div className="grid gap-3 md:grid-cols-2">
          {ev.tournaments.map((t) => (
            <Link key={t.id} to={`/app/torneos/${t.id}`}>
              <Card className="h-full transition-colors hover:border-primary">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-semibold">{t.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.game} · {t.startTime}
                        {t.endTime ? `–${t.endTime}` : ''}
                        {t.responsible ? ` · ${t.responsible.name}` : ''}
                      </p>
                    </div>
                    <TournamentStatusBadge status={t.status} />
                  </div>
                  <p className="text-xs text-muted-foreground">{capacityLabel(t.capacity)}</p>
                  {t.progress.total ? <ProgressBar percent={t.progress.percent} label={`Progreso de ${t.name}`} /> : null}
                  {t.podium.length ? (
                    <p className="text-xs">
                      🏆 {t.podium.map((p) => `${p.place}.º ${p.name}`).join(' · ')}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            </Link>
          ))}
        </div>
      </section>

      {ev.podiums.some((p) => p.podium.length) ? (
        <section className="space-y-2">
          <h2 className="text-lg font-semibold">Premiación</h2>
          <div className="grid gap-3 md:grid-cols-2">
            {ev.podiums
              .filter((p) => p.podium.length)
              .map((p) => (
                <Card key={p.tournamentId}>
                  <CardContent className="p-4 text-sm space-y-1">
                    <p className="font-semibold">{p.tournament}</p>
                    {p.podium.map((r) => (
                      <p key={`${r.place}-${r.name}`}>
                        {r.place === 1 ? '🥇' : r.place === 2 ? '🥈' : r.place === 3 ? '🥉' : `${r.place}.º`} {r.name}
                      </p>
                    ))}
                  </CardContent>
                </Card>
              ))}
          </div>
        </section>
      ) : null}

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">Cronograma consolidado</h2>
        {ev.schedule.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aparece cuando los torneos confirman su estructura.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase text-muted-foreground">
                  <th scope="col" className="py-2 pr-3">Hora</th>
                  <th scope="col" className="py-2 pr-3">Torneo</th>
                  <th scope="col" className="py-2 pr-3">Partida</th>
                  <th scope="col" className="py-2 pr-3">Estación</th>
                  <th scope="col" className="py-2">Estado</th>
                </tr>
              </thead>
              <tbody>
                {ev.schedule.map((m) => (
                  <tr key={m.id} className="border-t border-border">
                    <td className="py-2 pr-3 tabular-nums">{formatTime(m.scheduledAt) || '—'}</td>
                    <td className="py-2 pr-3">{m.tournament}</td>
                    <td className="py-2 pr-3">
                      {m.label}
                      <span className="block text-xs text-muted-foreground">{m.participants.join(' · ')}</span>
                    </td>
                    <td className="py-2 pr-3">{m.station ?? '—'}</td>
                    <td className="py-2">
                      <span className="inline-flex items-center gap-1.5">
                        {m.status === 'IN_PROGRESS' ? <LiveDot /> : null}
                        {MATCH_STATUS_LABEL[m.status]}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <EventFormDialog open={editOpen} onOpenChange={setEditOpen} initial={ev} onSaved={load} />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title="¿Eliminar jornada?"
        description="Los torneos no se borran; solo se desvinculan de la jornada."
        onConfirm={async () => {
          try {
            await tournamentsApi.removeEvent(ev.id);
            toast.success('Jornada eliminada');
            navigate('/app/torneos/jornadas');
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="p-4">
        <p className="text-2xl font-bold leading-none">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}
