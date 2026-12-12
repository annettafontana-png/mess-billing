import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { PrismaService } from '../prisma.service';
import { WardenAuthController } from './warden-auth.controller';

@Module({ imports: [AuthModule], controllers: [WardenAuthController], providers: [PrismaService] })
export class WardenModule {}
