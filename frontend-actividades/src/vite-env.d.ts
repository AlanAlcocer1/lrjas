/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_URL?: string;
  /** Opcional; si no va, se usa VITE_API_URL (ICS / links absolutos). */
  readonly VITE_PUBLIC_API_URL?: string;
  readonly VITE_BASE_PATH?: string;
  readonly VITE_ASISTENCIAS_REGISTER_URL?: string;
  readonly VITE_ASISTENCIAS_CREDENTIAL_URL?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
