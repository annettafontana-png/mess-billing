import { Module } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { FinesModule } from '../fines/fines.module';
import { PrismaService } from '../prisma.service';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';
@Module({ imports: [FinesModule], controllers: [PaymentsController], providers: [PaymentsService, PrismaService, JwtAuthGuard] })
export class PaymentsModule {}
