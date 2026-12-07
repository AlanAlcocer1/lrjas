import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Observable, Subject, filter } from 'rxjs';

export type TournamentUpdate = { tournamentId: string; eventId?: string | null; at: string };

/**
 * Canal en memoria para avisar cambios (SSE). Solo manda IDs, nunca datos personales:
 * el cliente vuelve a pedir la vista correspondiente.
 */
@Injectable()
export class TournamentRealtimeService implements OnModuleDestroy {
  private readonly updates = new Subject<TournamentUpdate>();

  emit(tournamentId: string, eventId?: string | null) {
    this.updates.next({ tournamentId, eventId, at: new Date().toISOString() });
  }

  forTournament(tournamentId: string): Observable<TournamentUpdate> {
    return this.updates.pipe(filter((u) => u.tournamentId === tournamentId));
  }

  forEvent(eventId: string): Observable<TournamentUpdate> {
    return this.updates.pipe(filter((u) => u.eventId === eventId));
  }

  onModuleDestroy() {
    this.updates.complete();
  }
}
