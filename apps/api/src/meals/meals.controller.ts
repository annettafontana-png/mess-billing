import { Body, Controller, Get, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateMealDto } from './create-meal.dto';
import { BulkMealDto } from './bulk-meal.dto';
import { MealsService } from './meals.service';
type AuthenticatedRequest = Request & { user: AuthUser };
@Controller('meals')
@UseGuards(JwtAuthGuard)
export class MealsController {
 constructor(private meals: MealsService) {}
 @Post() create(@Body() dto: CreateMealDto, @Req() req: AuthenticatedRequest) { return this.meals.create(dto, req.user); }
 @Post('bulk') bulk(@Body() dto: BulkMealDto, @Req() req: AuthenticatedRequest) { return this.meals.bulk(dto, req.user); }
 @Get() list(@Req() req: AuthenticatedRequest, @Query('serviceDate') serviceDate?: string) { return this.meals.list(req.user, serviceDate); }
}
