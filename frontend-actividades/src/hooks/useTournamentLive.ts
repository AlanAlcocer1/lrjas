import { useEffect, useRef } from 'react';
import { publicTournamentsApi } from '@/services/tournaments';

/**
 * Escucha cambios del torneo por SSE y llama a onChange (con un pequeño debounce).
 * Si el stream falla (proxy, red), cae a sondeo periódico.
 */
export function useTournamentLive(slug: string | undefined, onChange: () => void, pollMs = 20000) {
  const cb = useRef(onChange);
  cb.current = onChange;

  useEffect(() => {
    if (!slug) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const trigger = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => cb.current(), 300);
    };

    let source: EventSource | null = null;
    if (typeof EventSource !== 'undefined') {
      source = new EventSource(publicTournamentsApi.streamUrl(slug));
      source.addEventListener('update', trigger);
    }
    const poll = setInterval(() => {
      if (!source || source.readyState !== EventSource.OPEN) cb.current();
    }, pollMs);
    const onVisible = () => document.visibilityState === 'visible' && cb.current();
    document.addEventListener('visibilitychange', onVisible);

    return () => {
      source?.close();
      clearInterval(poll);
      if (timer) clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [slug, pollMs]);
}
