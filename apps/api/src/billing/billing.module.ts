import { Module } from '@nestjs/common';
import { FinesModule } from '../fines/fines.module';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BillingController } from './billing.controller';
import { BillingService } from './billing.service';
@Module({imports:[FinesModule],controllers:[BillingController],providers:[BillingService,PrismaService,JwtAuthGuard]})
export class BillingModule {}