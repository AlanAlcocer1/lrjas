import { useRef, useState } from 'react';
import { Download, Upload, Loader2, DatabaseBackup, AlertCircle, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { AdminLayout } from '@/components/layout/AdminLayout';
import { PageTransition, FadeIn } from '@/components/layout/PageTransition';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  dataTransferApi,
  getApiErrorMessage,
  type DataTransferImportSummary,
} from '@/services/api';

function formatCounters(c: { created: number; updated: number; skipped: number }) {
  return `${c.created} nuevos · ${c.updated} actualizados · ${c.skipped} omitidos`;
}

export default function DataTransferPage() {
  const fileRef = useRef<HTMLInputElement>(null);
  const [exporting, setExporting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [summary, setSummary] = useState<DataTransferImportSummary | null>(null);

  const handleExport = async () => {
    setExporting(true);
    try {
      const { blob, filename } = await dataTransferApi.exportBlob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.click();
      URL.revokeObjectURL(url);
      toast.success('Exportación descargada');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'No se pudo exportar'));
    } finally {
      setExporting(false);
    }
  };

  const onFileChosen = (file: File | null) => {
    if (!file) return;
    setPendingFile(file);
    setConfirmOpen(true);
  };

  const runImport = async () => {
    if (!pendingFile) return;
    setImporting(true);
    try {
      const text = await pendingFile.text();
      let payload: unknown;
      try {
        payload = JSON.parse(text);
      } catch {
        toast.error('El archivo no es un JSON válido');
        throw new Error('JSON inválido');
      }
      const result = await dataTransferApi.importJson(payload);
      setSummary(result);
      toast.success('Importación completada');
    } catch (err) {
      toast.error(getApiErrorMessage(err, 'No se pudo importar'));
      throw err;
    } finally {
      setImporting(false);
      setPendingFile(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  return (
    <AdminLayout>
      <PageTransition>
        <div className="space-y-6 max-w-2xl">
          <FadeIn>
            <div>
              <h1 className="text-2xl font-bold mb-1">Importar / Exportar</h1>
              <p className="text-sm text-muted-foreground">
                Snapshot JSON de asistencias: usuarios, asistencias, admins y catálogos
                necesarios (estacas, barrios, eventos, formularios). No incluye actividades,
                boletos, wallet ni Participa Ya.
              </p>
            </div>
          </FadeIn>

          <FadeIn delay={0.05}>
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-leaf/10 border border-leaf/25">
                    <Download className="h-5 w-5 text-leaf-dark" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <h2 className="font-semibold">Exportar</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Descarga un JSON para llevarlo a otro backend. Los admins incluyen el hash
                        de contraseña para poder iniciar sesión allá.
                      </p>
                    </div>
                    <Button
                      onClick={() => void handleExport()}
                      disabled={exporting || importing}
                      className="gap-2"
                    >
                      {exporting ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <DatabaseBackup className="h-4 w-4" />
                      )}
                      Descargar JSON
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </FadeIn>

          <FadeIn delay={0.1}>
            <Card>
              <CardContent className="p-5 space-y-4">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 border border-amber-500/25">
                    <Upload className="h-5 w-5 text-amber-700" />
                  </div>
                  <div className="min-w-0 flex-1 space-y-3">
                    <div>
                      <h2 className="font-semibold">Importar</h2>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        Fusiona (upsert) por código / username / nombre. No borra la base ni toca
                        actividades. Puede sobrescribir participantes y admins existentes.
                      </p>
                    </div>
                    <input
                      ref={fileRef}
                      type="file"
                      accept="application/json,.json"
                      className="hidden"
                      onChange={(e) => onFileChosen(e.target.files?.[0] ?? null)}
                    />
                    <Button
                      variant="outline"
                      disabled={exporting || importing}
                      className="gap-2"
                      onClick={() => fileRef.current?.click()}
                    >
                      {importing ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      Elegir archivo JSON
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </FadeIn>
        </div>
      </PageTransition>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={(open) => {
          setConfirmOpen(open);
          if (!open) {
            setPendingFile(null);
            if (fileRef.current) fileRef.current.value = '';
          }
        }}
        title="¿Importar este JSON?"
        description={
          pendingFile
            ? `Se fusionará “${pendingFile.name}” con esta base. Puede actualizar participantes y admins existentes. No se borran actividades ni boletos.`
            : undefined
        }
        confirmLabel="Importar"
        cancelLabel="Cancelar"
        variant="default"
        onConfirm={runImport}
      />

      <Dialog open={!!summary} onOpenChange={(open) => !open && setSummary(null)}>
        <DialogContent className="max-w-md max-h-[85vh] flex flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-leaf-dark" />
              Resultado de importación
            </DialogTitle>
            <DialogDescription>
              Resumen de lo aplicado en esta base de datos.
            </DialogDescription>
          </DialogHeader>
          {summary && (
            <ul className="space-y-2 text-sm overflow-y-auto pr-1">
              {(
                [
                  ['Estacas', summary.stakes],
                  ['Barrios', summary.wards],
                  ['Eventos', summary.events],
                  ['Campos', summary.fieldDefinitions],
                  ['Participantes', summary.participants],
                  ['Asistencias', summary.attendances],
                  ['Admins', summary.admins],
                ] as const
              ).map(([label, c]) => (
                <li
                  key={label}
                  className="rounded-lg border border-border px-3 py-2 flex flex-col gap-0.5"
                >
                  <span className="font-medium">{label}</span>
                  <span className="text-xs text-muted-foreground">{formatCounters(c)}</span>
                </li>
              ))}
              {summary.errors.length > 0 && (
                <li className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2 space-y-1">
                  <p className="font-medium flex items-center gap-1.5 text-amber-800">
                    <AlertCircle className="h-4 w-4" />
                    Avisos ({summary.errors.length})
                  </p>
                  <ul className="text-xs text-muted-foreground space-y-0.5 max-h-32 overflow-y-auto">
                    {summary.errors.slice(0, 40).map((err, i) => (
                      <li key={`${i}-${err}`}>{err}</li>
                    ))}
                    {summary.errors.length > 40 && (
                      <li>…y {summary.errors.length - 40} más</li>
                    )}
                  </ul>
                </li>
              )}
            </ul>
          )}
          <div className="flex justify-end pt-2">
            <Button onClick={() => setSummary(null)}>Listo</Button>
          </div>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
