import { AttendanceMethod, FieldType, ParticipantType, Role, Sex } from '@prisma/client';

export const EXPORT_FORMAT = 'lrjas-asistencias-export';
export const EXPORT_VERSION = 1;

export type ExportStake = {
  name: string;
  active: boolean;
};

export type ExportWard = {
  name: string;
  stakeName: string;
  active: boolean;
};

export type ExportEvent = {
  name: string;
  active: boolean;
  sortOrder: number;
};

export type ExportFieldDefinition = {
  name: string;
  label: string;
  type: FieldType;
  required: boolean;
  active: boolean;
};

export type ExportParticipant = {
  code: string;
  firstName: string;
  middleName: string | null;
  lastName: string;
  motherLastName: string;
  age: number;
  birthDate: string;
  sex: Sex;
  type: ParticipantType;
  visitorStake: string | null;
  city: string | null;
  state: string | null;
  stakeName: string;
  wardName: string;
  active: boolean;
  dynamicFields: Record<string, boolean>;
};

export type ExportAttendance = {
  code: string;
  dateMexico: string;
  eventName: string;
  method: AttendanceMethod;
  createdAt: string;
};

export type ExportAdmin = {
  username: string;
  password: string;
  name: string;
  role: Role;
};

export type AsistenciasExportPayload = {
  format: typeof EXPORT_FORMAT;
  version: typeof EXPORT_VERSION;
  exportedAt: string;
  stakes: ExportStake[];
  wards: ExportWard[];
  events: ExportEvent[];
  fieldDefinitions: ExportFieldDefinition[];
  participants: ExportParticipant[];
  attendances: ExportAttendance[];
  admins: ExportAdmin[];
};

export type ImportCounters = {
  created: number;
  updated: number;
  skipped: number;
};

export type ImportSummary = {
  stakes: ImportCounters;
  wards: ImportCounters;
  events: ImportCounters;
  fieldDefinitions: ImportCounters;
  participants: ImportCounters;
  attendances: ImportCounters;
  admins: ImportCounters;
  errors: string[];
};
