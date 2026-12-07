export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3001/api';
/**
 * Base absoluta para links ICS (Google/Apple).
 * Debe ser la API real (Coolify), no el dominio de Cloudflare Pages.
 */
export const PUBLIC_API_URL =
  import.meta.env.VITE_PUBLIC_API_URL || API_URL;
export const TOKEN_KEY = 'lrjas_actividades_token';
/** Registro de asistencia (sitio Asistencias, otro dominio): para quien aún no tiene código. */
export const ASISTENCIAS_REGISTER_URL =
  import.meta.env.VITE_ASISTENCIAS_REGISTER_URL || 'https://lrjasmerida.me/register';
/** Consultar / recuperar número de asistencia en Asistencias. */
export const ASISTENCIAS_CREDENTIAL_URL =
  import.meta.env.VITE_ASISTENCIAS_CREDENTIAL_URL || 'https://lrjasmerida.me/credential';
