import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AuthModule } from './auth/auth.module';
import { MealsModule } from './meals/meals.module';
import { PaymentsModule } from './payments/payments.module';
import { PrismaService } from './prisma.service';
@Module({ imports: [ConfigModule.forRoot({ isGlobal: true }), AuthModule, MealsModule, PaymentsModule], providers: [PrismaService] })
export class AppModule {}
