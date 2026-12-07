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
    setNotes(match.notes ?? '');
    setReason('');
    setStation(match.station ?? '');
  }, [match]);

  if (!match) return null;

  const set = (entryId: string, key: keyof Draft[string], value: string) =>
    setDraft((d) => ({ ...d, [entryId]: { ...d[entryId], [key]: value } }));

  const positions = Object.values(draft).map((d) => d.position).filter(Boolean);
  const duplicatedPosition = new Set(positions).size !== positions.length;
  const scores = players.map((p) => num(draft[p.entryId!]?.score ?? ''));
  const oneVsOneTie = oneVsOne && stageType !== 'ROUND_ROBIN' && scores[0] !== null && scores[0] === scores[1];

  const results = (): SlotResultInput[] =>
    players.map((p) => {
      const d = draft[p.entryId!];
      return {
        entryId: p.entryId!,
        position: showPosition ? num(d.position) : null,
        kills: ts.kills ? num(d.kills) : null,
        deaths: ts.deaths ? num(d.deaths) : null,
        assists: ts.assists ? num(d.assists) : null,
        score: showScore ? num(d.score) : null,
      };
    });

  const complete = players.every((p) => {
    const d = draft[p.entryId!];
    if (!d) return false;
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
