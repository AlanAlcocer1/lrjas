import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { TournamentFormat } from '@prisma/client';
import {
  ActividadesUser,
  ParticipantJwtAuthGuard,
  PermissionsGuard,
  RequireAnyPermissions,
  RequirePermissions,
} from '../actividades/guards/permissions.guard';
import { TournamentsService } from './tournaments.service';
import { TournamentEngineService } from './tournament-engine.service';
import { TournamentEventsService } from './tournament-events.service';
import {
  AddPlayerDto,
  CheckInDto,
  FormTeamsDto,
  RenameEntryDto,
  SaveResultsDto,
  SetStatusDto,
  StructureConfirmDto,
  StructurePreviewDto,
  TiebreakDto,
  UpdateMatchDto,
  UpdatePlayerDto,
  UpsertTournamentDto,
  UpsertTournamentEventDto,
  ValidateConfigDto,
} from './dto/tournament.dto';

type AuthReq = { user: ActividadesUser };

@Controller('torneos')
@UseGuards(ParticipantJwtAuthGuard, PermissionsGuard)
export class TournamentsController {
  constructor(
    private tournaments: TournamentsService,
    private engine: TournamentEngineService,
    private events: TournamentEventsService,
  ) {}

  // ── Catálogos ─────────────────────────────────────────

  @Get('templates')
  @RequirePermissions('tournaments.view')
  templates() {
    return this.tournaments.templates();
  }

  @Get('preset')
  @RequirePermissions('tournaments.view')
  preset(
    @Query('format') format: TournamentFormat,
    @Query('participants') participants: string,
    @Query('playersPerMatch') playersPerMatch: string,
  ) {
    return this.tournaments.preset(format, Number(participants) || 2, Number(playersPerMatch) || 2);
  }

  @Post('validate')
  @RequirePermissions('tournaments.view')
  validate(@Body() dto: ValidateConfigDto) {
    return this.tournaments.validate(dto);
  }

  @Get('participants/search')
  @RequirePermissions('tournaments.view')
  search(@Query('q') q?: string) {
    return this.tournaments.searchParticipants(q);
  }

  // ── Jornadas ──────────────────────────────────────────

  @Get('events')
  @RequirePermissions('tournaments.view')
  listEvents() {
    return this.events.list();
  }

  @Get('events/:id')
  @RequirePermissions('tournaments.view')
  getEvent(@Param('id') id: string) {
    return this.events.get(id);
  }

  @Post('events')
  @RequirePermissions('tournaments.events')
  createEvent(@Body() dto: UpsertTournamentEventDto, @Req() req: AuthReq) {
    return this.events.create(dto, req.user);
  }

  @Patch('events/:id')
  @RequirePermissions('tournaments.events')
  updateEvent(@Param('id') id: string, @Body() dto: UpsertTournamentEventDto) {
    return this.events.update(id, dto);
  }

  @Delete('events/:id')
  @RequirePermissions('tournaments.events')
  removeEvent(@Param('id') id: string) {
    return this.events.remove(id);
  }

  // ── Participantes / inscripciones / partidas (por id propio) ──

  @Patch('players/:playerId')
  @RequirePermissions('tournaments.edit')
  updatePlayer(@Param('playerId') id: string, @Body() dto: UpdatePlayerDto, @Req() req: AuthReq) {
    return this.tournaments.updatePlayer(id, dto, req.user);
  }

  @Post('players/:playerId/check-in')
  @RequireAnyPermissions('tournaments.edit', 'tournaments.results')
  checkIn(@Param('playerId') id: string, @Body() dto: CheckInDto, @Req() req: AuthReq) {
    return this.tournaments.checkIn(id, !!dto.undo, req.user);
  }

  @Post('players/:playerId/withdraw')
  @RequirePermissions('tournaments.edit')
  withdraw(@Param('playerId') id: string, @Req() req: AuthReq) {
    return this.tournaments.withdraw(id, req.user);
  }

  @Post('players/:playerId/promote')
  @RequirePermissions('tournaments.edit')
  promote(@Param('playerId') id: string, @Req() req: AuthReq) {
    return this.tournaments.promote(id, req.user);
  }

  @Post('players/:playerId/replace')
  @RequirePermissions('tournaments.edit')
  replace(@Param('playerId') id: string, @Body() dto: AddPlayerDto, @Req() req: AuthReq) {
    return this.tournaments.replace(id, dto, req.user);
  }

  @Patch('entries/:entryId')
  @RequirePermissions('tournaments.edit')
  renameEntry(@Param('entryId') id: string, @Body() dto: RenameEntryDto, @Req() req: AuthReq) {
    return this.tournaments.renameEntry(id, dto.name, req.user);
  }

  @Patch('matches/:matchId')
  @RequirePermissions('tournaments.results')
  updateMatch(@Param('matchId') id: string, @Body() dto: UpdateMatchDto, @Req() req: AuthReq) {
    return this.engine.updateMatch(id, dto, req.user);
  }

  @Post('matches/:matchId/results')
  @RequirePermissions('tournaments.results')
  saveResults(@Param('matchId') id: string, @Body() dto: SaveResultsDto, @Req() req: AuthReq) {
    return this.engine.saveResults(id, dto, req.user);
  }

  @Post('groups/:groupId/tiebreak')
  @RequirePermissions('tournaments.results')
  tiebreak(@Param('groupId') id: string, @Body() dto: TiebreakDto, @Req() req: AuthReq) {
    return this.engine.resolveTie(id, dto, req.user);
  }

  @Post('stages/:stageId/advance')
  @RequirePermissions('tournaments.results')
  advance(@Param('stageId') id: string, @Req() req: AuthReq) {
    return this.engine.advanceStage(id, req.user);
  }

  // ── Torneos ───────────────────────────────────────────

  @Get()
  @RequirePermissions('tournaments.view')
  list(@Req() req: AuthReq) {
    return this.tournaments.list(req.user);
  }

  @Post()
  @RequirePermissions('tournaments.create')
  create(@Body() dto: UpsertTournamentDto, @Req() req: AuthReq) {
    return this.tournaments.create(dto, req.user);
  }

  @Get(':id')
  @RequirePermissions('tournaments.view')
  get(@Param('id') id: string, @Req() req: AuthReq) {
    return this.tournaments.get(id, req.user);
  }

  @Patch(':id')
  @RequirePermissions('tournaments.edit')
  update(@Param('id') id: string, @Body() dto: UpsertTournamentDto, @Req() req: AuthReq) {
    return this.tournaments.update(id, dto, req.user);
  }

  @Delete(':id')
  @RequirePermissions('tournaments.cancel')
  remove(@Param('id') id: string, @Req() req: AuthReq) {
    return this.tournaments.remove(id, req.user);
  }

  @Post(':id/duplicate')
  @RequirePermissions('tournaments.create')
  duplicate(@Param('id') id: string, @Req() req: AuthReq) {
    return this.tournaments.duplicate(id, req.user);
  }

  @Post(':id/status')
  @RequirePermissions('tournaments.edit')
  setStatus(@Param('id') id: string, @Body() dto: SetStatusDto, @Req() req: AuthReq) {
    return this.tournaments.setStatus(id, dto.status, req.user);
  }

  @Get(':id/history')
  @RequirePermissions('tournaments.view')
  history(@Param('id') id: string) {
    return this.tournaments.history(id);
  }

  @Get(':id/report')
  @RequirePermissions('tournaments.view')
  report(@Param('id') id: string, @Req() req: AuthReq) {
    return this.tournaments.report(id, req.user);
  }

  @Post(':id/players')
  @RequirePermissions('tournaments.edit')
  addPlayer(@Param('id') id: string, @Body() dto: AddPlayerDto, @Req() req: AuthReq) {
    return this.tournaments.addPlayer(id, dto, req.user);
  }

  @Post(':id/teams')
  @RequirePermissions('tournaments.edit')
  formTeams(@Param('id') id: string, @Body() dto: FormTeamsDto, @Req() req: AuthReq) {
    return this.tournaments.formTeams(id, dto, req.user);
  }

  @Post(':id/structure/preview')
  @RequirePermissions('tournaments.edit')
  preview(@Param('id') id: string, @Body() dto: StructurePreviewDto, @Req() req: AuthReq) {
    return this.engine.preview(id, dto, req.user);
  }

  @Post(':id/structure/confirm')
  @RequirePermissions('tournaments.edit')
  confirm(@Param('id') id: string, @Body() dto: StructureConfirmDto, @Req() req: AuthReq) {
    return this.engine.confirm(id, dto, req.user);
  }

  @Delete(':id/structure')
  @RequirePermissions('tournaments.edit')
  resetStructure(@Param('id') id: string, @Req() req: AuthReq) {
    return this.engine.resetStructure(id, req.user);
  }
}
