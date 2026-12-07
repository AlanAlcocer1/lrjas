import { Body, Controller, Get, Param, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { TournamentsService } from './tournaments.service';
import { TournamentRealtimeService } from './tournament-realtime.service';
import { PublicRegisterDto } from './dto/tournament.dto';

/** Endpoints sin sesión: oferta de torneos, inscripción con código y modo espectador. */
@Controller('torneos/public')
export class TournamentsPublicController {
  constructor(
    private tournaments: TournamentsService,
    private realtime: TournamentRealtimeService,
  ) {}

  @Get()
  list() {
    return this.tournaments.listPublic();
  }

  @Get(':slug')
  get(@Param('slug') slug: string) {
    return this.tournaments.getPublic(slug);
  }

  @Post(':slug/register')
  register(@Param('slug') slug: string, @Body() dto: PublicRegisterDto) {
    return this.tournaments.registerPublic(slug, dto);
  }

  /**
   * Server-Sent Events: avisa que hubo cambios (solo id + hora).
   * X-Accel-Buffering evita que nginx retenga los eventos.
   */
  @Get(':slug/stream')
  async stream(@Param('slug') slug: string, @Req() req: Request, @Res() res: Response) {
    const t = await this.tournaments.findPublicBySlug(slug);
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    res.write('retry: 5000\n\n');

    const sub = this.realtime.forTournament(t.id).subscribe((u) => {
      res.write(`event: update\ndata: ${JSON.stringify({ at: u.at })}\n\n`);
    });
    const ping = setInterval(() => res.write(': ping\n\n'), 25000);
    req.on('close', () => {
      clearInterval(ping);
      sub.unsubscribe();
      res.end();
    });
  }
}
