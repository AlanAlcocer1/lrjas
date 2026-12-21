import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { Ban, Check, Loader2, Play, Save } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { tournamentsApi, type SlotResultInput } from '@/services/tournaments';
import type { AdvanceInfo, StageType, TournamentMatch, TournamentView } from '@/types/tournaments';
import { useAuth } from '@/hooks/useAuth';
import { MATCH_STATUS_LABEL, SCORING_LABEL } from '@/lib/tournaments';
import { cn, getErrorMessage } from '@/lib/utils';

type Draft = Record<string, { position: string; kills: string; deaths: string; assists: string; score: string }>;

const num = (s: string) => (s.trim() === '' ? null : Number(s));

export function ResultDialog({
  match,
  stageType,
  view,
  names,
  open,
  onOpenChange,
  onSaved,
}: {
  match: TournamentMatch | null;
  stageType: StageType | undefined;
  view: TournamentView;
  names: Map<string, string>;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (advance?: AdvanceInfo) => void;
}) {
  const { hasPermission } = useAuth();
  const [draft, setDraft] = useState<Draft>({});
  /** Just Dance: puntos por integrante y canción, [entryId][integrante][canción]. */
  const [details, setDetails] = useState<Record<string, string[][]>>({});
  const [notes, setNotes] = useState('');
  const [reason, setReason] = useState('');
  const [station, setStation] = useState('');
  const [saving, setSaving] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);

  const players = useMemo(() => match?.slots.filter((s) => s.entryId) ?? [], [match]);
  const oneVsOne = stageType !== 'POINTS' && !match?.isTiebreaker;
  const isCorrection = match?.resultStatus === 'CONFIRMED';
  const ts = view.trackStats;
  const showPosition = !oneVsOne && (ts.position || view.scoring.mode === 'POSITION_TABLE');
  const showScore = oneVsOne || ts.score || view.scoring.mode === 'RAW_POINTS';
  const byMember =
    view.tournament.modality === 'PAIRS' &&
    (view.tournament.templateKey === 'just-dance-parejas' ||
      view.gameSettings.scoreByMember === true ||
      view.tournament.game.toLowerCase().includes('just dance'));
  const songCount = Math.max(1, Math.min(10, Number(view.gameSettings.songsPerMatch) || 2));
  const memberCount = Math.max(2, view.tournament.teamSize || 2);
  const memberNames = (entryId: string) => {
    const entry = view.entries.find((e) => e.id === entryId);
    const suffix = entry ? ` · ${entry.name.trim()}`.toLocaleLowerCase('es') : '';
    const members = (entry?.members ?? []).map((m) =>
      suffix && m.toLocaleLowerCase('es').endsWith(suffix) ? m.slice(0, m.length - suffix.length) : m,
    );
    return Array.from({ length: memberCount }, (_, i) => members[i] || `Integrante ${i + 1}`);
  };
  const emptyDetails = () => Array.from({ length: memberCount }, () => Array.from({ length: songCount }, () => ''));
  const detailSum = (entryId: string) => {
    const grid = details[entryId];
    if (!grid) return 0;
    return grid.flat().reduce((sum, v) => sum + (v.trim() === '' ? 0 : Number(v) || 0), 0);
  };
  const detailsComplete = (entryId: string) =>
    (details[entryId] ?? emptyDetails()).every((row) => row.every((v) => v.trim() !== '' && Number.isFinite(Number(v))));

  useEffect(() => {
    if (!match) return;
    const d: Draft = {};
    for (const s of match.slots) {
      if (!s.entryId) continue;
      d[s.entryId] = {
        position: s.position?.toString() ?? '',
        kills: s.kills?.toString() ?? '',
        deaths: s.deaths?.toString() ?? '',
        assists: s.assists?.toString() ?? '',
        score: s.score?.toString() ?? '',
      };
    }
    setDraft(d);
    const det: Record<string, string[][]> = {};
    for (const s of match.slots) {
      if (!s.entryId) continue;
      const base = Array.from({ length: memberCount }, () => Array.from({ length: songCount }, () => ''));
      s.scoreDetails?.forEach((row, i) => {
        if (i >= memberCount) return;
        row.forEach((v, j) => {
          if (j < songCount && v !== null && v !== undefined) base[i][j] = String(v);
        });
      });
      det[s.entryId] = base;
    }
    setDetails(det);
    setNotes(match.notes ?? '');
    setReason('');
    setStation(match.station ?? '');
  }, [match, memberCount, songCount]);

  if (!match) return null;

  const set = (entryId: string, key: keyof Draft[string], value: string) =>
    setDraft((d) => ({ ...d, [entryId]: { ...d[entryId], [key]: value } }));

  const positions = Object.values(draft).map((d) => d.position).filter(Boolean);
  const duplicatedPosition = new Set(positions).size !== positions.length;
  const scores = players.map((p) => (byMember ? detailSum(p.entryId!) : num(draft[p.entryId!]?.score ?? '')));
  const oneVsOneTie =
    oneVsOne &&
    stageType !== 'ROUND_ROBIN' &&
    scores[0] !== null &&
    scores[0] === scores[1] &&
    (!byMember || players.every((p) => detailsComplete(p.entryId!)));

  const results = (): SlotResultInput[] =>
    players.map((p) => {
      const d = draft[p.entryId!];
      return {
        entryId: p.entryId!,
        position: showPosition ? num(d.position) : null,
        kills: ts.kills ? num(d.kills) : null,
        deaths: ts.deaths ? num(d.deaths) : null,
        assists: ts.assists ? num(d.assists) : null,
        score: byMember ? detailSum(p.entryId!) : showScore ? num(d.score) : null,
        ...(byMember
          ? {
              scoreDetails: (details[p.entryId!] ?? emptyDetails()).map((row) =>
                row.map((v) => (v.trim() === '' ? null : Number(v))),
              ),
            }
          : {}),
      };
    });

  const complete = players.every((p) => {
    const d = draft[p.entryId!];
    if (!d) return false;
    if (byMember) return detailsComplete(p.entryId!);
    if (oneVsOne) return d.score.trim() !== '';
    if (view.scoring.mode === 'POSITION_TABLE') return d.position.trim() !== '';
    if (view.scoring.mode === 'KILLS') return d.kills.trim() !== '';
    if (view.scoring.mode === 'RAW_POINTS') return d.score.trim() !== '';
    return true;
  });

  const save = async (confirm: boolean) => {
    setSaving(true);
    try {
      const res = await tournamentsApi.saveResults(match.id, {
        results: results(),
        confirm,
        notes: notes.trim() || undefined,
        correctionReason: isCorrection ? reason.trim() : undefined,
      });
      if ((station || null) !== (match.station || null)) {
        await tournamentsApi.updateMatch(match.id, { station: station.trim() || null });
      }
      toast.success(confirm ? 'Resultado confirmado' : 'Resultado provisional guardado');
      onSaved(res.advance);
      onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const setStatus = async (status: 'IN_PROGRESS' | 'CANCELLED' | 'PENDING') => {
    try {
      const res = await tournamentsApi.updateMatch(match.id, { status });
      toast.success(`Partida: ${MATCH_STATUS_LABEL[status].toLowerCase()}`);
      onSaved(res.advance);
      if (status === 'CANCELLED') onOpenChange(false);
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const canCorrect = hasPermission('tournaments.results_correct');
  const blocked = isCorrection && !canCorrect;

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{match.label}</DialogTitle>
            <DialogDescription>
              {MATCH_STATUS_LABEL[match.status]}
              {match.resultStatus === 'PROVISIONAL' ? ' · resultado provisional' : ''}
              {match.resultStatus === 'CONFIRMED' ? ' · resultado confirmado' : ''}
              {!oneVsOne ? ` · ${SCORING_LABEL[view.scoring.mode]}` : ''}
            </DialogDescription>
          </DialogHeader>

          {match.status === 'PENDING' || match.status === 'IN_PROGRESS' ? (
            <div className="flex flex-wrap gap-2">
              {match.status === 'PENDING' ? (
                <Button size="sm" variant="secondary" onClick={() => setStatus('IN_PROGRESS')}>
                  <Play className="h-3.5 w-3.5" /> Iniciar partida
                </Button>
              ) : null}
              {match.resultStatus === 'NONE' && stageType === 'POINTS' ? (
                <Button size="sm" variant="ghost" onClick={() => setCancelOpen(true)}>
                  <Ban className="h-3.5 w-3.5" /> Cancelar partida
                </Button>
              ) : null}
            </div>
          ) : null}

          {players.length === 0 ? (
            <p className="text-sm text-muted-foreground">Esta partida aún no tiene participantes asignados.</p>
          ) : byMember ? (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Captura los puntos de cada integrante en cada una de las {songCount} canciones. El total de la pareja
                es la suma de los puntos de ambos integrantes.
              </p>
              {players.map((p) => {
                const id = p.entryId!;
                const grid = details[id] ?? emptyDetails();
                const people = memberNames(id);
                return (
                  <div key={id} className="rounded-xl border border-border p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold break-words">{names.get(id) ?? '—'}</p>
                      <p className="shrink-0 text-sm">
                        Total: <span className="font-bold tabular-nums">{detailSum(id).toLocaleString('es-MX')}</span>
                      </p>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="text-left text-xs uppercase text-muted-foreground">
                            <th scope="col" className="py-1 pr-2">Integrante</th>
                            {Array.from({ length: songCount }, (_, s) => (
                              <th key={s} scope="col" className="py-1 px-1 w-28">Canción {s + 1}</th>
                            ))}
                            <th scope="col" className="py-1 pl-2 w-24 text-right">Suma</th>
                          </tr>
                        </thead>
                        <tbody>
                          {grid.map((row, m) => (
                            <tr key={m} className="border-t border-border">
                              <td className="py-1 pr-2 break-words">{people[m]}</td>
                              {row.map((v, s) => (
                                <td key={s} className="py-1 px-1">
                                  <Input
                                    type="number"
                                    inputMode="numeric"
                                    min={0}
                                    className="h-9"
                                    aria-label={`Puntos de ${people[m]} en la canción ${s + 1}`}
                                    value={v}
                                    disabled={blocked}
                                    onChange={(e) =>
                                      setDetails((prev) => {
                                        const current = (prev[id] ?? emptyDetails()).map((r) => [...r]);
                                        current[m][s] = e.target.value;
                                        return { ...prev, [id]: current };
                                      })
                                    }
                                  />
                                </td>
                              ))}
                              <td className="py-1 pl-2 text-right tabular-nums font-medium">
                                {row.reduce((sum, x) => sum + (x.trim() === '' ? 0 : Number(x) || 0), 0).toLocaleString('es-MX')}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs uppercase text-muted-foreground">
                    <th scope="col" className="py-1.5 pr-2">Participante</th>
                    {showPosition ? <th scope="col" className="py-1.5 px-1 w-20">Lugar</th> : null}
                    {showScore ? <th scope="col" className="py-1.5 px-1 w-24">{oneVsOne ? 'Marcador' : 'Puntos'}</th> : null}
                    {!oneVsOne && ts.kills ? <th scope="col" className="py-1.5 px-1 w-20">Bajas</th> : null}
                    {!oneVsOne && ts.deaths ? <th scope="col" className="py-1.5 px-1 w-20">Muertes</th> : null}
                    {!oneVsOne && ts.assists ? <th scope="col" className="py-1.5 px-1 w-20">Asist.</th> : null}
                  </tr>
                </thead>
                <tbody>
                  {players.map((p) => {
                    const id = p.entryId!;
                    const d = draft[id] ?? { position: '', kills: '', deaths: '', assists: '', score: '' };
                    const name = names.get(id) ?? '—';
                    const cell = (key: keyof typeof d, label: string) => (
                      <td className="py-1 px-1">
                        <Input
                          type="number"
                          inputMode="numeric"
                          min={key === 'position' ? 1 : 0}
                          max={key === 'position' ? players.length : undefined}
                          className="h-9"
                          aria-label={`${label} de ${name}`}
                          value={d[key]}
                          disabled={blocked}
                          onChange={(e) => set(id, key, e.target.value)}
                        />
                      </td>
                    );
                    return (
                      <tr key={id} className="border-t border-border">
                        <td className="py-1 pr-2 font-medium">{name}</td>
                        {showPosition ? cell('position', 'Lugar') : null}
                        {showScore ? cell('score', oneVsOne ? 'Marcador' : 'Puntos') : null}
                        {!oneVsOne && ts.kills ? cell('kills', 'Bajas') : null}
                        {!oneVsOne && ts.deaths ? cell('deaths', 'Muertes') : null}
                        {!oneVsOne && ts.assists ? cell('assists', 'Asistencias') : null}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {oneVsOne && !blocked ? (
                <div className="mt-2 flex flex-wrap gap-2">
                  {players.map((p, i) => (
                    <Button
                      key={p.entryId}
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setDraft((d) => {
                          const other = players[1 - i].entryId!;
                          return {
                            ...d,
                            [p.entryId!]: { ...d[p.entryId!], score: '1' },
                            [other]: { ...d[other], score: '0' },
                          };
                        })
                      }
                    >
                      Ganó {names.get(p.entryId!)}
                    </Button>
                  ))}
                </div>
              ) : null}
            </div>
          )}

          {duplicatedPosition ? (
            <p className="text-sm text-red-600" role="alert">Dos participantes tienen el mismo lugar.</p>
          ) : null}
          {oneVsOneTie ? (
            <p className="text-sm text-red-600" role="alert">En eliminación no puede haber empate.</p>
          ) : null}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="match-station">Estación</Label>
              <Input id="match-station" value={station} onChange={(e) => setStation(e.target.value)} placeholder="Ej. Consola 1" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="match-notes">Observaciones</Label>
            <Textarea id="match-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          {isCorrection ? (
            <div className={cn('space-y-1.5 rounded-lg border p-3', blocked ? 'border-red-500/30 bg-red-500/5' : 'border-amber-500/30 bg-amber-500/5')}>
              {blocked ? (
                <p className="text-sm text-red-700">
                  Este resultado ya está confirmado. Corregirlo requiere el permiso de corrección de resultados.
                </p>
              ) : (
                <>
                  <Label htmlFor="match-reason">Motivo de la corrección (obligatorio)</Label>
                  <Input id="match-reason" value={reason} onChange={(e) => setReason(e.target.value)} />
                </>
              )}
            </div>
          ) : null}

          <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
            {!isCorrection ? (
              <Button
                variant="outline"
                disabled={saving || duplicatedPosition || players.length === 0}
                onClick={() => save(false)}
              >
                <Save className="h-4 w-4" /> Guardar provisional
              </Button>
            ) : null}
            <Button
              disabled={
                saving || blocked || !complete || duplicatedPosition || oneVsOneTie || (isCorrection && !reason.trim())
              }
              onClick={() => save(true)}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              {isCorrection ? 'Guardar corrección' : 'Confirmar resultado'}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={cancelOpen}
        onOpenChange={setCancelOpen}
        title="¿Cancelar partida?"
        description="La partida no contará para la tabla."
        confirmLabel="Cancelar partida"
        cancelLabel="Volver"
        onConfirm={() => setStatus('CANCELLED')}
      />
    </>
  );
}
