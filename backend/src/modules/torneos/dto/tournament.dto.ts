import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import {
  TournamentFormat,
  TournamentMatchStatus,
  TournamentModality,
  TournamentRegistrationMode,
  TournamentStatus,
  TournamentTeamFormation,
} from '@prisma/client';

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

export class PrizeDto {
  @IsInt()
  @Min(1)
  @Max(100)
  place: number;

  @IsString()
  @MaxLength(300)
  description: string;
}

/** Crear y editar comparten DTO; en creación el servicio exige nombre, juego, fecha y hora. */
export class UpsertTournamentDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  game?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  templateKey?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  coverImageUrl?: string | null;

  @IsOptional()
  @IsDateString()
  startDate?: string;

  @IsOptional()
  @IsDateString()
  endDate?: string | null;

  @IsOptional()
  @Matches(TIME, { message: 'Hora inválida (HH:mm)' })
  startTime?: string;

  @IsOptional()
  @Matches(TIME, { message: 'Hora inválida (HH:mm)' })
  endTime?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(20000)
  rules?: string | null;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @ValidateNested({ each: true })
  @Type(() => PrizeDto)
  prizes?: PrizeDto[];

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(50)
  prizePlaces?: number;

  @IsOptional()
  @IsEnum(TournamentModality)
  modality?: TournamentModality;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(50)
  teamSize?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(1024)
  minParticipants?: number;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(1024)
  maxParticipants?: number | null;

  @IsOptional()
  @IsInt()
  @Min(2)
  @Max(100)
  playersPerMatch?: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  stations?: number;

  @IsOptional()
  @IsEnum(TournamentRegistrationMode)
  registrationMode?: TournamentRegistrationMode;

  @IsOptional()
  @IsEnum(TournamentTeamFormation)
  teamFormation?: TournamentTeamFormation;

  @IsOptional()
  @IsEnum(TournamentFormat)
  format?: TournamentFormat;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;

  @IsOptional()
  @IsUUID()
  eventId?: string | null;

  @IsOptional()
  @IsUUID()
  responsibleId?: string | null;

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  organizerIds?: string[];

  @IsOptional()
  @IsIn(['DRAFT', 'REGISTRATION_OPEN'])
  status?: 'DRAFT' | 'REGISTRATION_OPEN';
}

export class ValidateConfigDto {
  @IsInt()
  @Min(0)
  @Max(1024)
  participants: number;

  @IsInt()
  @Min(2)
  @Max(100)
  playersPerMatch: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  stations?: number;

  @IsOptional()
  @IsInt()
  minParticipants?: number;

  @IsOptional()
  @IsInt()
  prizePlaces?: number;

  @IsOptional()
  @IsEnum(TournamentFormat)
  format?: TournamentFormat;

  @IsOptional()
  @IsObject()
  config?: Record<string, unknown>;
}

export class SetStatusDto {
  @IsEnum(TournamentStatus)
  status: TournamentStatus;
}

export class AddPlayerDto {
  @IsOptional()
  @IsUUID()
  participantId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(10)
  code?: string;

  /** Invitado externo (sin cuenta). */
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  alias?: string;
}

export class UpdatePlayerDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  alias?: string | null;
}

export class CheckInDto {
  @IsOptional()
  @IsBoolean()
  undo?: boolean;
}

export class RenameEntryDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;
}

export class TeamInputDto {
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;

  @IsArray()
  @IsUUID('all', { each: true })
  playerIds: string[];
}

export class FormTeamsDto {
  @IsIn(['RANDOM', 'MANUAL'])
  mode: 'RANDOM' | 'MANUAL';

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => TeamInputDto)
  teams?: TeamInputDto[];
}

export class StructurePreviewDto {
  @IsOptional()
  @IsBoolean()
  random?: boolean;

  @IsOptional()
  @IsBoolean()
  onlyCheckedIn?: boolean;
}

export class StructureConfirmDto {
  /** Fase de grupos: IDs de inscripciones por grupo (en orden). */
  @IsOptional()
  @IsArray()
  groups?: string[][];

  /** Llaves: IDs en orden de siembra. */
  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  seeds?: string[];

  @IsOptional()
  @IsBoolean()
  onlyCheckedIn?: boolean;
}

export class SlotResultDto {
  @IsUUID()
  entryId: string;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(100)
  position?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  kills?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  deaths?: number | null;

  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(10000)
  assists?: number | null;

  @IsOptional()
  @IsNumber()
  @Min(-100000)
  @Max(10000000)
  score?: number | null;

  /** Puntos de cada integrante en cada canción: details[integrante][canción]. */
  @IsOptional()
  @IsArray()
  scoreDetails?: (number | null)[][] | null;
}

export class SaveResultsDto {
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => SlotResultDto)
  results: SlotResultDto[];

  /** false = provisional; true = definitivo (dispara el avance de etapa). */
  @IsBoolean()
  confirm: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string;

  /** Obligatorio al corregir un resultado ya confirmado. */
  @IsOptional()
  @IsString()
  @MaxLength(500)
  correctionReason?: string;
}

export class UpdateMatchDto {
  @IsOptional()
  @IsEnum(TournamentMatchStatus)
  status?: TournamentMatchStatus;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  station?: string | null;

  @IsOptional()
  @IsDateString()
  scheduledAt?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class TiebreakDto {
  @IsIn(['MANUAL', 'MATCH'])
  mode: 'MANUAL' | 'MATCH';

  /** MANUAL: orden final (mejor primero). MATCH: quiénes juegan el desempate. */
  @IsArray()
  @IsUUID('all', { each: true })
  entryIds: string[];
}

export class PublicRegisterDto {
  @IsString()
  @MinLength(1)
  @MaxLength(10)
  code: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  alias?: string;

  /** Solo torneos con inscripción por equipos. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  teamName?: string;

  @IsOptional()
  @IsArray()
  @ArrayMaxSize(50)
  @IsString({ each: true })
  memberCodes?: string[];

  /** Obligatorio si el torneo tiene reglas publicadas. */
  @IsOptional()
  @IsBoolean()
  acceptedRules?: boolean;
}

export class UpsertTournamentEventDto {
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsString()
  @MaxLength(5000)
  description?: string | null;

  @IsOptional()
  @IsDateString()
  date?: string;

  @IsOptional()
  @Matches(TIME, { message: 'Hora inválida (HH:mm)' })
  startTime?: string;

  @IsOptional()
  @Matches(TIME, { message: 'Hora inválida (HH:mm)' })
  endTime?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string | null;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  coverImageUrl?: string | null;

  @IsOptional()
  @IsBoolean()
  allowMultipleTournaments?: boolean;

  @IsOptional()
  @IsArray()
  @IsUUID('all', { each: true })
  tournamentIds?: string[];
}
