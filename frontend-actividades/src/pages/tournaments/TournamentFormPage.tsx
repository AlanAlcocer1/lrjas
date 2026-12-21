import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import {
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react';
import { tournamentsApi } from '@/services/tournaments';
import type {
  GameSettingField,
  PersonRef,
  Prize,
  RegistrationMode,
  ScoringMode,
  StageConfig,
  StageType,
  TeamFormation,
  Tiebreaker,
  TournamentConfig,
  TournamentEventListItem,
  TournamentFormat,
  TournamentModality,
  TournamentPayload,
  TournamentTemplate,
  ValidationResult,
} from '@/types/tournaments';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Skeleton } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { PersonChip, PersonSearch } from '@/components/tournaments/PersonPicker';
import { useAuth } from '@/hooks/useAuth';
import { cn, getErrorMessage } from '@/lib/utils';
import {
  FORMAT_HELP,
  FORMAT_LABEL,
  DEFAULT_TOURNAMENT_RULES,
  MODALITY_LABEL,
  SCORING_LABEL,
  STAGE_TYPE_LABEL,
  TIEBREAKER_LABEL,
  formatMinutes,
} from '@/lib/tournaments';

const STEPS = ['Plantilla', 'Información', 'Modalidad', 'Formato', 'Puntuación y juego', 'Confirmar'] as const;
const ALL_TIEBREAKERS = Object.keys(TIEBREAKER_LABEL) as Tiebreaker[];

const EMPTY_CONFIG: TournamentConfig = {
  stages: [],
  scoring: { mode: 'POSITION_TABLE', positionPoints: [10, 7, 5, 3, 2, 1], winPoints: 3, drawPoints: 1, lossPoints: 0 },
  tiebreakers: ['WINS', 'BEST_POSITION', 'TIEBREAKER_MATCH'],
  matchDurationMin: 15,
  gameSettings: {},
  trackStats: { kills: false, deaths: false, assists: false, position: true, score: false },
};

function Field({ label, htmlFor, hint, children }: { label: string; htmlFor?: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

function NumberInput({
  value,
  onChange,
  min = 0,
  max,
  id,
  disabled,
}: {
  value: number | null | undefined;
  onChange: (v: number | null) => void;
  min?: number;
  max?: number;
  id?: string;
  disabled?: boolean;
}) {
  return (
    <Input
      id={id}
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      disabled={disabled}
      value={value ?? ''}
      onChange={(e) => onChange(e.target.value === '' ? null : Number(e.target.value))}
    />
  );
}

export function TournamentFormPage() {
  const { id } = useParams();
  const editing = !!id;
  const navigate = useNavigate();
  const { user } = useAuth();

  const [step, setStep] = useState(editing ? 1 : 0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [templates, setTemplates] = useState<TournamentTemplate[]>([]);
  const [events, setEvents] = useState<TournamentEventListItem[]>([]);
  const [locked, setLocked] = useState(false);

  const [templateKey, setTemplateKey] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [game, setGame] = useState('');
  const [description, setDescription] = useState('');
  const [coverImageUrl, setCoverImageUrl] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('19:00');
  const [endTime, setEndTime] = useState('');
  const [location, setLocation] = useState('');
  const [rules, setRules] = useState(editing ? '' : DEFAULT_TOURNAMENT_RULES);
  const [hasBases, setHasBases] = useState(!editing);
  const [prizePlaces, setPrizePlaces] = useState(3);
  const [prizes, setPrizes] = useState<Prize[]>([]);
  const [responsible, setResponsible] = useState<PersonRef | null>(null);
  const [organizers, setOrganizers] = useState<PersonRef[]>([]);
  const [eventId, setEventId] = useState<string>('none');
  const [isPublic, setIsPublic] = useState(true);

  const [modality, setModality] = useState<TournamentModality>('INDIVIDUAL');
  const [teamSize, setTeamSize] = useState(1);
  const [minParticipants, setMinParticipants] = useState(2);
  const [maxParticipants, setMaxParticipants] = useState<number | null>(16);
  const [playersPerMatch, setPlayersPerMatch] = useState(2);
  const [stations, setStations] = useState(1);
  const [registrationMode, setRegistrationMode] = useState<RegistrationMode>('INDIVIDUAL');
  const [teamFormation, setTeamFormation] = useState<TeamFormation>('RANDOM');

  const [format, setFormat] = useState<TournamentFormat>('SINGLE_ELIMINATION');
  const [config, setConfig] = useState<TournamentConfig>(EMPTY_CONFIG);
  const [settingFields, setSettingFields] = useState<GameSettingField[]>([]);
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [validating, setValidating] = useState(false);
  const skipPreset = useRef(false);

  useEffect(() => {
    const jobs: Promise<unknown>[] = [
      tournamentsApi.templates().then(setTemplates),
      tournamentsApi.listEvents().then(setEvents).catch(() => setEvents([])),
    ];
    if (editing && id) {
      jobs.push(
        tournamentsApi.get(id).then((t) => {
          skipPreset.current = true;
          const info = t.tournament;
          setTemplateKey(info.templateKey);
          setName(info.name);
          setGame(info.game);
          setDescription(info.description ?? '');
          setCoverImageUrl(info.coverImageUrl ?? '');
          setStartDate(info.startDate.slice(0, 10));
          setEndDate(info.endDate ? info.endDate.slice(0, 10) : '');
          setStartTime(info.startTime);
          setEndTime(info.endTime ?? '');
          setLocation(info.location ?? '');
          setRules(info.rules ?? '');
          setHasBases(!!info.rules?.trim());
          setPrizePlaces(info.prizePlaces);
          setPrizes(info.prizes ?? []);
          setResponsible(t.responsible);
          setOrganizers(t.organizers);
          setEventId(t.eventId ?? 'none');
          setIsPublic(t.isPublic);
          setModality(info.modality);
          setTeamSize(info.teamSize);
          setMinParticipants(info.minParticipants);
          setMaxParticipants(info.maxParticipants);
          setPlayersPerMatch(info.playersPerMatch);
          setStations(info.stations);
          setRegistrationMode(info.registrationMode);
          setTeamFormation(t.teamFormation);
          setFormat(info.format);
          setConfig(t.config);
          setLocked(!!info.structureConfirmedAt);
        }),
      );
    } else if (user) {
      setResponsible({ id: user.id, code: user.code, name: user.name });
    }
    Promise.all(jobs)
      .catch((err) => toast.error(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [editing, id, user]);

  useEffect(() => {
    if (!templateKey) return;
    const tpl = templates.find((t) => t.key === templateKey);
    if (tpl) setSettingFields(tpl.gameSettingFields);
  }, [templateKey, templates]);

  const entryCount = maxParticipants ?? minParticipants;

  // Preset de etapas al cambiar formato o tamaños (excepto personalizado).
  useEffect(() => {
    if (loading || locked || format === 'CUSTOM') return;
    if (skipPreset.current) {
      skipPreset.current = false;
      return;
    }
    if (!entryCount || entryCount < 2) return;
    const handle = setTimeout(() => {
      tournamentsApi
        .preset(format, entryCount, playersPerMatch)
        .then((r) => setConfig((c) => ({ ...c, stages: r.stages })))
        .catch(() => undefined);
    }, 300);
    return () => clearTimeout(handle);
  }, [format, entryCount, playersPerMatch, loading, locked]);

  // Validación matemática en vivo: el cálculo vive en el backend.
  useEffect(() => {
    if (loading || !config.stages.length || !entryCount) return;
    setValidating(true);
    const handle = setTimeout(() => {
      tournamentsApi
        .validate({ participants: entryCount, playersPerMatch, stations, minParticipants, prizePlaces, config })
        .then(setValidation)
        .catch((err) => toast.error(getErrorMessage(err)))
        .finally(() => setValidating(false));
    }, 400);
    return () => clearTimeout(handle);
  }, [config, entryCount, playersPerMatch, stations, minParticipants, prizePlaces, loading]);

  useEffect(() => {
    setPrizes((prev) =>
      Array.from({ length: prizePlaces }, (_, i) => prev.find((p) => p.place === i + 1) ?? { place: i + 1, description: '' }),
    );
  }, [prizePlaces]);

  const applyTemplate = (tpl: TournamentTemplate | null) => {
    if (!tpl) {
      setTemplateKey(null);
      setSettingFields([]);
      setStep(1);
      return;
    }
    skipPreset.current = true;
    setTemplateKey(tpl.key);
    setName((n) => n || tpl.name);
    setGame(tpl.game);
    setDescription((d) => d || tpl.description);
    setModality(tpl.modality);
    setTeamSize(tpl.teamSize);
    setRegistrationMode(tpl.modality === 'INDIVIDUAL' ? 'INDIVIDUAL' : (tpl.registrationMode ?? 'INDIVIDUAL'));
    setMinParticipants(tpl.minParticipants);
    setMaxParticipants(tpl.maxParticipants);
    setPlayersPerMatch(tpl.playersPerMatch);
    setStations(tpl.stations);
    setPrizePlaces(tpl.prizePlaces);
    setPrizes(tpl.prizes);
    setFormat(tpl.format);
    setConfig(tpl.config);
    setSettingFields(tpl.gameSettingFields);
    setStep(1);
  };

  const updateStage = (i: number, patch: Partial<StageConfig>) =>
    setConfig((c) => ({ ...c, stages: c.stages.map((s, idx) => (idx === i ? { ...s, ...patch } : s)) }));

  const setScoring = (patch: Partial<TournamentConfig['scoring']>) =>
    setConfig((c) => ({ ...c, scoring: { ...c.scoring, ...patch } }));

  const setGameSetting = (key: string, value: unknown) =>
    setConfig((c) => ({ ...c, gameSettings: { ...c.gameSettings, [key]: value } }));

  const moveTiebreaker = (i: number, dir: -1 | 1) =>
    setConfig((c) => {
      const list = [...c.tiebreakers];
      const j = i + dir;
      if (j < 0 || j >= list.length) return c;
      [list[i], list[j]] = [list[j], list[i]];
      return { ...c, tiebreakers: list };
    });

  const canNext = useMemo(() => {
    if (step === 1) return name.trim().length >= 2 && game.trim().length >= 1 && !!startDate && !!startTime;
    if (step === 2) return minParticipants >= 2 && (maxParticipants === null || maxParticipants >= minParticipants) && playersPerMatch >= 2;
    if (step === 3) return config.stages.length > 0 && !!validation?.ok;
    return true;
  }, [step, name, game, startDate, startTime, minParticipants, maxParticipants, playersPerMatch, config.stages.length, validation]);

  const payload = (status?: 'DRAFT' | 'REGISTRATION_OPEN'): TournamentPayload => ({
    name: name.trim(),
    game: game.trim(),
    templateKey,
    description: description.trim() || null,
    coverImageUrl: coverImageUrl.trim() || null,
    startDate,
    endDate: endDate || null,
    startTime,
    endTime: endTime || null,
    location: location.trim() || null,
    rules: hasBases ? rules.trim() || null : null,
    prizes: prizes.filter((p) => p.description.trim()),
    prizePlaces,
    modality,
    teamSize: modality === 'INDIVIDUAL' ? 1 : modality === 'PAIRS' ? 2 : teamSize,
    minParticipants,
    maxParticipants,
    playersPerMatch,
    stations,
    registrationMode: modality === 'INDIVIDUAL' ? 'INDIVIDUAL' : registrationMode,
    teamFormation,
    format,
    config,
    isPublic,
    eventId: eventId === 'none' ? null : eventId,
    responsibleId: responsible?.id ?? null,
    organizerIds: organizers.map((o) => o.id),
    ...(status ? { status } : {}),
  });

  const save = async (status?: 'DRAFT' | 'REGISTRATION_OPEN') => {
    if (hasBases && !rules.trim()) {
      toast.error('Marcaste que el torneo lleva bases. Escribe las bases o desmarca esa opción.');
      return;
    }
    setSaving(true);
    try {
      if (editing && id) {
        await tournamentsApi.update(id, payload());
        toast.success('Torneo actualizado');
        navigate(`/app/torneos/${id}`);
      } else {
        const res = await tournamentsApi.create(payload(status));
        toast.success(status === 'REGISTRATION_OPEN' ? 'Torneo creado con inscripciones abiertas' : 'Torneo guardado como borrador');
        navigate(`/app/torneos/${res.id}`);
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="max-w-2xl mx-auto space-y-3">
        <Skeleton className="h-10 w-1/2" />
        <Skeleton className="h-80" />
      </div>
    );
  }

  const firstStep = editing ? 1 : 0;
  const unit = modality === 'INDIVIDUAL' ? 'jugadores' : modality === 'PAIRS' ? 'parejas' : 'equipos';

  return (
    <div className="space-y-5 max-w-2xl mx-auto">
      <div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => (step === firstStep ? navigate(-1) : setStep((s) => s - 1))}
        >
          <ArrowLeft className="h-4 w-4" />
          Atrás
        </Button>
        <h1 className="text-2xl font-bold mt-2">{editing ? 'Editar torneo' : 'Nuevo torneo'}</h1>
        <p className="text-sm text-muted-foreground">
          Paso {step + 1 - firstStep} de {STEPS.length - firstStep}: {STEPS[step]}
        </p>
      </div>

      <div className="flex gap-1" aria-hidden>
        {STEPS.slice(firstStep).map((_, i) => (
          <div
            key={i}
            className={cn('h-1.5 flex-1 rounded-full transition-colors', i + firstStep <= step ? 'bg-primary' : 'bg-muted')}
          />
        ))}
      </div>

      {locked ? (
        <div className="flex gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-sm text-amber-800">
          <Lock className="h-4 w-4 mt-0.5 shrink-0" />
          La estructura ya está confirmada. Puedes cambiar datos generales, ajustes del juego y duración; para cambiar
          modalidad, formato o etapas, reinicia la estructura desde el detalle del torneo.
        </div>
      ) : null}

      <Card>
        <CardContent className="p-4 sm:p-6 space-y-4">
          {step === 0 && (
            <div className="space-y-3">
              <p className="text-sm text-muted-foreground">
                Empieza con una plantilla (puedes modificar todo antes de crear) o desde cero.
              </p>
              {templates.map((tpl) => (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className={cn(
                    'w-full rounded-xl border p-4 text-left transition-colors hover:border-primary hover:bg-muted/50',
                    templateKey === tpl.key ? 'border-primary bg-muted/50' : 'border-border',
                  )}
                >
                  <p className="font-semibold">{tpl.name}</p>
                  <p className="text-sm text-muted-foreground">{tpl.description}</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {tpl.maxParticipants} {tpl.modality === 'PAIRS' ? 'parejas' : tpl.modality === 'TEAMS' ? 'equipos' : 'jugadores'} · {tpl.playersPerMatch} por partida · {FORMAT_LABEL[tpl.format]}
                  </p>
                </button>
              ))}
              <button
                type="button"
                onClick={() => applyTemplate(null)}
                className="w-full rounded-xl border border-dashed border-border p-4 text-left hover:bg-muted/50"
              >
                <p className="font-semibold">Desde cero</p>
                <p className="text-sm text-muted-foreground">Cualquier juego, con tu propio formato.</p>
              </button>
            </div>
          )}

          {step === 1 && (
            <>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Nombre del torneo" htmlFor="t-name">
                  <Input id="t-name" value={name} onChange={(e) => setName(e.target.value)} />
                </Field>
                <Field label="Juego" htmlFor="t-game">
                  <Input id="t-game" value={game} onChange={(e) => setGame(e.target.value)} placeholder="Ej. FIFA, Smash, Uno" />
                </Field>
              </div>
              <Field label="Descripción" htmlFor="t-desc">
                <Textarea id="t-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
              </Field>
              <Field label="Imagen de portada (URL, opcional)" htmlFor="t-cover">
                <Input id="t-cover" value={coverImageUrl} onChange={(e) => setCoverImageUrl(e.target.value)} placeholder="https://…" />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Fecha de inicio" htmlFor="t-date">
                  <Input id="t-date" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                </Field>
                <Field label="Fecha de fin (opcional)" htmlFor="t-end-date">
                  <Input id="t-end-date" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                </Field>
                <Field label="Hora de inicio" htmlFor="t-time">
                  <Input id="t-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </Field>
                <Field label="Hora de fin (opcional)" htmlFor="t-end-time">
                  <Input id="t-end-time" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
                </Field>
              </div>
              <Field label="Lugar" htmlFor="t-loc">
                <Input id="t-loc" value={location} onChange={(e) => setLocation(e.target.value)} />
              </Field>
              <div className="space-y-3 rounded-lg border border-border p-3">
                <label className="flex items-start gap-2.5 text-sm">
                  <Checkbox
                    id="t-has-bases"
                    checked={hasBases}
                    onCheckedChange={(v) => {
                      const on = v === true;
                      setHasBases(on);
                      if (on && !rules.trim()) setRules(DEFAULT_TOURNAMENT_RULES);
                    }}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="font-medium">Este torneo lleva bases</span>
                    <span className="block text-xs text-muted-foreground">
                      Las bases son las reglas del torneo. Si las incluyes, antes de inscribirse cada persona deberá leerlas y aceptarlas.
                    </span>
                  </span>
                </label>
                {hasBases ? (
                  <Field label="Bases del torneo" htmlFor="t-rules">
                    <Textarea id="t-rules" rows={8} value={rules} onChange={(e) => setRules(e.target.value)} />
                  </Field>
                ) : null}
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Lugares premiados" htmlFor="t-places">
                  <NumberInput id="t-places" min={1} max={10} value={prizePlaces} onChange={(v) => setPrizePlaces(Math.max(1, Math.min(10, v ?? 1)))} />
                </Field>
                <Field label="Jornada (opcional)">
                  <Select value={eventId} onValueChange={setEventId}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sin jornada</SelectItem>
                      {events.map((e) => (
                        <SelectItem key={e.id} value={e.id}>
                          {e.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </div>
              <div className="space-y-2">
                <Label>Premios</Label>
                {prizes.map((p, i) => (
                  <div key={p.place} className="flex items-center gap-2">
                    <span className="w-10 text-sm font-semibold">{p.place}.º</span>
                    <Input
                      aria-label={`Premio del lugar ${p.place}`}
                      value={p.description}
                      onChange={(e) =>
                        setPrizes((list) => list.map((x, idx) => (idx === i ? { ...x, description: e.target.value } : x)))
                      }
                      placeholder="Ej. Trofeo y tarjeta de regalo"
                    />
                  </div>
                ))}
              </div>
              <Field label="Responsable" htmlFor="t-resp">
                {responsible ? (
                  <div>
                    <PersonChip person={responsible} onRemove={() => setResponsible(null)} />
                  </div>
                ) : (
                  <PersonSearch id="t-resp" onPick={setResponsible} />
                )}
              </Field>
              <Field label="Organizadores" hint="Pueden administrar este torneo y capturar resultados." htmlFor="t-orgs">
                <div className="flex flex-wrap gap-1.5">
                  {organizers.map((o) => (
                    <PersonChip key={o.id} person={o} onRemove={() => setOrganizers((l) => l.filter((x) => x.id !== o.id))} />
                  ))}
                </div>
                <PersonSearch
                  id="t-orgs"
                  exclude={organizers.map((o) => o.id)}
                  onPick={(p) => setOrganizers((l) => [...l, p])}
                />
              </Field>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={isPublic} onCheckedChange={(v) => setIsPublic(v === true)} />
                Mostrar en la página pública de torneos
              </label>
            </>
          )}

          {step === 2 && (
            <>
              <Field label="Modalidad">
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Modalidad">
                  {(Object.keys(MODALITY_LABEL) as TournamentModality[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      role="radio"
                      aria-checked={modality === m}
                      disabled={locked}
                      onClick={() => {
                        setModality(m);
                        setTeamSize(m === 'INDIVIDUAL' ? 1 : m === 'PAIRS' ? 2 : Math.max(3, teamSize));
                      }}
                      className={cn(
                        'rounded-lg border px-3 py-2 text-sm font-medium transition-colors disabled:opacity-50',
                        modality === m ? 'border-primary bg-primary text-primary-foreground' : 'border-border hover:bg-muted',
                      )}
                    >
                      {MODALITY_LABEL[m]}
                    </button>
                  ))}
                </div>
              </Field>
              {modality === 'TEAMS' ? (
                <Field label="Integrantes por equipo" htmlFor="t-team-size">
                  <NumberInput id="t-team-size" min={2} max={20} disabled={locked} value={teamSize} onChange={(v) => setTeamSize(v ?? 2)} />
                </Field>
              ) : null}
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label={`Mínimo de ${unit}`} htmlFor="t-min">
                  <NumberInput id="t-min" min={2} value={minParticipants} onChange={(v) => setMinParticipants(v ?? 2)} />
                </Field>
                <Field label={`Máximo de ${unit}`} htmlFor="t-max" hint="Vacío = sin límite. Al llenarse, los demás quedan en lista de espera.">
                  <NumberInput id="t-max" min={2} value={maxParticipants} onChange={setMaxParticipants} />
                </Field>
                <Field label={`${unit[0].toUpperCase()}${unit.slice(1)} simultáneos por partida`} htmlFor="t-ppm" hint="2 = 1 vs 1. Más de 2 = partidas por puntos (todos contra todos).">
                  <NumberInput id="t-ppm" min={2} max={64} disabled={locked} value={playersPerMatch} onChange={(v) => setPlayersPerMatch(v ?? 2)} />
                </Field>
                <Field label="Estaciones de juego" htmlFor="t-stations" hint="Consolas o mesas que se usan al mismo tiempo.">
                  <NumberInput id="t-stations" min={1} max={50} value={stations} onChange={(v) => setStations(v ?? 1)} />
                </Field>
              </div>
              {modality !== 'INDIVIDUAL' ? (
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Inscripción">
                    <Select value={registrationMode} onValueChange={(v) => setRegistrationMode(v as RegistrationMode)} disabled={locked}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="INDIVIDUAL">Individual (se arman equipos después)</SelectItem>
                        <SelectItem value="TEAM">Equipos ya formados</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                  {registrationMode === 'INDIVIDUAL' ? (
                    <Field label="Formación de equipos">
                      <Select value={teamFormation} onValueChange={(v) => setTeamFormation(v as TeamFormation)}>
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="RANDOM">Aleatoria</SelectItem>
                          <SelectItem value="MANUAL">Manual</SelectItem>
                        </SelectContent>
                      </Select>
                    </Field>
                  ) : null}
                </div>
              ) : null}
            </>
          )}

          {step === 3 && (
            <>
              <Field label="Formato">
                <Select value={format} onValueChange={(v) => setFormat(v as TournamentFormat)} disabled={locked}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(FORMAT_LABEL) as TournamentFormat[]).map((f) => (
                      <SelectItem key={f} value={f}>
                        {FORMAT_LABEL[f]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">{FORMAT_HELP[format]}</p>
              </Field>

              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <Label>Etapas</Label>
                  {format === 'CUSTOM' && !locked ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setConfig((c) => ({
                          ...c,
                          stages: [
                            ...c.stages,
                            { name: `Etapa ${c.stages.length + 1}`, type: 'POINTS', groupCount: 1, roundsPerGroup: 2, qualifiersPerGroup: 2, resetPoints: true },
                          ],
                        }))
                      }
                    >
                      <Plus className="h-3.5 w-3.5" /> Etapa
                    </Button>
                  ) : null}
                </div>
                {config.stages.map((s, i) => (
                  <StageEditor
                    key={i}
                    stage={s}
                    index={i}
                    isLast={i === config.stages.length - 1}
                    custom={format === 'CUSTOM'}
                    disabled={locked}
                    onChange={(patch) => updateStage(i, patch)}
                    onRemove={() => setConfig((c) => ({ ...c, stages: c.stages.filter((_, idx) => idx !== i) }))}
                  />
                ))}
              </div>

              <Field label="Duración estimada por partida (min)" htmlFor="t-dur">
                <NumberInput id="t-dur" min={1} max={240} value={config.matchDurationMin} onChange={(v) => setConfig((c) => ({ ...c, matchDurationMin: v ?? 1 }))} />
              </Field>

              <ValidationPanel validation={validation} loading={validating} unit={unit} />
            </>
          )}

          {step === 4 && (
            <>
              <Field label="Cómo se puntúa">
                <Select value={config.scoring.mode} onValueChange={(v) => setScoring({ mode: v as ScoringMode })} disabled={locked}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {(Object.keys(SCORING_LABEL) as ScoringMode[]).map((m) => (
                      <SelectItem key={m} value={m}>
                        {SCORING_LABEL[m]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
              {config.scoring.mode === 'POSITION_TABLE' ? (
                <Field label="Puntos por posición" hint="Se capturan posiciones y los puntos se calculan solos.">
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                    {Array.from({ length: Math.max(playersPerMatch, 2) }, (_, i) => (
                      <div key={i} className="space-y-0.5">
                        <span className="text-[11px] text-muted-foreground">{i + 1}.º</span>
                        <Input
                          type="number"
                          aria-label={`Puntos del lugar ${i + 1}`}
                          disabled={locked}
                          value={config.scoring.positionPoints[i] ?? 0}
                          onChange={(e) => {
                            const pts = [...config.scoring.positionPoints];
                            while (pts.length <= i) pts.push(0);
                            pts[i] = Number(e.target.value) || 0;
                            setScoring({ positionPoints: pts });
                          }}
                        />
                      </div>
                    ))}
                  </div>
                </Field>
              ) : null}
              {config.scoring.mode === 'WIN_LOSS' ? (
                <div className="grid grid-cols-3 gap-2">
                  {(['winPoints', 'drawPoints', 'lossPoints'] as const).map((k) => (
                    <Field key={k} label={k === 'winPoints' ? 'Victoria' : k === 'drawPoints' ? 'Empate' : 'Derrota'}>
                      <NumberInput disabled={locked} value={config.scoring[k]} onChange={(v) => setScoring({ [k]: v ?? 0 })} />
                    </Field>
                  ))}
                </div>
              ) : null}

              <div className="space-y-2">
                <Label>Estadísticas a capturar</Label>
                <div className="flex flex-wrap gap-4">
                  {(
                    [
                      ['position', 'Posición'],
                      ['kills', 'Bajas'],
                      ['deaths', 'Muertes'],
                      ['assists', 'Asistencias'],
                      ['score', 'Marcador'],
                    ] as const
                  ).map(([k, label]) => (
                    <label key={k} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        disabled={locked}
                        checked={config.trackStats[k]}
                        onCheckedChange={(v) => setConfig((c) => ({ ...c, trackStats: { ...c.trackStats, [k]: v === true } }))}
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <Label>Criterios de desempate (en orden)</Label>
                <ol className="space-y-1.5">
                  {config.tiebreakers.map((tb, i) => (
                    <li key={tb} className="flex items-center gap-2 rounded-lg border border-border px-3 py-1.5 text-sm">
                      <span className="w-5 text-muted-foreground">{i + 1}.</span>
                      <span className="flex-1">{TIEBREAKER_LABEL[tb]}</span>
                      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={locked || i === 0} onClick={() => moveTiebreaker(i, -1)} aria-label="Subir">
                        <ArrowUp className="h-3.5 w-3.5" />
                      </Button>
                      <Button size="icon" variant="ghost" className="h-7 w-7" disabled={locked || i === config.tiebreakers.length - 1} onClick={() => moveTiebreaker(i, 1)} aria-label="Bajar">
                        <ArrowDown className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="h-7 w-7"
                        disabled={locked}
                        onClick={() => setConfig((c) => ({ ...c, tiebreakers: c.tiebreakers.filter((x) => x !== tb) }))}
                        aria-label={`Quitar ${TIEBREAKER_LABEL[tb]}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  ))}
                </ol>
                {!locked && ALL_TIEBREAKERS.some((t) => !config.tiebreakers.includes(t)) ? (
                  <Select value="" onValueChange={(v) => setConfig((c) => ({ ...c, tiebreakers: [...c.tiebreakers, v as Tiebreaker] }))}>
                    <SelectTrigger>
                      <SelectValue placeholder="Agregar criterio…" />
                    </SelectTrigger>
                    <SelectContent>
                      {ALL_TIEBREAKERS.filter((t) => !config.tiebreakers.includes(t)).map((t) => (
                        <SelectItem key={t} value={t}>
                          {TIEBREAKER_LABEL[t]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : null}
              </div>

              <GameSettingsEditor fields={settingFields} values={config.gameSettings} onChange={setGameSetting} />
            </>
          )}

          {step === 5 && (
            <div className="space-y-3 text-sm">
              <SummaryRow label="Torneo" value={`${name} · ${game}`} />
              <SummaryRow label="Fecha" value={`${startDate} · ${startTime}${endTime ? `–${endTime}` : ''}`} />
              {location ? <SummaryRow label="Lugar" value={location} /> : null}
              <SummaryRow
                label="Modalidad"
                value={`${MODALITY_LABEL[modality]}${modality === 'TEAMS' ? ` de ${teamSize}` : ''} · ${minParticipants}–${maxParticipants ?? '∞'} ${unit} · ${playersPerMatch} por partida · ${stations} estación(es)`}
              />
              <SummaryRow label="Formato" value={FORMAT_LABEL[format]} />
              <SummaryRow label="Etapas" value={config.stages.map((s) => s.name).join(' → ')} />
              <SummaryRow label="Puntuación" value={SCORING_LABEL[config.scoring.mode]} />
              <SummaryRow label="Desempate" value={config.tiebreakers.map((t) => TIEBREAKER_LABEL[t]).join(', ') || '—'} />
              {responsible ? <SummaryRow label="Responsable" value={responsible.name} /> : null}
              {validation ? (
                <SummaryRow
                  label="Estimado"
                  value={`${validation.totalMatches} partidas · ${formatMinutes(validation.estimatedMinutes)}`}
                />
              ) : null}
              <ValidationPanel validation={validation} loading={validating} unit={unit} compact />
            </div>
          )}
        </CardContent>
      </Card>

      {step > 0 ? (
        <div className="flex flex-wrap justify-end gap-2">
          {step < STEPS.length - 1 ? (
            <Button onClick={() => setStep((s) => s + 1)} disabled={!canNext}>
              Siguiente
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : editing ? (
            <Button onClick={() => save()} disabled={saving || !validation?.ok}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
              Guardar cambios
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={() => save('DRAFT')} disabled={saving || !validation?.ok}>
                Guardar borrador
              </Button>
              <Button onClick={() => save('REGISTRATION_OPEN')} disabled={saving || !validation?.ok}>
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                Crear y abrir inscripciones
              </Button>
            </>
          )}
        </div>
      ) : null}
    </div>
  );
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-3">
      <span className="w-28 shrink-0 text-muted-foreground">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

function StageEditor({
  stage,
  index,
  isLast,
  custom,
  disabled,
  onChange,
  onRemove,
}: {
  stage: StageConfig;
  index: number;
  isLast: boolean;
  custom: boolean;
  disabled: boolean;
  onChange: (patch: Partial<StageConfig>) => void;
  onRemove: () => void;
}) {
  const bracket = stage.type === 'SINGLE_ELIM' || stage.type === 'DOUBLE_ELIM';
  return (
    <div className="rounded-xl border border-border p-3 space-y-3">
      <div className="flex items-center gap-2">
        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-muted text-xs font-semibold">{index + 1}</span>
        <Input
          aria-label={`Nombre de la etapa ${index + 1}`}
          value={stage.name}
          disabled={disabled}
          onChange={(e) => onChange({ name: e.target.value })}
          className="h-8"
        />
        {custom && !disabled ? (
          <Button size="icon" variant="ghost" className="h-8 w-8 shrink-0" onClick={onRemove} aria-label="Quitar etapa">
            <Trash2 className="h-4 w-4" />
          </Button>
        ) : null}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tipo">
          <Select value={stage.type} onValueChange={(v) => onChange({ type: v as StageType })} disabled={disabled || !custom}>
            <SelectTrigger className="h-9">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(Object.keys(STAGE_TYPE_LABEL) as StageType[]).map((t) => (
                <SelectItem key={t} value={t}>
                  {STAGE_TYPE_LABEL[t]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        {!bracket ? (
          <>
            <Field label="Número de grupos">
              <NumberInput min={1} disabled={disabled} value={stage.groupCount ?? 1} onChange={(v) => onChange({ groupCount: v ?? 1 })} />
            </Field>
            {stage.type === 'POINTS' ? (
              <Field label="Partidas por grupo">
                <NumberInput min={1} disabled={disabled} value={stage.roundsPerGroup ?? 1} onChange={(v) => onChange({ roundsPerGroup: v ?? 1 })} />
              </Field>
            ) : (
              <Field label="Vueltas">
                <NumberInput min={1} max={4} disabled={disabled} value={stage.legs ?? 1} onChange={(v) => onChange({ legs: v ?? 1 })} />
              </Field>
            )}
            {!isLast ? (
              <Field label="Clasifican por grupo">
                <NumberInput min={1} disabled={disabled} value={stage.qualifiersPerGroup ?? 1} onChange={(v) => onChange({ qualifiersPerGroup: v ?? 1 })} />
              </Field>
            ) : null}
          </>
        ) : null}
      </div>
      <div className="flex flex-wrap gap-4">
        {index > 0 && stage.type === 'POINTS' ? (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              disabled={disabled}
              checked={stage.resetPoints !== false}
              onCheckedChange={(v) => onChange({ resetPoints: v === true })}
            />
            Reiniciar puntos en esta etapa
          </label>
        ) : null}
        {stage.type === 'SINGLE_ELIM' ? (
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              disabled={disabled}
              checked={!!stage.thirdPlaceMatch}
              onCheckedChange={(v) => onChange({ thirdPlaceMatch: v === true })}
            />
            Partido por el tercer lugar
          </label>
        ) : null}
      </div>
    </div>
  );
}

function ValidationPanel({
  validation,
  loading,
  unit,
  compact,
}: {
  validation: ValidationResult | null;
  loading: boolean;
  unit: string;
  compact?: boolean;
}) {
  if (!validation) {
    return loading ? <Skeleton className="h-20" /> : null;
  }
  return (
    <div className={cn('space-y-2 rounded-xl border p-3', validation.ok ? 'border-leaf/30 bg-leaf/5' : 'border-red-500/30 bg-red-500/5')} aria-live="polite">
      <div className="flex items-center gap-2 text-sm font-medium">
        {loading ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : validation.ok ? (
          <CheckCircle2 className="h-4 w-4 text-leaf-dark" />
        ) : (
          <AlertTriangle className="h-4 w-4 text-red-600" />
        )}
        {validation.ok ? 'La estructura es viable' : 'La estructura no es viable'}
        <span className="ml-auto text-xs font-normal text-muted-foreground">
          {validation.totalMatches} partidas · {formatMinutes(validation.estimatedMinutes)}
        </span>
      </div>
      {validation.errors.map((e) => (
        <p key={e} className="text-sm text-red-700">• {e}</p>
      ))}
      {validation.warnings.map((w) => (
        <p key={w} className="text-sm text-amber-700">• {w}</p>
      ))}
      {validation.suggestions.map((s) => (
        <p key={s} className="flex gap-1.5 text-sm text-muted-foreground">
          <Lightbulb className="h-4 w-4 shrink-0 mt-0.5" /> {s}
        </p>
      ))}
      {!compact && validation.plan.length ? (
        <ul className="space-y-1 pt-1 text-xs text-muted-foreground">
          {validation.plan.map((p) => (
            <li key={p.index}>
              <span className="font-medium text-foreground">{p.name}:</span> {p.inputCount} {unit}
              {p.groupSizes.length > 1 ? ` en ${p.groupSizes.length} grupos (${p.groupSizes.join(', ')})` : ''} ·{' '}
              {p.matches} partidas{p.byes ? ` · ${p.byes} BYE` : ''}
              {p.advancing ? ` · avanzan ${p.advancing}` : ''}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

function GameSettingsEditor({
  fields,
  values,
  onChange,
}: {
  fields: GameSettingField[];
  values: Record<string, unknown>;
  onChange: (key: string, value: unknown) => void;
}) {
  const [newKey, setNewKey] = useState('');
  const extraKeys = Object.keys(values).filter((k) => !fields.some((f) => f.key === k));
  return (
    <div className="space-y-3">
      <Label>Configuración del juego</Label>
      {fields.map((f) => {
        const v = values[f.key];
        const inputId = `gs-${f.key}`;
        if (f.type === 'boolean') {
          return (
            <label key={f.key} className="flex items-center gap-2 text-sm">
              <Checkbox checked={v === true} onCheckedChange={(c) => onChange(f.key, c === true)} />
              {f.label}
            </label>
          );
        }
        return (
          <Field key={f.key} label={f.label} htmlFor={inputId} hint={f.help}>
            {f.type === 'select' ? (
              <Select value={String(v ?? '')} onValueChange={(x) => onChange(f.key, x)}>
                <SelectTrigger id={inputId}>
                  <SelectValue placeholder="Elegir…" />
                </SelectTrigger>
                <SelectContent>
                  {f.options?.map((o) => (
                    <SelectItem key={o} value={o}>
                      {o}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : f.type === 'list' ? (
              <Textarea
                id={inputId}
                rows={3}
                value={Array.isArray(v) ? (v as string[]).join('\n') : ''}
                onChange={(e) => onChange(f.key, e.target.value.split('\n').map((s) => s.trim()).filter(Boolean))}
                placeholder="Uno por línea"
              />
            ) : f.type === 'number' ? (
              <NumberInput id={inputId} value={typeof v === 'number' ? v : null} onChange={(x) => onChange(f.key, x)} />
            ) : (
              <Input id={inputId} value={String(v ?? '')} onChange={(e) => onChange(f.key, e.target.value)} />
            )}
          </Field>
        );
      })}
      {extraKeys.map((k) => (
        <div key={k} className="flex items-center gap-2">
          <span className="w-32 truncate text-sm">{k}</span>
          <Input value={String(values[k] ?? '')} onChange={(e) => onChange(k, e.target.value)} aria-label={k} />
        </div>
      ))}
      <div className="flex gap-2">
        <Input value={newKey} onChange={(e) => setNewKey(e.target.value)} placeholder="Otro ajuste (ej. Mapa)" aria-label="Nuevo ajuste del juego" />
        <Button
          variant="outline"
          disabled={!newKey.trim()}
          onClick={() => {
            onChange(newKey.trim(), '');
            setNewKey('');
          }}
        >
          <Plus className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
