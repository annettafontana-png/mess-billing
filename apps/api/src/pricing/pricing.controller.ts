import { Body, Controller, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateAddOnDto, UpdateAddOnDto, UpdateMealRatesDto } from './pricing.dto';
import { PricingService } from './pricing.service';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('pricing')
@UseGuards(JwtAuthGuard)
export class PricingController {
  constructor(private readonly pricing: PricingService) {}

  @Get()
  getConfiguration(@Req() req: AuthenticatedRequest) { return this.pricing.getConfiguration(req.user); }

  @Put('rates')
  updateRates(@Body() dto: UpdateMealRatesDto, @Req() req: AuthenticatedRequest) { return this.pricing.updateRates(req.user, dto); }

  @Post('addons')
  createAddOn(@Body() dto: CreateAddOnDto, @Req() req: AuthenticatedRequest) { return this.pricing.createAddOn(req.user, dto); }

  @Patch('addons/:id')
  updateAddOn(@Param('id') id: string, @Body() dto: UpdateAddOnDto, @Req() req: AuthenticatedRequest) { return this.pricing.updateAddOn(req.user, id, dto); }
}
