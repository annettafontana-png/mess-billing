import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { MealsModule } from './meals/meals.module';
import { StudentsModule } from './students/students.module';
import { PricingModule } from './pricing/pricing.module';
import { BillingModule } from './billing/billing.module';
import { StudentPortalModule } from './student-portal/student-portal.module';
import { DisputesModule } from './disputes/disputes.module';
import { PaymentsModule } from './payments/payments.module';
import { InventoryModule } from './inventory/inventory.module';
import { WardenModule } from './warden/warden.module';
import { PrismaService } from './prisma.service';
@Module({imports:[ConfigModule.forRoot({isGlobal:true}),AuthModule,MealsModule,StudentsModule,PricingModule,BillingModule,StudentPortalModule,DisputesModule,PaymentsModule,InventoryModule,WardenModule],providers:[PrismaService]})
export class AppModule {}
