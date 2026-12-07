import { Module } from '@nestjs/common';
import { ActividadesModule } from '../actividades/actividades.module';
import { TournamentsPublicController } from './tournaments-public.controller';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from './tournaments.service';
import { TournamentEngineService } from './tournament-engine.service';
import { TournamentEventsService } from './tournament-events.service';
import { TournamentRealtimeService } from './tournament-realtime.service';

/**
 * Torneos: panel en actividades.lrjasmerida.me/app/torneos (login por código, RBAC de Actividades)
 * y vista pública en actividades.lrjasmerida.me/torneos.
 */
@Module({
  imports: [ActividadesModule],
  // El controlador público va primero para que /torneos/public no caiga en /torneos/:id
  controllers: [TournamentsPublicController, TournamentsController],
  providers: [
    TournamentsService,
    TournamentEngineService,
    TournamentEventsService,
    TournamentRealtimeService,
  ],
})
export class TorneosModule {}
