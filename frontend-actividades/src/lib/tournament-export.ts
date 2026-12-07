import type { TournamentDetail, TournamentLogEntry } from '@/types/tournaments';
import {
  FORMAT_LABEL,
  LOG_ACTION_LABEL,
  MATCH_STATUS_LABEL,
  MODALITY_LABEL,
  PLAYER_STATUS_LABEL,
  STATUS_LABEL,
  formatTime,
  entryNameMap,
} from '@/lib/tournaments';

export type ReportKey = 'participants' | 'groups' | 'schedule' | 'results' | 'standings' | 'winners' | 'summary';

export const REPORT_LABEL: Record<ReportKey, string> = {
  participants: 'Participantes',
  groups: 'Grupos',
  schedule: 'Cronograma',
  results: 'Resultados',
  standings: 'Tablas de posiciones',
  winners: 'Ganadores',
  summary: 'Resumen',
};

type Row = Record<string, string | number>;
type Report = TournamentDetail & { history?: TournamentLogEntry[] };

function dateMx(iso: string | null | undefined) {
  if (!iso) return '';
  return new Date(iso).toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'short', timeStyle: 'short' });
}

export function buildReportRows(t: Report, key: ReportKey): Row[] {
  const names = entryNameMap(t);
  const n = (id: string | null | undefined) => (id ? (names.get(id) ?? '') : '');

  switch (key) {
    case 'participants':
      return t.players.map((p) => ({
        Nombre: p.fullName,
        Alias: p.alias ?? '',
        'N.º asistencia': p.code ?? 'Invitado',
        Estado: PLAYER_STATUS_LABEL[p.status],
        'Lista de espera': p.waitlistPosition ?? '',
        Equipo: p.entryId && t.tournament.modality !== 'INDIVIDUAL' ? n(p.entryId) : '',
        'Check-in': dateMx(p.checkedInAt),
        Inscripción: dateMx(p.createdAt),
      }));
    case 'groups':
      return t.stages.flatMap((s) =>
        s.groups.flatMap((g) => g.members.map((m) => ({ Etapa: s.name, Grupo: g.name, Participante: n(m) }))),
      );
    case 'schedule':
      return t.stages.flatMap((s) =>
        s.matches
          .filter((m) => !m.isBye)
          .map((m) => ({
            Hora: formatTime(m.scheduledAt),
            Estación: m.station ?? '',
            Etapa: s.name,
            Partida: m.label,
            Participantes: m.slots.map((sl) => n(sl.entryId) || 'Por definir').join(' · '),
            Estado: MATCH_STATUS_LABEL[m.status],
          })),
      );
    case 'results':
      return t.stages.flatMap((s) =>
        s.matches
          .filter((m) => !m.isBye && m.resultStatus !== 'NONE')
          .flatMap((m) =>
            m.slots
              .filter((sl) => sl.entryId)
              .map((sl) => ({
                Etapa: s.name,
                Partida: m.label,
                Participante: n(sl.entryId),
                Posición: sl.position ?? '',
                Marcador: sl.score ?? '',
                Bajas: sl.kills ?? '',
                Muertes: sl.deaths ?? '',
                Asistencias: sl.assists ?? '',
                Puntos: sl.points,
                Resultado: m.resultStatus === 'CONFIRMED' ? 'Confirmado' : 'Provisional',
              })),
          ),
      );
    case 'standings':
      return t.stages.flatMap((s) =>
        s.groups.flatMap((g) =>
          g.standings.map((r) => ({
            Etapa: s.name,
            Grupo: g.name,
            Lugar: r.rank,
            Participante: n(r.entryId),
            Puntos: r.points,
            Jugadas: r.played,
            Ganadas: r.wins,
            Bajas: r.kills,
            Muertes: r.deaths,
            Asistencias: r.assists,
            Clasifica: r.qualified ? 'Sí' : '',
          })),
        ),
      );
    case 'winners': {
      const rows = t.podium.length ? t.podium : t.ranking.slice(0, t.tournament.prizePlaces);
      return rows.map((r) => ({
        Lugar: r.place,
        Participante: n(r.entryId),
        Premio: t.tournament.prizes.find((p) => p.place === r.place)?.description ?? '',
      }));
    }
    case 'summary': {
      const info = t.tournament;
      return [
        { Campo: 'Torneo', Valor: info.name },
        { Campo: 'Juego', Valor: info.game },
        { Campo: 'Estado', Valor: STATUS_LABEL[info.status] },
        { Campo: 'Fecha', Valor: `${info.startDate.slice(0, 10)} ${info.startTime}${info.endTime ? `–${info.endTime}` : ''}` },
        { Campo: 'Lugar', Valor: info.location ?? '' },
        { Campo: 'Modalidad', Valor: MODALITY_LABEL[info.modality] },
        { Campo: 'Formato', Valor: FORMAT_LABEL[info.format] },
        { Campo: 'Responsable', Valor: t.responsible?.name ?? '' },
        { Campo: 'Inscritos', Valor: t.capacity.used },
        { Campo: 'Lista de espera', Valor: t.capacity.waitlist },
        { Campo: 'Partidas', Valor: `${t.progress.done}/${t.progress.total}` },
        ...t.podium.map((r) => ({ Campo: `${r.place}.º lugar`, Valor: n(r.entryId) })),
        ...(t.history ?? []).slice(0, 30).map((h) => ({
          Campo: dateMx(h.createdAt),
          Valor: `${LOG_ACTION_LABEL[h.action] ?? h.action}${h.participant ? ` · ${h.participant.name}` : ''}`,
        })),
      ];
    }
  }
}

function fileBase(t: Report) {
  return t.tournament.slug || 'torneo';
}

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportCsv(t: Report, key: ReportKey) {
  const rows = buildReportRows(t, key);
  const headers = rows.length ? Object.keys(rows[0]) : [];
  const lines = [headers.map(csvCell).join(','), ...rows.map((r) => headers.map((h) => csvCell(r[h] ?? '')).join(','))];
  // BOM para que Excel abra bien acentos.
  download(new Blob(['\ufeff' + lines.join('\n')], { type: 'text/csv;charset=utf-8' }), `${fileBase(t)}-${key}.csv`);
}

export async function exportExcel(t: Report, keys: ReportKey[]) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  for (const key of keys) {
    const rows = buildReportRows(t, key);
    const ws = XLSX.utils.json_to_sheet(rows.length ? rows : [{ '': 'Sin datos' }]);
    XLSX.utils.book_append_sheet(wb, ws, REPORT_LABEL[key].slice(0, 31));
  }
  XLSX.writeFile(wb, `${fileBase(t)}.xlsx`);
}

export async function exportPdf(t: Report, keys: ReportKey[]) {
  const [{ jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
  const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'letter' });
  doc.setFontSize(16);
  doc.text(`${t.tournament.name} — ${t.tournament.game}`, 40, 40);
  doc.setFontSize(9);
  doc.text(`Generado ${dateMx(new Date().toISOString())}`, 40, 56);
  let y = 72;
  for (const key of keys) {
    const rows = buildReportRows(t, key);
    doc.setFontSize(12);
    if (y > 520) {
      doc.addPage();
      y = 40;
    }
    doc.text(REPORT_LABEL[key], 40, y + 10);
    const headers = rows.length ? Object.keys(rows[0]) : ['Sin datos'];
    autoTable(doc, {
      startY: y + 18,
      head: [headers],
      body: rows.map((r) => headers.map((h) => String(r[h] ?? ''))),
      styles: { fontSize: 8, cellPadding: 3 },
      headStyles: { fillColor: [75, 121, 20] },
      margin: { left: 40, right: 40 },
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
  }
  doc.save(`${fileBase(t)}.pdf`);
}
