import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateStudentDto, ImportStudentsDto, StudentCredentialDto } from './student.dto';
import { StudentsService } from './students.service';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('students')
@UseGuards(JwtAuthGuard)
export class StudentsController {
  constructor(private readonly students: StudentsService) {}
  @Get() list(@Req() req: AuthenticatedRequest) { return this.students.list(req.user); }
  @Post() create(@Body() dto: CreateStudentDto, @Req() req: AuthenticatedRequest) { return this.students.create(req.user, dto); }
  @Post('import') import(@Body() dto: ImportStudentsDto, @Req() req: AuthenticatedRequest) { return this.students.import(req.user, dto); }
  @Post(':id/credentials') setCredentials(@Param('id') id: string, @Body() dto: StudentCredentialDto, @Req() req: AuthenticatedRequest) { return this.students.setCredentials(req.user, id, dto.temporaryPassword); }
  @Put(':id') update(@Param('id') id: string, @Body() dto: CreateStudentDto, @Req() req: AuthenticatedRequest) { return this.students.update(req.user, id, dto); }
}
