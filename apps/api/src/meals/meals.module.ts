import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MealsController } from './meals.controller';
import { MealsService } from './meals.service';
@Module({ controllers: [MealsController], providers: [MealsService, PrismaService, JwtAuthGuard] })
export class MealsModule {}
