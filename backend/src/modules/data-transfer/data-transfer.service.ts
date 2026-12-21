import { BadRequestException, Injectable } from '@nestjs/common';
import {
  AttendanceMethod,
  FieldType,
  ParticipantType,
  Prisma,
  Role,
  Sex,
} from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { mexicoDateKey } from '../../common/mexico-time';
import {
  AsistenciasExportPayload,
  EXPORT_FORMAT,
  EXPORT_VERSION,
  ExportAdmin,
  ExportAttendance,
  ExportEvent,
  ExportFieldDefinition,
  ExportParticipant,
  ExportStake,
  ExportWard,
  ImportCounters,
  ImportSummary,
} from './data-transfer.types';

function emptyCounters(): ImportCounters {
  return { created: 0, updated: 0, skipped: 0 };
}

function asDateOnly(value: string): Date {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!m) throw new BadRequestException(`Fecha inválida: ${value}`);
  return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

function toDateKey(value: Date): string {
  return value.toISOString().slice(0, 10);
}

@Injectable()
export class DataTransferService {
  constructor(private prisma: PrismaService) {}

  async exportSnapshot(): Promise<AsistenciasExportPayload> {
    const [stakes, wards, events, fields, participants, attendances, admins] =
      await Promise.all([
        this.prisma.stake.findMany({ orderBy: { name: 'asc' } }),
        this.prisma.ward.findMany({
          include: { stake: true },
          orderBy: [{ stake: { name: 'asc' } }, { name: 'asc' }],
        }),
        this.prisma.event.findMany({ orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }] }),
        this.prisma.fieldDefinition.findMany({ orderBy: { name: 'asc' } }),
        this.prisma.participant.findMany({
          include: {
            stake: true,
            ward: true,
            fieldValues: { include: { field: true } },
          },
          orderBy: { code: 'asc' },
        }),
        this.prisma.attendance.findMany({
          include: { participant: true, event: true },
          orderBy: [{ dateMexico: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.user.findMany({ orderBy: { username: 'asc' } }),
      ]);

    return {
      format: EXPORT_FORMAT,
      version: EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      stakes: stakes.map((s) => ({ name: s.name, active: s.active })),
      wards: wards.map((w) => ({
        name: w.name,
        stakeName: w.stake.name,
        active: w.active,
      })),
      events: events.map((e) => ({
        name: e.name,
        active: e.active,
        sortOrder: e.sortOrder,
      })),
      fieldDefinitions: fields.map((f) => ({
        name: f.name,
        label: f.label,
        type: f.type,
        required: f.required,
        active: f.active,
      })),
      participants: participants.map((p) => ({
        code: p.code,
        firstName: p.firstName,
        middleName: p.middleName,
        lastName: p.lastName,
        motherLastName: p.motherLastName,
        age: p.age,
        birthDate: toDateKey(p.birthDate),
        sex: p.sex,
        type: p.type,
        visitorStake: p.visitorStake,
        city: p.city,
        state: p.state,
        stakeName: p.stake.name,
        wardName: p.ward.name,
        active: p.active,
        dynamicFields: Object.fromEntries(
          p.fieldValues.map((fv) => [fv.field.name, fv.value]),
        ),
      })),
      attendances: attendances.map((a) => ({
        code: a.participant.code,
        dateMexico: a.dateMexico,
        eventName: a.event.name,
        method: a.method,
        createdAt: a.createdAt.toISOString(),
      })),
      admins: admins.map((u) => ({
        username: u.username,
        password: u.password,
        name: u.name,
        role: u.role,
      })),
    };
  }

  async importSnapshot(raw: unknown): Promise<ImportSummary> {
    const payload = this.parsePayload(raw);
    const summary: ImportSummary = {
      stakes: emptyCounters(),
      wards: emptyCounters(),
      events: emptyCounters(),
      fieldDefinitions: emptyCounters(),
      participants: emptyCounters(),
      attendances: emptyCounters(),
      admins: emptyCounters(),
      errors: [],
    };

    await this.prisma.$transaction(
      async (tx) => {
        const stakeIdByName = new Map<string, string>();
        for (const stake of payload.stakes) {
          await this.upsertStake(tx, stake, summary);
        }
        const stakes = await tx.stake.findMany();
        for (const s of stakes) stakeIdByName.set(s.name, s.id);

        for (const ward of payload.wards) {
          await this.upsertWard(tx, ward, stakeIdByName, summary);
        }

        const wardIdByKey = new Map<string, string>();
        const wards = await tx.ward.findMany({ include: { stake: true } });
        for (const w of wards) {
          wardIdByKey.set(`${w.stake.name}\0${w.name}`, w.id);
          stakeIdByName.set(w.stake.name, w.stakeId);
        }

        for (const event of payload.events) {
          await this.upsertEvent(tx, event, summary);
        }
        const eventIdByName = new Map<string, string>();
        for (const e of await tx.event.findMany()) eventIdByName.set(e.name, e.id);

        for (const field of payload.fieldDefinitions) {
          await this.upsertField(tx, field, summary);
        }
        const fieldIdByName = new Map<string, string>();
        for (const f of await tx.fieldDefinition.findMany()) fieldIdByName.set(f.name, f.id);

        for (const participant of payload.participants) {
          await this.upsertParticipant(
            tx,
            participant,
            stakeIdByName,
            wardIdByKey,
            fieldIdByName,
            summary,
          );
        }

        const participantIdByCode = new Map<string, string>();
        for (const p of await tx.participant.findMany({ select: { id: true, code: true } })) {
          participantIdByCode.set(p.code, p.id);
        }

        for (const admin of payload.admins) {
          await this.upsertAdmin(tx, admin, summary);
        }

        for (const attendance of payload.attendances) {
          await this.upsertAttendance(
            tx,
            attendance,
            participantIdByCode,
            eventIdByName,
            summary,
          );
        }
      },
      { timeout: 180_000, maxWait: 20_000 },
    );

    return summary;
  }

  private parsePayload(raw: unknown): AsistenciasExportPayload {
    if (!raw || typeof raw !== 'object') {
      throw new BadRequestException('JSON inválido');
    }
    const data = raw as Partial<AsistenciasExportPayload>;
    if (data.format !== EXPORT_FORMAT) {
      throw new BadRequestException(`Formato no soportado (esperado ${EXPORT_FORMAT})`);
    }
    if (data.version !== EXPORT_VERSION) {
      throw new BadRequestException(`Versión no soportada (esperado ${EXPORT_VERSION})`);
    }
    if (!Array.isArray(data.stakes) || !Array.isArray(data.wards) || !Array.isArray(data.events)) {
      throw new BadRequestException('Faltan catálogos en el JSON');
    }
    if (
      !Array.isArray(data.fieldDefinitions) ||
      !Array.isArray(data.participants) ||
      !Array.isArray(data.attendances) ||
      !Array.isArray(data.admins)
    ) {
      throw new BadRequestException('Faltan bloques de datos en el JSON');
    }
    return data as AsistenciasExportPayload;
  }

  private async upsertStake(
    tx: Prisma.TransactionClient,
    stake: ExportStake,
    summary: ImportSummary,
  ) {
    const name = String(stake.name ?? '').trim();
    if (!name) {
      summary.errors.push('Estaca sin nombre');
      summary.stakes.skipped += 1;
      return;
    }
    const existing = await tx.stake.findUnique({ where: { name } });
    if (existing) {
      await tx.stake.update({
        where: { id: existing.id },
        data: { active: stake.active ?? true },
      });
      summary.stakes.updated += 1;
    } else {
      await tx.stake.create({
        data: { name, active: stake.active ?? true },
      });
      summary.stakes.created += 1;
    }
  }

  private async upsertWard(
    tx: Prisma.TransactionClient,
    ward: ExportWard,
    stakeIdByName: Map<string, string>,
    summary: ImportSummary,
  ) {
    const name = String(ward.name ?? '').trim();
    const stakeName = String(ward.stakeName ?? '').trim();
    if (!name || !stakeName) {
      summary.errors.push('Barrio sin nombre o estaca');
      summary.wards.skipped += 1;
      return;
    }
    let stakeId = stakeIdByName.get(stakeName);
    if (!stakeId) {
      const created = await tx.stake.create({
        data: { name: stakeName, active: true },
      });
      stakeId = created.id;
      stakeIdByName.set(stakeName, stakeId);
      summary.stakes.created += 1;
    }
    const existing = await tx.ward.findUnique({
      where: { name_stakeId: { name, stakeId } },
    });
    if (existing) {
      await tx.ward.update({
        where: { id: existing.id },
        data: { active: ward.active ?? true },
      });
      summary.wards.updated += 1;
    } else {
      await tx.ward.create({
        data: { name, stakeId, active: ward.active ?? true },
      });
      summary.wards.created += 1;
    }
  }

  private async upsertEvent(
    tx: Prisma.TransactionClient,
    event: ExportEvent,
    summary: ImportSummary,
  ) {
    const name = String(event.name ?? '').trim();
    if (!name) {
      summary.errors.push('Evento sin nombre');
      summary.events.skipped += 1;
      return;
    }
    const existing = await tx.event.findUnique({ where: { name } });
    if (existing) {
      await tx.event.update({
        where: { id: existing.id },
        data: {
          active: event.active ?? true,
          sortOrder: Number.isFinite(event.sortOrder) ? event.sortOrder : existing.sortOrder,
        },
      });
      summary.events.updated += 1;
    } else {
      await tx.event.create({
        data: {
          name,
          active: event.active ?? true,
          sortOrder: Number.isFinite(event.sortOrder) ? event.sortOrder : 0,
        },
      });
      summary.events.created += 1;
    }
  }

  private async upsertField(
    tx: Prisma.TransactionClient,
    field: ExportFieldDefinition,
    summary: ImportSummary,
  ) {
    const name = String(field.name ?? '').trim();
    if (!name) {
      summary.errors.push('Campo sin name');
      summary.fieldDefinitions.skipped += 1;
      return;
    }
    const type = Object.values(FieldType).includes(field.type) ? field.type : FieldType.CHECKBOX;
    const existing = await tx.fieldDefinition.findUnique({ where: { name } });
    if (existing) {
      await tx.fieldDefinition.update({
        where: { id: existing.id },
        data: {
          label: field.label || existing.label,
          type,
          required: Boolean(field.required),
          active: field.active ?? true,
        },
      });
      summary.fieldDefinitions.updated += 1;
    } else {
      await tx.fieldDefinition.create({
        data: {
          name,
          label: field.label || name,
          type,
          required: Boolean(field.required),
          active: field.active ?? true,
        },
      });
      summary.fieldDefinitions.created += 1;
    }
  }

  private async upsertParticipant(
    tx: Prisma.TransactionClient,
    p: ExportParticipant,
    stakeIdByName: Map<string, string>,
    wardIdByKey: Map<string, string>,
    fieldIdByName: Map<string, string>,
    summary: ImportSummary,
  ) {
    const code = String(p.code ?? '')
      .replace(/\D/g, '')
      .padStart(3, '0')
      .slice(-3);
    if (!code) {
      summary.errors.push('Participante sin código');
      summary.participants.skipped += 1;
      return;
    }

    const stakeName = String(p.stakeName ?? '').trim();
    const wardName = String(p.wardName ?? '').trim();
    if (!stakeName || !wardName) {
      summary.errors.push(`Participante ${code}: faltan estaca/barrio`);
      summary.participants.skipped += 1;
      return;
    }

    let stakeId = stakeIdByName.get(stakeName);
    if (!stakeId) {
      const stake = await tx.stake.create({ data: { name: stakeName, active: true } });
      stakeId = stake.id;
      stakeIdByName.set(stakeName, stakeId);
      summary.stakes.created += 1;
    }

    const wardKey = `${stakeName}\0${wardName}`;
    let wardId = wardIdByKey.get(wardKey);
    if (!wardId) {
      const ward = await tx.ward.create({
        data: { name: wardName, stakeId, active: true },
      });
      wardId = ward.id;
      wardIdByKey.set(wardKey, wardId);
      summary.wards.created += 1;
    }

    const sex = Object.values(Sex).includes(p.sex) ? p.sex : Sex.MALE;
    const type = Object.values(ParticipantType).includes(p.type) ? p.type : ParticipantType.MEMBER;
    let birthDate: Date;
    try {
      birthDate = asDateOnly(String(p.birthDate ?? ''));
    } catch {
      summary.errors.push(`Participante ${code}: birthDate inválida`);
      summary.participants.skipped += 1;
      return;
    }

    const data = {
      firstName: String(p.firstName ?? '').trim().replace(/\s+/g, ' ') || 'Sin',
      middleName: p.middleName ? String(p.middleName).trim().replace(/\s+/g, ' ') || null : null,
      lastName: String(p.lastName ?? '').trim().replace(/\s+/g, ' ') || 'Nombre',
      motherLastName: String(p.motherLastName ?? '').trim().replace(/\s+/g, ' ') || '-',
      age: Number.isFinite(p.age) ? Math.max(0, Math.trunc(p.age)) : 0,
      birthDate,
      sex,
      type,
      visitorStake: p.visitorStake ? String(p.visitorStake) : null,
      city: p.city ? String(p.city) : null,
      state: p.state ? String(p.state) : null,
      stakeId,
      wardId,
      active: p.active ?? true,
    };

    const existing = await tx.participant.findUnique({ where: { code } });
    let participantId: string;
    if (existing) {
      await tx.participant.update({ where: { id: existing.id }, data });
      participantId = existing.id;
      summary.participants.updated += 1;
    } else {
      const created = await tx.participant.create({
        data: { code, ...data },
      });
      participantId = created.id;
      summary.participants.created += 1;
    }

    const dynamicFields = p.dynamicFields && typeof p.dynamicFields === 'object' ? p.dynamicFields : {};
    for (const [fieldName, value] of Object.entries(dynamicFields)) {
      const fieldId = fieldIdByName.get(fieldName);
      if (!fieldId) continue;
      await tx.participantFieldValue.upsert({
        where: {
          participantId_fieldId: { participantId, fieldId },
        },
        create: { participantId, fieldId, value: Boolean(value) },
        update: { value: Boolean(value) },
      });
    }
  }

  private async upsertAdmin(
    tx: Prisma.TransactionClient,
    admin: ExportAdmin,
    summary: ImportSummary,
  ) {
    const username = String(admin.username ?? '').trim();
    if (!username || !admin.password) {
      summary.errors.push('Admin sin username o password');
      summary.admins.skipped += 1;
      return;
    }
    const role = Object.values(Role).includes(admin.role) ? admin.role : Role.ADMIN;
    const existing = await tx.user.findUnique({ where: { username } });
    if (existing) {
      await tx.user.update({
        where: { id: existing.id },
        data: {
          password: admin.password,
          name: String(admin.name ?? existing.name),
          role,
        },
      });
      summary.admins.updated += 1;
    } else {
      await tx.user.create({
        data: {
          username,
          password: admin.password,
          name: String(admin.name ?? username),
          role,
        },
      });
      summary.admins.created += 1;
    }
  }

  private async upsertAttendance(
    tx: Prisma.TransactionClient,
    a: ExportAttendance,
    participantIdByCode: Map<string, string>,
    eventIdByName: Map<string, string>,
    summary: ImportSummary,
  ) {
    const code = String(a.code ?? '')
      .replace(/\D/g, '')
      .padStart(3, '0')
      .slice(-3);
    const eventName = String(a.eventName ?? '').trim();
    const dateMexico = String(a.dateMexico ?? '').trim() || mexicoDateKey();
    if (!code || !eventName) {
      summary.errors.push('Asistencia incompleta (código/evento)');
      summary.attendances.skipped += 1;
      return;
    }

    const participantId = participantIdByCode.get(code);
    if (!participantId) {
      summary.errors.push(`Asistencia ${code}: participante no encontrado`);
      summary.attendances.skipped += 1;
      return;
    }

    let eventId = eventIdByName.get(eventName);
    if (!eventId) {
      const event = await tx.event.create({
        data: { name: eventName, active: true, sortOrder: 0 },
      });
      eventId = event.id;
      eventIdByName.set(eventName, eventId);
      summary.events.created += 1;
    }

    const method = Object.values(AttendanceMethod).includes(a.method)
      ? a.method
      : AttendanceMethod.MANUAL;

    const existing = await tx.attendance.findUnique({
      where: {
        participantId_dateMexico_eventId: { participantId, dateMexico, eventId },
      },
    });

    if (existing) {
      summary.attendances.skipped += 1;
      return;
    }

    const createdAt = a.createdAt ? new Date(a.createdAt) : new Date();
    await tx.attendance.create({
      data: {
        participantId,
        eventId,
        method,
        dateMexico,
        createdAt: Number.isNaN(createdAt.getTime()) ? new Date() : createdAt,
      },
    });
    summary.attendances.created += 1;
  }
}
