import { useState } from 'react';
import { toast } from 'sonner';
import { ArrowDown, ArrowUp, GripVertical, Lock, RotateCcw, Shuffle, Sparkles } from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type { StructurePreview, TournamentDetail } from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatMinutes } from '@/lib/tournaments';
import { cn, getErrorMessage } from '@/lib/utils';

type Props = { t: TournamentDetail; onChange: () => void };

export function StructurePanel({ t, onChange }: Props) {
  const info = t.tournament;
  const confirmed = !!info.structureConfirmedAt;
  const canConfirmStatus = info.status === 'REGISTRATION_CLOSED' || info.status === 'PREPARATION';
  const [preview, setPreview] = useState<StructurePreview | null>(null);
  const [groups, setGroups] = useState<string[][]>([]);
  const [seeds, setSeeds] = useState<string[]>([]);
  const [onlyCheckedIn, setOnlyCheckedIn] = useState(false);
  const [loading, setLoading] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [dragging, setDragging] = useState<string | null>(null);

  const names = new Map(preview?.entries.map((e) => [e.id, e.name]) ?? []);
  const isBracket = !!preview?.stage.seeds;

  const load = async (random: boolean) => {
    setLoading(true);
    try {
      const p = await tournamentsApi.previewStructure(info.id, { random, onlyCheckedIn });
      setPreview(p);
      setGroups(p.stage.groups ?? []);
      setSeeds(p.stage.seeds ?? []);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  const moveToGroup = (entryId: string, target: number) =>
    setGroups((gs) => gs.map((g, i) => (i === target ? [...g.filter((x) => x !== entryId), entryId] : g.filter((x) => x !== entryId))));

  const swapSeeds = (a: number, b: number) =>
    setSeeds((s) => {
      if (b < 0 || b >= s.length) return s;
      const next = [...s];
      [next[a], next[b]] = [next[b], next[a]];
      return next;
    });

  const confirm = async () => {
    try {
      await tournamentsApi.confirmStructure(info.id, isBracket ? { seeds, onlyCheckedIn } : { groups, onlyCheckedIn });
      toast.success('Estructura confirmada: partidas generadas');
      setPreview(null);
      onChange();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  if (confirmed) {
    const anyResult = t.stages.some((s) => s.matches.some((m) => m.resultStatus !== 'NONE' && !m.isBye));
    return (
      <div className="space-y-3">
        <div className="flex items-start gap-2 rounded-xl border border-border bg-muted/40 p-4 text-sm">
          <Lock className="h-4 w-4 mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Estructura confirmada</p>
            <p className="text-muted-foreground">
              Grupos, llaves y partidas ya están generados. Las siguientes etapas se generan solas al confirmar
              resultados. Los cambios estructurales están bloqueados para proteger los resultados.
            </p>
          </div>
        </div>
        {t.canManage && !anyResult && info.status !== 'IN_PROGRESS' && info.status !== 'FINISHED' ? (
          <Button variant="outline" onClick={() => setResetOpen(true)}>
            <RotateCcw className="h-4 w-4" /> Reiniciar estructura
          </Button>
        ) : null}
        <ConfirmDialog
          open={resetOpen}
          onOpenChange={setResetOpen}
          title="¿Reiniciar estructura?"
          description="Se borran grupos, llaves y partidas (aún no hay resultados). Podrás volver a sortear."
          confirmLabel="Reiniciar"
          cancelLabel="Volver"
          onConfirm={async () => {
            try {
              await tournamentsApi.resetStructure(info.id);
              toast.success('Estructura reiniciada');
              onChange();
            } catch (err) {
              toast.error(getErrorMessage(err));
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {!canConfirmStatus ? (
        <p className="rounded-lg bg-amber-500/10 p-3 text-sm text-amber-800">
          Para confirmar la estructura primero cierra las inscripciones. Puedes ver una vista previa en cualquier momento.
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button variant="secondary" onClick={() => load(false)} disabled={loading}>
          <Sparkles className="h-4 w-4" /> Vista previa
        </Button>
        <Button variant="secondary" onClick={() => load(true)} disabled={loading}>
          <Shuffle className="h-4 w-4" /> Sorteo aleatorio
        </Button>
        <label className="flex items-center gap-2 text-sm">
          <Checkbox checked={onlyCheckedIn} onCheckedChange={(v) => setOnlyCheckedIn(v === true)} />
          Solo con check-in
        </label>
      </div>

      {preview ? (
        <>
          <div
            className={cn(
              'rounded-xl border p-3 text-sm',
              preview.validation.ok ? 'border-leaf/30 bg-leaf/5' : 'border-red-500/30 bg-red-500/5',
            )}
          >
            <p className="font-medium">
              {preview.entries.length} participantes · {preview.validation.totalMatches} partidas ·{' '}
              {formatMinutes(preview.validation.estimatedMinutes)}
            </p>
            {preview.validation.errors.map((e) => (
              <p key={e} className="text-red-700">• {e}</p>
            ))}
            {preview.validation.warnings.map((w) => (
              <p key={w} className="text-amber-700">• {w}</p>
            ))}
            {preview.validation.suggestions.map((s) => (
              <p key={s} className="text-muted-foreground">💡 {s}</p>
            ))}
          </div>

          <p className="text-xs text-muted-foreground">
            {isBracket
              ? 'Arrastra para cambiar el orden de siembra (o usa las flechas). La siembra 1 enfrenta a la última.'
              : 'Arrastra participantes entre grupos (o usa el selector) para ajustar el sorteo.'}
          </p>

          {isBracket ? (
            <ol className="grid gap-1.5 sm:grid-cols-2">
              {seeds.map((id, i) => (
                <li
                  key={id}
                  draggable
                  onDragStart={() => setDragging(id)}
                  onDragEnd={() => setDragging(null)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (!dragging) return;
                    const from = seeds.indexOf(dragging);
                    if (from >= 0) swapSeeds(from, i);
                    setDragging(null);
                  }}
                  className={cn(
                    'flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1.5 text-sm',
                    dragging === id && 'opacity-50',
                  )}
                >
                  <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" aria-hidden />
                  <span className="w-7 text-right tabular-nums font-semibold">{i + 1}</span>
                  <span className="min-w-0 flex-1 break-words">{names.get(id)}</span>
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === 0} onClick={() => swapSeeds(i, i - 1)} aria-label={`Subir a ${names.get(id)}`}>
                    <ArrowUp className="h-3.5 w-3.5" />
                  </Button>
                  <Button size="icon" variant="ghost" className="h-7 w-7" disabled={i === seeds.length - 1} onClick={() => swapSeeds(i, i + 1)} aria-label={`Bajar a ${names.get(id)}`}>
                    <ArrowDown className="h-3.5 w-3.5" />
                  </Button>
                </li>
              ))}
            </ol>
          ) : (
            <div className={cn('grid gap-3', groups.length > 1 && 'sm:grid-cols-2 lg:grid-cols-3')}>
              {groups.map((g, gi) => (
                <section
                  key={gi}
                  aria-label={preview.stage.groupNames?.[gi] ?? `Grupo ${gi + 1}`}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => {
                    if (dragging) moveToGroup(dragging, gi);
                    setDragging(null);
                  }}
                  className={cn('rounded-xl border-2 border-dashed p-3 transition-colors', dragging ? 'border-primary/50' : 'border-border')}
                >
                  <p className="mb-2 flex justify-between text-sm font-semibold">
                    {preview.stage.groupNames?.[gi] ?? `Grupo ${gi + 1}`}
                    <span className="font-normal text-muted-foreground">{g.length}</span>
                  </p>
                  <ul className="space-y-1.5">
                    {g.map((id) => (
                      <li
                        key={id}
                        draggable
                        onDragStart={() => setDragging(id)}
                        onDragEnd={() => setDragging(null)}
                        className={cn(
                          'flex items-center gap-2 rounded-lg border border-border bg-card px-2 py-1 text-sm',
                          dragging === id && 'opacity-50',
                        )}
                      >
                        <GripVertical className="h-4 w-4 cursor-grab text-muted-foreground" aria-hidden />
                        <span className="min-w-0 flex-1 break-words">{names.get(id)}</span>
                        {groups.length > 1 ? (
                          <Select value={String(gi)} onValueChange={(v) => moveToGroup(id, Number(v))}>
                            <SelectTrigger className="h-7 w-24 text-xs" aria-label={`Mover a ${names.get(id)} de grupo`}>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {groups.map((_, i) => (
                                <SelectItem key={i} value={String(i)}>
                                  {preview.stage.groupNames?.[i] ?? `Grupo ${i + 1}`}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}

          <div className="flex justify-end">
            <Button onClick={() => setConfirmOpen(true)} disabled={!canConfirmStatus || !preview.validation.ok || !t.canManage}>
              <Lock className="h-4 w-4" /> Confirmar y generar partidas
            </Button>
          </div>
        </>
      ) : null}

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="¿Confirmar estructura?"
        description="Se generan grupos/llaves y partidas. Después ya no podrás cambiar formato ni modalidad sin reiniciar."
        confirmLabel="Confirmar"
        cancelLabel="Volver"
        variant="default"
        onConfirm={confirm}
      />
    </div>
  );
}
