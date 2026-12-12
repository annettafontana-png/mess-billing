import { Module } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { FinesService } from './fines.service';

@Module({ providers: [FinesService, PrismaService], exports: [FinesService] })
export class FinesModule {}
