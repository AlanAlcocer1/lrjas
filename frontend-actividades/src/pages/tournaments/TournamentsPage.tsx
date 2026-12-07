import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CalendarDays,
  Copy,
  ExternalLink,
  Eye,
  Gamepad2,
  MapPin,
  Pencil,
  Plus,
  Trophy,
  Users,
  XCircle,
} from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type { TournamentListItem, TournamentStatus } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/badge';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { ProgressBar, TournamentStatusBadge } from '@/components/tournaments/TournamentBits';
import { useAuth } from '@/hooks/useAuth';
import { formatDate, getErrorMessage } from '@/lib/utils';
import { capacityLabel } from '@/lib/tournaments';

const SECTIONS: { key: string; title: string; statuses: TournamentStatus[] }[] = [
  { key: 'active', title: 'Activos', statuses: ['IN_PROGRESS', 'PREPARATION'] },
  { key: 'upcoming', title: 'Próximos', statuses: ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED'] },
  { key: 'draft', title: 'Borradores', statuses: ['DRAFT'] },
  { key: 'finished', title: 'Finalizados', statuses: ['FINISHED'] },
  { key: 'cancelled', title: 'Cancelados', statuses: ['CANCELLED'] },
];

export function TournamentsPage() {
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [items, setItems] = useState<TournamentListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelTarget, setCancelTarget] = useState<TournamentListItem | null>(null);

  const load = useCallback(() => {
    tournamentsApi
      .list()
      .then(setItems)
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(
    () => ({
      active: items.filter((t) => t.status === 'IN_PROGRESS').length,
      upcoming: items.filter((t) => ['REGISTRATION_OPEN', 'REGISTRATION_CLOSED', 'PREPARATION'].includes(t.status)).length,
      players: items
        .filter((t) => !['FINISHED', 'CANCELLED'].includes(t.status))
        .reduce((s, t) => s + t.capacity.used, 0),
    }),
    [items],
  );

  const duplicate = async (t: TournamentListItem) => {
    try {
      const res = await tournamentsApi.duplicate(t.id);
      toast.success('Torneo duplicado como borrador');
      navigate(`/app/torneos/${res.id}/editar`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const cancel = async () => {
    if (!cancelTarget) return;
    try {
      await tournamentsApi.setStatus(cancelTarget.id, 'CANCELLED');
      toast.success('Torneo cancelado');
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Torneos</h1>
          <p className="text-sm text-muted-foreground">Crea, administra y proyecta torneos</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" asChild>
            <Link to="/app/torneos/jornadas">
              <CalendarDays className="h-4 w-4" />
              Jornadas
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <a href="/torneos" target="_blank" rel="noreferrer">
              <ExternalLink className="h-4 w-4" />
              Página pública
            </a>
          </Button>
          {hasPermission('tournaments.create') ? (
            <Button asChild>
              <Link to="/app/torneos/nuevo">
                <Plus className="h-4 w-4" />
                Nuevo torneo
              </Link>
            </Button>
          ) : null}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        {[
          { label: 'En curso', value: stats.active, icon: Trophy },
          { label: 'Próximos', value: stats.upcoming, icon: CalendarDays },
          { label: 'Inscritos activos', value: stats.players, icon: Users },
        ].map((s) => (
          <Card key={s.label}>
            <CardContent className="p-4 flex items-center gap-3">
              <s.icon className="h-5 w-5 text-leaf-dark shrink-0" />
              <div className="min-w-0">
                <p className="text-2xl font-bold leading-none">{s.value}</p>
                <p className="text-xs text-muted-foreground truncate">{s.label}</p>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      {loading ? (
        <div className="grid gap-3">
          <Skeleton className="h-36" />
          <Skeleton className="h-36" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={Trophy}
          title="Sin torneos"
          description="Crea el primero desde cero o con una plantilla (Halo: Reach, Mario Kart 8 Deluxe)."
          action={
            hasPermission('tournaments.create') ? (
              <Button asChild>
                <Link to="/app/torneos/nuevo">Crear torneo</Link>
              </Button>
            ) : undefined
          }
        />
      ) : (
        SECTIONS.map((section) => {
          const list = items.filter((t) => section.statuses.includes(t.status));
          if (!list.length) return null;
          return (
            <section key={section.key} className="space-y-3" aria-labelledby={`sec-${section.key}`}>
              <h2 id={`sec-${section.key}`} className="text-lg font-semibold">
                {section.title} <span className="text-muted-foreground font-normal">({list.length})</span>
              </h2>
              <div className="grid gap-3 md:grid-cols-2">
                {list.map((t) => (
                  <Card key={t.id} className="overflow-hidden">
                    {t.coverImageUrl ? (
                      <img src={t.coverImageUrl} alt="" className="h-24 w-full object-cover" loading="lazy" />
                    ) : null}
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            to={`/app/torneos/${t.id}`}
                            className="font-semibold hover:underline line-clamp-2"
                          >
                            {t.name}
                          </Link>
                          <p className="text-xs text-muted-foreground flex items-center gap-1">
                            <Gamepad2 className="h-3.5 w-3.5" /> {t.game}
                          </p>
                        </div>
                        <TournamentStatusBadge status={t.status} className="shrink-0" />
                      </div>
                      <div className="grid gap-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1">
                          <CalendarDays className="h-3.5 w-3.5" />
                          {formatDate(t.startDate)} · {t.startTime}
                          {t.endTime ? `–${t.endTime}` : ''}
                        </span>
                        {t.location ? (
                          <span className="flex items-center gap-1">
                            <MapPin className="h-3.5 w-3.5" /> {t.location}
                          </span>
                        ) : null}
                        <span className="flex items-center gap-1">
                          <Users className="h-3.5 w-3.5" /> {capacityLabel(t.capacity)}
                          {t.capacity.waitlist ? ` · ${t.capacity.waitlist} en espera` : ''}
                        </span>
                        {t.responsible ? <span>Responsable: {t.responsible.name}</span> : null}
                        {t.event ? <span>Jornada: {t.event.name}</span> : null}
                      </div>
                      {t.progress.total ? (
                        <div className="space-y-1">
                          <ProgressBar percent={t.progress.percent} label={`Progreso de ${t.name}`} />
                          <p className="text-[11px] text-muted-foreground">
                            {t.progress.done}/{t.progress.total} partidas · {t.progress.percent}%
                          </p>
                        </div>
                      ) : null}
                      <div className="flex flex-wrap gap-1.5">
                        <Button size="sm" variant="secondary" asChild>
                          <Link to={`/app/torneos/${t.id}`}>
                            <Eye className="h-3.5 w-3.5" /> Ver
                          </Link>
                        </Button>
                        {t.canManage && !['FINISHED', 'CANCELLED'].includes(t.status) ? (
                          <Button size="sm" variant="outline" asChild>
                            <Link to={`/app/torneos/${t.id}/editar`}>
                              <Pencil className="h-3.5 w-3.5" /> Editar
                            </Link>
                          </Button>
                        ) : null}
                        {hasPermission('tournaments.create') ? (
                          <Button size="sm" variant="outline" onClick={() => duplicate(t)}>
                            <Copy className="h-3.5 w-3.5" /> Duplicar
                          </Button>
                        ) : null}
                        {t.canManage &&
                        hasPermission('tournaments.cancel') &&
                        !['FINISHED', 'CANCELLED'].includes(t.status) ? (
                          <Button size="sm" variant="ghost" onClick={() => setCancelTarget(t)}>
                            <XCircle className="h-3.5 w-3.5" /> Cancelar
                          </Button>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </section>
          );
        })
      )}

      <ConfirmDialog
        open={!!cancelTarget}
        onOpenChange={(o) => !o && setCancelTarget(null)}
        title="¿Cancelar torneo?"
        description={`"${cancelTarget?.name}" quedará cancelado. Los datos se conservan y puedes reactivarlo como borrador.`}
        confirmLabel="Cancelar torneo"
        cancelLabel="Volver"
        onConfirm={cancel}
      />
    </div>
  );
}
