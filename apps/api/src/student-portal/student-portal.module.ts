import { Module } from '@nestjs/common';
import { FinesModule } from '../fines/fines.module';
import { PrismaService } from '../prisma.service';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StudentPortalController } from './student-portal.controller';
import { StudentPortalService } from './student-portal.service';
@Module({imports:[FinesModule],controllers:[StudentPortalController],providers:[StudentPortalService,PrismaService,JwtAuthGuard]})
export class StudentPortalModule {}