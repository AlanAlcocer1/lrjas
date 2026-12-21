import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  ArrowUpCircle,
  CheckCircle2,
  Circle,
  ExternalLink,
  Pencil,
  Repeat,
  Search,
  Shuffle,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type { PersonRef, TournamentDetail, TournamentPlayer } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PersonSearch } from './PersonPicker';
import { ASISTENCIAS_REGISTER_URL } from '@/config/api';
import { PLAYER_STATUS_LABEL, capacityLabel } from '@/lib/tournaments';
import { cn, getErrorMessage } from '@/lib/utils';

type Props = { t: TournamentDetail; onChange: () => void };

const STATUS_BADGE: Record<TournamentPlayer['status'], 'success' | 'secondary' | 'warning' | 'outline'> = {
  CHECKED_IN: 'success',
  REGISTERED: 'secondary',
  WAITLIST: 'warning',
  WITHDRAWN: 'outline',
};

export function ParticipantsPanel({ t, onChange }: Props) {
  const info = t.tournament;
  const editable = t.canManage && !['FINISHED', 'CANCELLED'].includes(info.status);
  const structureLocked = !!info.structureConfirmedAt;
  const [filter, setFilter] = useState('');
  const [guestName, setGuestName] = useState('');
  const [guestAlias, setGuestAlias] = useState('');
  const [code, setCode] = useState('');
  const [editing, setEditing] = useState<TournamentPlayer | null>(null);
  const [withdrawing, setWithdrawing] = useState<TournamentPlayer | null>(null);
  const [replacing, setReplacing] = useState<TournamentPlayer | null>(null);
  const [teamsOpen, setTeamsOpen] = useState(false);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
      onChange();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const add = async (data: { participantId?: string; code?: string; displayName?: string; alias?: string }) => {
    try {
      const res = await tournamentsApi.addPlayer(info.id, data);
      if (res.status === 'WAITLIST') {
        toast.info(`Cupo lleno: quedó en lista de espera (#${res.waitlistPosition})`);
      } else {
        toast.success('Participante inscrito');
      }
      res.warnings.forEach((w) => toast.warning(w));
      onChange();
      return true;
    } catch (err) {
      toast.error(getErrorMessage(err));
      return false;
    }
  };

  const visible = useMemo(() => {
    const q = filter.trim().toLowerCase();
    const list = q
      ? t.players.filter(
          (p) =>
            p.fullName.toLowerCase().includes(q) ||
            (p.alias ?? '').toLowerCase().includes(q) ||
            (p.code ?? '').includes(q),
        )
      : t.players;
    const order = { CHECKED_IN: 0, REGISTERED: 1, WAITLIST: 2, WITHDRAWN: 3 } as const;
    return [...list].sort(
      (a, b) =>
        order[a.status] - order[b.status] ||
        (a.waitlistPosition ?? 0) - (b.waitlistPosition ?? 0) ||
        a.fullName.localeCompare(b.fullName, 'es'),
    );
  }, [t.players, filter]);

  const entryNames = useMemo(() => new Map(t.entries.map((e) => [e.id, e.name])), [t.entries]);
  const checkedIn = t.players.filter((p) => p.status === 'CHECKED_IN').length;
  const needsTeams = info.modality !== 'INDIVIDUAL' && info.registrationMode === 'INDIVIDUAL';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Badge variant="secondary">{capacityLabel(t.capacity)}</Badge>
        <Badge variant="success">{checkedIn} con check-in</Badge>
        {t.capacity.waitlist ? <Badge variant="warning">{t.capacity.waitlist} en lista de espera</Badge> : null}
        {t.capacity.full ? <Badge variant="destructive">Cupo lleno</Badge> : null}
        <a
          href={ASISTENCIAS_REGISTER_URL}
          target="_blank"
          rel="noreferrer"
          className="ml-auto inline-flex items-center gap-1 text-xs text-leaf-dark hover:underline"
        >
          Registrar persona nueva en LRJAS <ExternalLink className="h-3 w-3" />
        </a>
      </div>

      {editable && !structureLocked ? (
        <div className="grid gap-3 lg:grid-cols-3">
          <div className="space-y-1.5">
            <Label htmlFor="add-person">Agregar persona LRJAS</Label>
            <PersonSearch
              id="add-person"
              exclude={t.players.filter((p) => p.status !== 'WITHDRAWN').map((p) => p.participantId ?? '')}
              onPick={(p: PersonRef) => add({ participantId: p.id })}
            />
          </div>
          <form
            className="space-y-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await add({ code: code.trim() })) setCode('');
            }}
          >
            <Label htmlFor="add-code">Por número de asistencia</Label>
            <div className="flex gap-2">
              <Input id="add-code" value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="Ej. 245" />
              <Button type="submit" variant="secondary" disabled={!code.trim()}>
                <UserPlus className="h-4 w-4" />
              </Button>
            </div>
          </form>
          <form
            className="space-y-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (await add({ displayName: guestName.trim(), alias: guestAlias.trim() || undefined })) {
                setGuestName('');
                setGuestAlias('');
              }
            }}
          >
            <Label htmlFor="add-guest">Invitado (sin cuenta)</Label>
            <div className="flex gap-2">
              <Input id="add-guest" value={guestName} onChange={(e) => setGuestName(e.target.value)} placeholder="Nombre" />
              <Input value={guestAlias} onChange={(e) => setGuestAlias(e.target.value)} placeholder="Alias" aria-label="Alias del invitado" className="w-28" />
              <Button type="submit" variant="secondary" disabled={guestName.trim().length < 2}>
                <UserPlus className="h-4 w-4" />
              </Button>
            </div>
          </form>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[12rem]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" aria-hidden />
          <Input
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Filtrar por nombre, alias o número"
            className="pl-9"
            aria-label="Filtrar participantes"
          />
        </div>
        {editable && needsTeams && !structureLocked ? (
          <Button variant="outline" onClick={() => setTeamsOpen(true)}>
            <Users className="h-4 w-4" /> Formar equipos
          </Button>
        ) : null}
      </div>

      <ul className="divide-y divide-border rounded-xl border border-border">
        {visible.length === 0 ? (
          <li className="p-6 text-center text-sm text-muted-foreground">Sin participantes.</li>
        ) : null}
        {visible.map((p) => (
          <li key={p.id} className={cn('flex flex-wrap items-center gap-2 px-3 py-2.5', p.status === 'WITHDRAWN' && 'opacity-60')}>
            {editable && p.status !== 'WAITLIST' && p.status !== 'WITHDRAWN' ? (
              <button
                type="button"
                onClick={() =>
                  run(
                    () => tournamentsApi.checkIn(p.id, p.status === 'CHECKED_IN'),
                    p.status === 'CHECKED_IN' ? 'Check-in deshecho' : 'Asistencia confirmada',
                  )
                }
                aria-label={p.status === 'CHECKED_IN' ? `Deshacer check-in de ${p.fullName}` : `Check-in de ${p.fullName}`}
                className="rounded-full text-muted-foreground hover:text-leaf-dark"
              >
                {p.status === 'CHECKED_IN' ? <CheckCircle2 className="h-5 w-5 text-leaf-dark" /> : <Circle className="h-5 w-5" />}
              </button>
            ) : (
              <span className="w-5" />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-medium truncate">
                {p.fullName}
                {p.alias ? <span className="text-muted-foreground font-normal"> · “{p.alias}”</span> : null}
              </p>
              <p className="text-xs text-muted-foreground">
                {p.isGuest ? 'Invitado' : `#${p.code}`}
                {p.entryId && info.modality !== 'INDIVIDUAL' ? ` · ${entryNames.get(p.entryId) ?? ''}` : ''}
                {p.registeredVia === 'PUBLIC' ? ' · inscripción pública' : ''}
              </p>
            </div>
            <Badge variant={STATUS_BADGE[p.status]}>
              {PLAYER_STATUS_LABEL[p.status]}
              {p.status === 'WAITLIST' && p.waitlistPosition ? ` #${p.waitlistPosition}` : ''}
            </Badge>
            {editable ? (
              <div className="flex gap-1">
                <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setEditing(p)} aria-label={`Editar ${p.fullName}`}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
                {p.status === 'WAITLIST' && !structureLocked ? (
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => run(() => tournamentsApi.promote(p.id), 'Subió a inscrito')} aria-label={`Subir a ${p.fullName} de la lista de espera`}>
                    <ArrowUpCircle className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
                {p.status !== 'WITHDRAWN' && p.status !== 'WAITLIST' && info.status !== 'IN_PROGRESS' ? (
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setReplacing(p)} aria-label={`Reemplazar a ${p.fullName}`}>
                    <Repeat className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
                {p.status !== 'WITHDRAWN' && !structureLocked ? (
                  <Button size="icon" variant="ghost" className="h-8 w-8" onClick={() => setWithdrawing(p)} aria-label={`Retirar a ${p.fullName}`}>
                    <UserMinus className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </div>
            ) : null}
          </li>
        ))}
      </ul>

      {t.entries.length && info.modality !== 'INDIVIDUAL' ? (
        <TeamsList t={t} editable={editable} onChange={onChange} />
      ) : null}

      <EditPlayerDialog player={editing} onClose={() => setEditing(null)} onSaved={onChange} />
      <ReplaceDialog player={replacing} onClose={() => setReplacing(null)} onSaved={onChange} />
      <FormTeamsDialog t={t} open={teamsOpen} onOpenChange={setTeamsOpen} onSaved={onChange} />
      <ConfirmDialog
        open={!!withdrawing}
        onOpenChange={(o) => !o && setWithdrawing(null)}
        title="¿Retirar participante?"
        description={`${withdrawing?.fullName ?? ''} dejará el torneo. Si hay lista de espera, entra el siguiente automáticamente.`}
        confirmLabel="Retirar"
        cancelLabel="Volver"
        onConfirm={async () => {
          if (!withdrawing) return;
          try {
            const res = await tournamentsApi.withdraw(withdrawing.id);
            toast.success(res.promotedPlayerId ? 'Retirado; entró el siguiente de la lista de espera' : 'Participante retirado');
            onChange();
          } catch (err) {
            toast.error(getErrorMessage(err));
          }
        }}
      />
    </div>
  );
}

function TeamsList({ t, editable, onChange }: { t: TournamentDetail; editable: boolean; onChange: () => void }) {
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const playerNames = new Map(
    t.players.map((p) => [
      p.id,
      p.alias && p.alias.trim().toLowerCase() !== p.fullName.trim().toLowerCase()
        ? `${p.fullName} · ${p.alias}`
        : p.fullName,
    ]),
  );
  const active = t.entries.filter((e) => e.active);
  if (!active.length) return null;
  return (
    <div className="space-y-2">
      <h3 className="text-sm font-semibold">Equipos</h3>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {active.map((e) => (
          <div key={e.id} className="rounded-xl border border-border p-3">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium break-words">{e.label || e.name}</p>
              {editable ? (
                <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => setRenaming({ id: e.id, name: e.name })} aria-label={`Renombrar ${e.name}`}>
                  <Pencil className="h-3.5 w-3.5" />
                </Button>
              ) : null}
            </div>
            <p className="text-xs text-muted-foreground">
              {t.players
                .filter((p) => p.entryId === e.id && p.status !== 'WITHDRAWN')
                .map((p) => playerNames.get(p.id))
                .join(', ') || 'Sin integrantes'}
            </p>
          </div>
        ))}
      </div>
      <Dialog open={!!renaming} onOpenChange={(o) => !o && setRenaming(null)}>
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Nombre del equipo</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={async (ev) => {
              ev.preventDefault();
              if (!renaming) return;
              try {
                await tournamentsApi.renameEntry(renaming.id, renaming.name.trim());
                toast.success('Nombre actualizado');
                setRenaming(null);
                onChange();
              } catch (err) {
                toast.error(getErrorMessage(err));
              }
            }}
          >
            <Input
              aria-label="Nombre del equipo"
              value={renaming?.name ?? ''}
              onChange={(ev) => setRenaming((r) => (r ? { ...r, name: ev.target.value } : r))}
            />
            <div className="flex justify-end">
              <Button type="submit" disabled={!renaming?.name.trim()}>Guardar</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function EditPlayerDialog({ player, onClose, onSaved }: { player: TournamentPlayer | null; onClose: () => void; onSaved: () => void }) {
  const [displayName, setDisplayName] = useState('');
  const [alias, setAlias] = useState('');
  const [lastId, setLastId] = useState<string | null>(null);
  if (player && player.id !== lastId) {
    setLastId(player.id);
    setDisplayName(player.displayName);
    setAlias(player.alias ?? '');
  }
  return (
    <Dialog open={!!player} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>Editar participante</DialogTitle>
          <DialogDescription>En público y en la proyección se muestra el nombre completo junto con el alias o gamertag.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            if (!player) return;
            try {
              await tournamentsApi.updatePlayer(player.id, {
                ...(player.isGuest ? { displayName: displayName.trim() } : {}),
                alias: alias.trim() || null,
              });
              toast.success('Participante actualizado');
              onClose();
              onSaved();
            } catch (err) {
              toast.error(getErrorMessage(err));
            }
          }}
        >
          {player?.isGuest ? (
            <div className="space-y-1.5">
              <Label htmlFor="ep-name">Nombre</Label>
              <Input id="ep-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
          ) : null}
          <div className="space-y-1.5">
            <Label htmlFor="ep-alias">Alias / gamertag</Label>
            <Input id="ep-alias" value={alias} onChange={(e) => setAlias(e.target.value)} />
          </div>
          <div className="flex justify-end">
            <Button type="submit">Guardar</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ReplaceDialog({ player, onClose, onSaved }: { player: TournamentPlayer | null; onClose: () => void; onSaved: () => void }) {
  const [guest, setGuest] = useState('');
  const replace = async (data: { participantId?: string; displayName?: string }) => {
    if (!player) return;
    try {
      await tournamentsApi.replace(player.id, data);
      toast.success('Participante reemplazado');
      setGuest('');
      onClose();
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };
  return (
    <Dialog open={!!player} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Reemplazar a {player?.fullName}</DialogTitle>
          <DialogDescription>
            Quien entra toma su lugar (grupo, llave y resultados ya capturados se conservan).
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <PersonSearch onPick={(p) => replace({ participantId: p.id })} />
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              replace({ displayName: guest.trim() });
            }}
          >
            <Input value={guest} onChange={(e) => setGuest(e.target.value)} placeholder="O nombre de invitado" aria-label="Nombre de invitado" />
            <Button type="submit" variant="secondary" disabled={guest.trim().length < 2}>
              Reemplazar
            </Button>
          </form>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function FormTeamsDialog({
  t,
  open,
  onOpenChange,
  onSaved,
}: {
  t: TournamentDetail;
  open: boolean;
  onOpenChange: (o: boolean) => void;
  onSaved: () => void;
}) {
  const players = t.players.filter((p) => p.status === 'REGISTERED' || p.status === 'CHECKED_IN');
  const size = t.tournament.teamSize;
  const teamCount = Math.max(1, Math.ceil(players.length / size));
  const [assign, setAssign] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  const submit = async (mode: 'RANDOM' | 'MANUAL') => {
    setSaving(true);
    try {
      const teams =
        mode === 'MANUAL'
          ? Array.from({ length: teamCount }, (_, i) => ({
              name: `Equipo ${i + 1}`,
              playerIds: players.filter((p) => assign[p.id] === String(i)).map((p) => p.id),
            })).filter((x) => x.playerIds.length)
          : undefined;
      await tournamentsApi.formTeams(t.tournament.id, { mode, teams });
      toast.success('Equipos formados');
      onOpenChange(false);
      onSaved();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const unassigned = players.filter((p) => assign[p.id] === undefined).length;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Formar equipos de {size}</DialogTitle>
          <DialogDescription>
            {players.length} inscritos → {teamCount} equipos. Rehacer equipos reemplaza los actuales.
          </DialogDescription>
        </DialogHeader>
        <Button onClick={() => submit('RANDOM')} disabled={saving || players.length < size}>
          <Shuffle className="h-4 w-4" /> Sorteo aleatorio
        </Button>
        <div className="space-y-2">
          <p className="text-sm font-medium">O asigna manualmente</p>
          {players.map((p) => (
            <div key={p.id} className="flex items-center gap-2">
              <span className="flex-1 truncate text-sm">{p.alias || p.fullName}</span>
              <Select value={assign[p.id] ?? ''} onValueChange={(v) => setAssign((a) => ({ ...a, [p.id]: v }))}>
                <SelectTrigger className="w-36 h-9" aria-label={`Equipo de ${p.fullName}`}>
                  <SelectValue placeholder="Equipo…" />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: teamCount }, (_, i) => (
                    <SelectItem key={i} value={String(i)}>
                      Equipo {i + 1}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ))}
          <Button variant="outline" className="w-full" onClick={() => submit('MANUAL')} disabled={saving || unassigned > 0}>
            Guardar equipos manuales{unassigned ? ` (faltan ${unassigned})` : ''}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
