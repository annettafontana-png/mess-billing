import { hash } from 'bcryptjs';
import { BadRequestException, ConflictException, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { AuthUser } from '../auth/auth.types';
import { CreateStudentDto, ImportStudentsDto, StudentRowDto } from './student.dto';

@Injectable()
export class StudentsService {
  constructor(private readonly prisma: PrismaService) {}

  private assertStaff(actor: AuthUser) {
    if (!actor.messId || !['MESS_MANAGER', 'STAFF'].includes(actor.role)) {
      throw new ForbiddenException('Only mess managers and staff can manage students');
    }
    return actor.messId;
  }

  async list(actor: AuthUser) {
    const messId = this.assertStaff(actor);
    return this.prisma.user.findMany({
      where: { messId, role: 'STUDENT', isActive: true },
      select: { id: true, name: true, rollNumber: true, roomNumber: true, phone: true, email: true, createdAt: true },
      orderBy: [{ rollNumber: 'asc' }, { name: 'asc' }],
    });
  }

  private normalize(row: StudentRowDto) {
    const name = row.name?.trim();
    if (!name) throw new BadRequestException('Every student must have a name');
    return {
      name,
      rollNumber: row.rollNumber?.trim() || null,
      roomNumber: row.roomNumber?.trim() || null,
      phone: row.phone?.trim() || null,
      email: row.email?.trim().toLowerCase() || null,
    };
  }

  async create(actor: AuthUser, dto: CreateStudentDto) {
    const messId = this.assertStaff(actor);
    const data = this.normalize(dto);
    try {
      return await this.prisma.user.create({
        data: { ...data, messId, role: 'STUDENT' },
        select: { id: true, name: true, rollNumber: true, roomNumber: true, phone: true, email: true },
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('A student with this roll number or email already exists in this mess');
      throw error;
    }
  }

  async import(actor: AuthUser, dto: ImportStudentsDto) {
    const messId = this.assertStaff(actor);
    if (!dto.students?.length) throw new BadRequestException('No student rows were supplied');
    const rows = dto.students.map((row) => this.normalize(row));
    const seenRolls = new Set<string>();
    const seenEmails = new Set<string>();
    const duplicates: Array<{ row: number; reason: string }> = [];
    const candidates = rows.filter((row, index) => {
      const roll = row.rollNumber?.toLowerCase();
      const email = row.email?.toLowerCase();
      if (roll && seenRolls.has(roll)) { duplicates.push({ row: index + 1, reason: 'Duplicate roll number in uploaded file' }); return false; }
      if (email && seenEmails.has(email)) { duplicates.push({ row: index + 1, reason: 'Duplicate email in uploaded file' }); return false; }
      if (roll) seenRolls.add(roll);
      if (email) seenEmails.add(email);
      return true;
    });

    const existing = await this.prisma.user.findMany({
      where: { messId, role: 'STUDENT', OR: [
        { rollNumber: { in: candidates.map(x => x.rollNumber).filter((x): x is string => !!x) } },
        { email: { in: candidates.map(x => x.email).filter((x): x is string => !!x) } },
      ] },
      select: { rollNumber: true, email: true },
    });
    const existingRolls = new Set(existing.map(x => x.rollNumber?.toLowerCase()).filter(Boolean));
    const existingEmails = new Set(existing.map(x => x.email?.toLowerCase()).filter(Boolean));
    const ready = candidates.filter((row, index) => {
      if (row.rollNumber && existingRolls.has(row.rollNumber.toLowerCase())) { duplicates.push({ row: index + 1, reason: 'Roll number already exists' }); return false; }
      if (row.email && existingEmails.has(row.email.toLowerCase())) { duplicates.push({ row: index + 1, reason: 'Email already exists' }); return false; }
      return true;
    });

    const batch = await this.prisma.$transaction(async tx => {
      const created = await tx.user.createMany({
        data: ready.map(row => ({ ...row, messId, role: 'STUDENT' })),
        skipDuplicates: true,
      });
      const importBatch = await tx.studentImportBatch.create({
        data: { messId, uploadedById: actor.userId, fileName: dto.fileName, status: 'COMPLETED', rowCount: created.count },
        select: { id: true, fileName: true, rowCount: true, status: true, createdAt: true },
      });
      await tx.auditLog.create({
        data: { messId, actorId: actor.userId, action: 'STUDENT_ROSTER_IMPORTED', entityType: 'StudentImportBatch', entityId: importBatch.id,
          metadata: { imported: created.count, skipped: duplicates.length, submitted: rows.length } },
      });
      return { importBatch, imported: created.count };
    });
    return { ...batch, skipped: duplicates.length, duplicates };
  }

  async update(actor: AuthUser, studentId: string, dto: CreateStudentDto) {
    const messId = this.assertStaff(actor);
    const data = this.normalize(dto);
    try {
      return await this.prisma.user.update({
        where: { id: studentId, messId, role: 'STUDENT' },
        data,
        select: { id: true, name: true, rollNumber: true, roomNumber: true, phone: true, email: true },
      });
    } catch (error: any) {
      if (error?.code === 'P2025') throw new BadRequestException('Student not found in this mess');
      if (error?.code === 'P2002') throw new ConflictException('A student with this roll number or email already exists in this mess');
      throw error;
    }
  }

  async setCredentials(actor: AuthUser, studentId: string, temporaryPassword: string) {
    if (!actor.messId || actor.role !== 'MESS_MANAGER') throw new ForbiddenException('Only the mess manager can provision or reset student passwords');
    const student = await this.prisma.user.findFirst({ where: { id: studentId, messId: actor.messId, role: 'STUDENT', isActive: true }, select: { id: true, name: true } });
    if (!student) throw new BadRequestException('Student not found in this mess');
    await this.prisma.user.update({ where: { id: studentId }, data: { passwordHash: await hash(temporaryPassword, 12), mustChangePassword: true } });
    await this.prisma.auditLog.create({ data: { messId: actor.messId, actorId: actor.userId, action: 'STUDENT_CREDENTIALS_RESET', entityType: 'User', entityId: studentId } });
    return { studentId, name: student.name, credentialsUpdated: true };
  }
}
