import { Body, Controller, Get, Param, Patch, Put, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FineAdjustmentDto, FinePolicyDto, WardenBillsQueryDto } from './warden.dto';
import { WardenService } from './warden.service';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('warden')
@UseGuards(JwtAuthGuard)
export class WardenController {
  constructor(private readonly warden: WardenService) {}

  @Get('me') me(@Req() req: AuthenticatedRequest) { return this.warden.me(req.user); }
  @Get('bills') bills(@Req() req: AuthenticatedRequest, @Query() query: WardenBillsQueryDto) { return this.warden.bills(req.user, query); }
  @Get('summary') summary(@Req() req: AuthenticatedRequest, @Query() query: WardenBillsQueryDto) { return this.warden.summary(req.user, query); }
  @Get('fine-policy') policy(@Req() req: AuthenticatedRequest) { return this.warden.policy(req.user); }
  @Put('fine-policy') savePolicy(@Req() req: AuthenticatedRequest, @Body() dto: FinePolicyDto) { return this.warden.savePolicy(req.user, dto); }
  @Patch('bills/:id/fine') adjustFine(@Req() req: AuthenticatedRequest, @Param('id') id: string, @Body() dto: FineAdjustmentDto) { return this.warden.adjustFine(req.user, id, dto); }
}
