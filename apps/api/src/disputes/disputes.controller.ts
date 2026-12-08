import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateMealDisputeDto, DecideMealDisputeDto } from './disputes.dto';
import { DisputesService } from './disputes.service';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('disputes')
@UseGuards(JwtAuthGuard)
export class DisputesController {
  constructor(private readonly disputes: DisputesService) {}

  @Post(':mealEntryId')
  create(@Param('mealEntryId') id: string, @Body() dto: CreateMealDisputeDto, @Req() req: AuthenticatedRequest) {
    return this.disputes.create(id, dto.reason, req.user);
  }

  @Get()
  list(@Req() req: AuthenticatedRequest) { return this.disputes.list(req.user); }

  @Patch(':id/decision')
  decide(@Param('id') id: string, @Body() dto: DecideMealDisputeDto, @Req() req: AuthenticatedRequest) {
    return this.disputes.decide(id, dto.decision, dto.response, req.user);
  }
}
