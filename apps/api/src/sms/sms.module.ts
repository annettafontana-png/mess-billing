import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { SmsService } from './sms.service';

@Module({ providers: [SmsService, PrismaService], exports: [SmsService] })
export class SmsModule {}
