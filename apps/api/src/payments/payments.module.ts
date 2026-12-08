import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PrismaService } from '../prisma.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
@Module({ controllers: [PaymentsController], providers: [PaymentsService, PrismaService, JwtAuthGuard] })
export class PaymentsModule {}
