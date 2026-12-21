import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CalendarDays, Gamepad2, MapPin, MonitorPlay, Trophy, Users } from 'lucide-react';
import { publicTournamentsApi } from '@/services/tournaments';
import type { TournamentView } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/badge';
import { LiveDot, ProgressBar, TournamentStatusBadge } from '@/components/tournaments/TournamentBits';
import { TournamentViews } from '@/components/tournaments/TournamentViews';
import { PodiumView } from '@/components/tournaments/PodiumView';
import { useTournamentLive } from '@/hooks/useTournamentLive';
import { FORMAT_LABEL, MODALITY_LABEL, capacityLabel, entryNameMap, tournamentLivePath } from '@/lib/tournaments';
import { formatDate } from '@/lib/utils';
import { RegisterDialog } from './PublicTournamentsPage';

export function PublicTournamentPage() {
  const { slug } = useParams<{ slug: string }>();
  const [view, setView] = useState<TournamentView | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [registerOpen, setRegisterOpen] = useState(false);

  const load = useCallback(() => {
    if (!slug) return;
    publicTournamentsApi
      .get(slug)
      .then((v) => {
        setView(v);
        setNotFound(false);
      })
      .catch(() => setNotFound(true));
  }, [slug]);

  useEffect(() => {
    load();
  }, [load]);
  useTournamentLive(slug, load);

  if (notFound) {
    return (
      <EmptyState
        icon={Trophy}
        title="Torneo no disponible"
        description="Puede que el enlace esté mal o que el torneo ya no sea público."
        action={
          <Button asChild variant="outline">
            <Link to="/torneos">Ver torneos</Link>
          </Button>
        }
      />
    );
  }
  if (!view) return <Skeleton className="h-96" />;

  const t = view.tournament;
  const names = entryNameMap(view);
  const capacity = view.capacity ?? { unit: 'players' as const, capacity: null, used: view.entries.length, waitlist: 0, full: false };

  return (
    <div className="space-y-5">
      <Button variant="ghost" size="sm" asChild>
        <Link to="/torneos">
          <ArrowLeft className="h-4 w-4" /> Torneos
        </Link>
      </Button>

      <Card className="overflow-hidden">
        {t.coverImageUrl ? <img src={t.coverImageUrl} alt="" className="h-40 w-full object-cover" /> : null}
        <CardContent className="p-5 space-y-3">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-bold">{t.name}</h1>
              <p className="text-sm text-muted-foreground flex items-center gap-1">
                <Gamepad2 className="h-4 w-4" /> {t.game} · {MODALITY_LABEL[t.modality]} · {FORMAT_LABEL[t.format]}
              </p>
            </div>
            <TournamentStatusBadge status={t.status} />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted-foreground">
            <span className="flex items-center gap-1">
              <CalendarDays className="h-4 w-4" /> {formatDate(t.startDate)} · {t.startTime}
              {t.endTime ? `–${t.endTime}` : ''}
            </span>
            {t.location ? (
              <span className="flex items-center gap-1">
                <MapPin className="h-4 w-4" /> {t.location}
              </span>
            ) : null}
            <span className="flex items-center gap-1">
              <Users className="h-4 w-4" /> {capacityLabel(capacity)}
            </span>
          </div>
          {t.description ? <p className="text-sm whitespace-pre-line">{t.description}</p> : null}
          {view.progress.total ? (
            <div className="space-y-1">
              <ProgressBar percent={view.progress.percent} label="Avance del torneo" />
              <p className="text-xs text-muted-foreground flex items-center gap-1.5">
                {view.liveMatchIds.length ? (
                  <>
                    <LiveDot /> {view.liveMatchIds.length} partida(s) en curso ·
                  </>
                ) : null}
                {view.progress.done}/{view.progress.total} partidas
              </p>
            </div>
          ) : null}
          <div className="flex flex-wrap gap-2">
            {t.status === 'REGISTRATION_OPEN' ? (
              <Button onClick={() => setRegisterOpen(true)}>{capacity.full ? 'Entrar como reserva' : 'Inscribirme'}</Button>
            ) : null}
            {t.structureConfirmedAt ? (
              <Button variant="outline" asChild>
                <Link to={tournamentLivePath(t.slug)}>
                  <MonitorPlay className="h-4 w-4" /> Modo proyección
                </Link>
              </Button>
            ) : null}
          </div>
          {t.status === 'REGISTRATION_OPEN' && capacity.full ? (
            <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
              Ya están llenos los cupos, pero puedes entrar como reserva en caso de que alguien no asista.
            </p>
          ) : null}
        </CardContent>
      </Card>

      {t.status === 'FINISHED' ? (
        <Card>
          <CardContent className="p-5">
            <h2 className="mb-4 text-center text-lg font-semibold">Podio</h2>
            <PodiumView podium={view.podium} names={names} prizes={t.prizes} />
          </CardContent>
        </Card>
      ) : null}

      {t.structureConfirmedAt ? (
        <TournamentViews view={view} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          <Card>
            <CardContent className="p-4 space-y-2">
              <h2 className="font-semibold">Inscritos</h2>
              {view.entries.some((e) => e.active) ? (
                <ul className="grid gap-1 text-sm sm:grid-cols-2">
                  {view.entries.filter((e) => e.active).map((e) => (
                    <li key={e.id} className="break-words">{e.label || e.name}</li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">Aún no hay inscritos. ¡Sé el primero!</p>
              )}
            </CardContent>
          </Card>
          <div className="space-y-4">
            {t.prizes.length ? (
              <Card>
                <CardContent className="p-4 space-y-1 text-sm">
                  <h2 className="font-semibold">Premios</h2>
                  {t.prizes.map((p) => (
                    <p key={p.place}>
                      {p.place}.º — {p.description}
                    </p>
                  ))}
                </CardContent>
              </Card>
            ) : null}
            {t.rules ? (
              <Card>
                <CardContent className="p-4 text-sm">
                  <h2 className="font-semibold mb-1">Bases del torneo</h2>
                  <p className="whitespace-pre-line text-muted-foreground">{t.rules}</p>
                </CardContent>
              </Card>
            ) : null}
          </div>
        </div>
      )}

      <RegisterDialog
        tournament={
          registerOpen
            ? {
                slug: t.slug,
                name: t.name,
                capacity,
                registrationMode: t.registrationMode,
                teamSize: t.teamSize,
                modality: t.modality,
                rules: t.rules,
              }
            : null
        }
        onClose={() => setRegisterOpen(false)}
        onDone={load}
      />
    </div>
  );
}
