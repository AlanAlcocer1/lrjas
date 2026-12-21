import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import {
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  Gamepad2,
  Loader2,
  MapPin,
  ScrollText,
  Trophy,
  Users,
} from 'lucide-react';
import { publicTournamentsApi } from '@/services/tournaments';
import type { PublicRegisterResult, PublicTournamentItem } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState, Skeleton } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { TournamentStatusBadge } from '@/components/tournaments/TournamentBits';
import { MODALITY_LABEL, capacityLabel, tournamentPublicPath } from '@/lib/tournaments';
import { cn, formatDate, getErrorMessage } from '@/lib/utils';

const ASISTENCIAS_REGISTER = 'https://lrjasmerida.me/register';
const ASISTENCIAS_CREDENTIAL = 'https://lrjasmerida.me/credential';

export function PublicTournamentsPage() {
  const [items, setItems] = useState<PublicTournamentItem[] | null>(null);
  const [registering, setRegistering] = useState<PublicTournamentItem | null>(null);

  const load = useCallback(() => {
    publicTournamentsApi
      .list()
      .then(setItems)
      .catch((err) => {
        toast.error(getErrorMessage(err));
        setItems([]);
      });
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const groups = useMemo(() => {
    const map = new Map<string, { title: string; subtitle: string; items: PublicTournamentItem[] }>();
    for (const t of items ?? []) {
      const key = t.event?.id ?? 'sueltos';
      if (!map.has(key)) {
        map.set(key, {
          title: t.event?.name ?? 'Torneos',
          subtitle: t.event
            ? `${formatDate(t.event.date)} · ${t.event.startTime}${t.event.endTime ? `–${t.event.endTime}` : ''}${t.event.location ? ` · ${t.event.location}` : ''}`
            : '',
          items: [],
        });
      }
      map.get(key)!.items.push(t);
    }
    return [...map.values()];
  }, [items]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <Trophy className="h-6 w-6 text-leaf-dark" /> Torneos LRJAS
        </h1>
        <p className="text-sm text-muted-foreground">
          Inscríbete con tu número de asistencia. Si no lo recuerdas,{' '}
          <a href={ASISTENCIAS_CREDENTIAL} target="_blank" rel="noreferrer" className="text-leaf-dark underline">
            consúltalo aquí
          </a>
          ; si aún no estás registrado,{' '}
          <a href={ASISTENCIAS_REGISTER} target="_blank" rel="noreferrer" className="text-leaf-dark underline">
            regístrate
          </a>
          .
        </p>
      </div>

      {items === null ? (
        <div className="grid gap-3 md:grid-cols-2">
          <Skeleton className="h-48" />
          <Skeleton className="h-48" />
        </div>
      ) : items.length === 0 ? (
        <EmptyState icon={Trophy} title="No hay torneos por ahora" description="Vuelve pronto: aquí aparecerán los próximos torneos." />
      ) : (
        groups.map((g) => (
          <section key={g.title} className="space-y-3">
            {groups.length > 1 || g.subtitle ? (
              <div>
                <h2 className="text-lg font-semibold">{g.title}</h2>
                {g.subtitle ? <p className="text-sm text-muted-foreground">{g.subtitle}</p> : null}
              </div>
            ) : null}
            <div className="grid gap-4 md:grid-cols-2">
              {g.items.map((t) => (
                <TournamentCard key={t.id} t={t} onRegister={() => setRegistering(t)} />
              ))}
            </div>
          </section>
        ))
      )}

      <RegisterDialog
        tournament={registering}
        onClose={() => setRegistering(null)}
        onDone={load}
      />
    </div>
  );
}

function TournamentCard({ t, onRegister }: { t: PublicTournamentItem; onRegister: () => void }) {
  const open = t.status === 'REGISTRATION_OPEN';
  return (
    <Card className="overflow-hidden flex flex-col">
      {t.coverImageUrl ? <img src={t.coverImageUrl} alt="" className="h-32 w-full object-cover" loading="lazy" /> : null}
      <CardContent className="p-4 flex flex-1 flex-col gap-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-semibold text-lg leading-tight">{t.name}</h3>
            <p className="text-sm text-muted-foreground flex items-center gap-1">
              <Gamepad2 className="h-4 w-4" /> {t.game} · {MODALITY_LABEL[t.modality]}
              {t.teamSize > 1 ? ` de ${t.teamSize}` : ''}
            </p>
          </div>
          <TournamentStatusBadge status={t.status} className="shrink-0" />
        </div>
        {t.description ? <p className="text-sm text-muted-foreground line-clamp-3">{t.description}</p> : null}
        <div className="grid gap-1 text-sm text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <CalendarDays className="h-4 w-4" /> {formatDate(t.startDate)} · {t.startTime}
            {t.endTime ? `–${t.endTime}` : ''}
          </span>
          {t.location ? (
            <span className="flex items-center gap-1.5">
              <MapPin className="h-4 w-4" /> {t.location}
            </span>
          ) : null}
          <span className="flex items-center gap-1.5">
            <Users className="h-4 w-4" /> {capacityLabel(t.capacity)}
          </span>
          {t.prizes.length ? (
            <span className="flex items-center gap-1.5">
              <Trophy className="h-4 w-4" /> {t.prizes.map((p) => `${p.place}.º ${p.description}`).join(' · ')}
            </span>
          ) : null}
        </div>
        {open && t.capacity.full ? (
          <p className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800">
            Ya se llenaron los cupos, pero puedes entrar como reserva por si alguien no asiste.
          </p>
        ) : null}
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          {open ? (
            <Button onClick={onRegister}>{t.capacity.full ? 'Entrar como reserva' : 'Inscribirme'}</Button>
          ) : null}
          <Button variant="outline" asChild>
            <Link to={tournamentPublicPath(t.slug)}>
              {t.status === 'IN_PROGRESS' ? 'Ver en vivo' : t.status === 'FINISHED' ? 'Ver resultados' : 'Ver torneo'}
            </Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

export function RegisterDialog({
  tournament,
  onClose,
  onDone,
}: {
  tournament: Pick<
    PublicTournamentItem,
    'slug' | 'name' | 'capacity' | 'registrationMode' | 'teamSize' | 'modality' | 'rules'
  > | null;
  onClose: () => void;
  onDone?: () => void;
}) {
  const [code, setCode] = useState('');
  const [alias, setAlias] = useState('');
  const [teamName, setTeamName] = useState('');
  const [members, setMembers] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PublicRegisterResult | null>(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const [rulesRead, setRulesRead] = useState(false);
  const [accepted, setAccepted] = useState(false);

  const rules = tournament?.rules?.trim() || '';
  const teamMode = tournament?.registrationMode === 'TEAM' && tournament.modality !== 'INDIVIDUAL';
  const pairsMode = teamMode && tournament?.modality === 'PAIRS';
  const extra = teamMode ? Math.max(0, (tournament?.teamSize ?? 1) - 1) : 0;

  const slug = tournament?.slug;
  useEffect(() => {
    if (!slug) return;
    setCode('');
    setAlias('');
    setTeamName('');
    setMembers(Array.from({ length: extra }, () => ''));
    setError(null);
    setResult(null);
    setRulesOpen(false);
    setRulesRead(false);
    setAccepted(false);
  }, [slug, extra]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tournament) return;
    setSaving(true);
    setError(null);
    try {
      const res = await publicTournamentsApi.register(tournament.slug, {
        code: code.trim(),
        alias: alias.trim() || undefined,
        ...(teamMode
          ? {
              teamName: pairsMode ? alias.trim() : teamName.trim(),
              memberCodes: members.map((m) => m.trim()).filter(Boolean),
            }
          : {}),
        acceptedRules: rules ? accepted : undefined,
      });
      setResult(res);
      onDone?.();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const membersOk =
    !teamMode || ((pairsMode ? alias.trim().length > 0 : teamName.trim().length > 0) && members.every((m) => m.trim()));
  const rulesOk = !rules || accepted;

  return (
    <>
    <Dialog open={!!tournament} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{result ? '¡Listo!' : `Inscripción · ${tournament?.name ?? ''}`}</DialogTitle>
          {!result ? (
            <DialogDescription>
              {tournament?.capacity.full
                ? 'Ya están llenos los cupos, pero puedes entrar como reserva en caso de que alguien no asista.'
                : 'Usa tu número de asistencia de LRJAS.'}
            </DialogDescription>
          ) : null}
        </DialogHeader>

        {result ? (
          <div className="space-y-3 text-center" role="status">
            {result.status === 'WAITLIST' ? (
              <>
                <Clock className="mx-auto h-12 w-12 text-amber-500" />
                <p className="text-lg font-semibold">Quedaste como reserva #{result.waitlistPosition}</p>
                <p className="text-sm text-muted-foreground">
                  Los cupos están llenos. Si alguien no asiste, entras en su lugar. ¡Llega temprano el día del torneo!
                </p>
              </>
            ) : (
              <>
                <CheckCircle2 className="mx-auto h-12 w-12 text-leaf-dark" />
                <p className="text-lg font-semibold">{result.name}, ya estás inscrito</p>
                <p className="text-sm text-muted-foreground">Te esperamos en {result.tournament}.</p>
              </>
            )}
            {result.warnings.map((w) => (
              <p key={w} className="rounded-lg bg-amber-500/10 px-3 py-2 text-sm text-amber-800">{w}</p>
            ))}
            <Button className="w-full" onClick={onClose}>
              Cerrar
            </Button>
          </div>
        ) : (
          <form className="space-y-3" onSubmit={submit}>
            <div className="space-y-1.5">
              <Label htmlFor="reg-code">
                {pairsMode ? 'Número de asistencia 1' : teamMode ? 'Tu número de asistencia (capitán)' : 'Número de asistencia'}
              </Label>
              <Input
                id="reg-code"
                inputMode="numeric"
                autoComplete="off"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                autoFocus
              />
            </div>
            {pairsMode ? null : (
              <div className="space-y-1.5">
                <Label htmlFor="reg-alias">Alias / gamertag (opcional)</Label>
                <Input id="reg-alias" value={alias} onChange={(e) => setAlias(e.target.value)} maxLength={60} />
              </div>
            )}
            {teamMode ? (
              <>
                {pairsMode ? (
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-alias">Nombre de la pareja (gamertag)</Label>
                    <Input
                      id="reg-alias"
                      value={alias}
                      onChange={(e) => setAlias(e.target.value)}
                      maxLength={60}
                      placeholder="Ej. Los Bailarines"
                    />
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Label htmlFor="reg-team">Nombre del equipo</Label>
                    <Input id="reg-team" value={teamName} onChange={(e) => setTeamName(e.target.value)} maxLength={80} />
                  </div>
                )}
                {members.map((m, i) => (
                  <div key={i} className="space-y-1.5">
                    <Label htmlFor={`reg-m-${i}`}>
                      {tournament?.modality === 'PAIRS'
                        ? 'Número de asistencia 2 (tu pareja)'
                        : `Número de asistencia del integrante ${i + 2}`}
                    </Label>
                    <Input
                      id={`reg-m-${i}`}
                      inputMode="numeric"
                      value={m}
                      onChange={(e) => setMembers((list) => list.map((x, idx) => (idx === i ? e.target.value : x)))}
                    />
                  </div>
                ))}
              </>
            ) : null}
            {rules ? (
              <div className="rounded-lg border border-border bg-muted/40 p-3 space-y-2.5">
                <div className="flex items-start gap-2.5">
                  <ScrollText className="mt-0.5 h-4 w-4 shrink-0 text-leaf-dark" aria-hidden />
                  <p className="text-sm">
                    Antes de inscribirte, lee las <span className="font-medium">bases del torneo</span>.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full"
                  onClick={() => {
                    setRulesOpen(true);
                    setRulesRead(true);
                  }}
                >
                  <ScrollText className="h-4 w-4" />
                  {rulesRead ? 'Volver a leer las bases' : 'Leer bases'}
                </Button>
                <div className="flex items-start gap-2.5">
                  <Checkbox
                    id="reg-rules"
                    checked={accepted}
                    disabled={!rulesRead}
                    onCheckedChange={(v) => setAccepted(v === true)}
                    className="mt-0.5"
                  />
                  <Label
                    htmlFor="reg-rules"
                    className={cn('text-sm font-normal leading-snug', !rulesRead && 'text-muted-foreground')}
                  >
                    Leí y acepto las bases del torneo
                    {!rulesRead ? <span className="block text-xs">Ábrelas primero para poder aceptarlas.</span> : null}
                  </Label>
                </div>
              </div>
            ) : null}
            {error ? (
              <p className="rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-700" role="alert">
                {error}
              </p>
            ) : null}
            <Button type="submit" className="w-full" disabled={saving || !code.trim() || !membersOk || !rulesOk}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {tournament?.capacity.full ? 'Entrar como reserva' : 'Inscribirme'}
            </Button>
            <div className="rounded-lg border border-dashed border-border bg-muted/30 p-3 space-y-2">
              <p className="text-sm text-foreground">
                ¿No te sabes tu número de asistencia o aún no estás registrado?
              </p>
              <p className="text-xs text-muted-foreground">
                Hazlo en Asistencias y vuelve aquí con tu número para inscribirte al torneo.
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                <a
                  href={ASISTENCIAS_CREDENTIAL}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 w-full items-center justify-center gap-2 rounded-md border border-border bg-transparent px-3 text-xs font-medium text-foreground hover:bg-muted"
                >
                  Consultar mi número <ExternalLink className="h-3.5 w-3.5" />
                </a>
                <a
                  href={ASISTENCIAS_REGISTER}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex h-8 w-full items-center justify-center gap-2 rounded-md border border-border bg-transparent px-3 text-xs font-medium text-foreground hover:bg-muted"
                >
                  Registrarme <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </div>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>

    <Dialog open={rulesOpen} onOpenChange={setRulesOpen}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Bases del torneo</DialogTitle>
          <DialogDescription>{tournament?.name}</DialogDescription>
        </DialogHeader>
        <div
          className="max-h-[60vh] overflow-y-auto rounded-lg border border-border bg-muted/30 p-4 text-sm leading-relaxed whitespace-pre-line"
          tabIndex={0}
        >
          {rules}
        </div>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" onClick={() => setRulesOpen(false)}>
            Cerrar
          </Button>
          <Button
            type="button"
            onClick={() => {
              setAccepted(true);
              setRulesOpen(false);
            }}
          >
            <Check className="h-4 w-4" />
            Leí y acepto
          </Button>
        </div>
      </DialogContent>
    </Dialog>
    </>
  );
}
