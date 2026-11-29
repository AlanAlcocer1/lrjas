import { Body, Controller, Get, Post, Res, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { DataTransferService } from './data-transfer.service';
import { mexicoDateKey } from '../../common/mexico-time';

@Controller('data-transfer')
@UseGuards(JwtAuthGuard)
export class DataTransferController {
  constructor(private dataTransferService: DataTransferService) {}

  @Get('export')
  async export(@Res() res: Response) {
    const payload = await this.dataTransferService.exportSnapshot();
    const filename = `lrjas-asistencias-${mexicoDateKey()}.json`;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.send(JSON.stringify(payload, null, 2));
  }

  @Post('import')
  import(@Body() body: unknown) {
    return this.dataTransferService.importSnapshot(body);
  }
}
