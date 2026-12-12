import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FinesModule } from '../fines/fines.module';
import { PrismaService } from '../prisma.service';
import { WardenAuthController } from './warden-auth.controller';
import { WardenController } from './warden.controller';
import { WardenService } from './warden.service';

@Module({ imports: [AuthModule, FinesModule], controllers: [WardenAuthController, WardenController], providers: [PrismaService, WardenService, JwtAuthGuard] })
export class WardenModule {}
