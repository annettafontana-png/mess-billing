import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma.service';
import { DisputesController } from './disputes.controller';
import { DisputesService } from './disputes.service';

@Module({ controllers: [DisputesController], providers: [DisputesService, PrismaService, JwtAuthGuard] })
export class DisputesModule {}
