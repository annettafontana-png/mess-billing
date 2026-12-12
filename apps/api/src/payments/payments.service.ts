import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillStatus, CollectionMethod, PaymentSubmissionStatus, Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { FinesService } from '../fines/fines.service';
import { PaymentSetupDto, ReviewStudentPaymentDto, SubmitStudentPaymentDto } from './payments.dto';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService, private readonly fines: FinesService) {}
  private manager(actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.MESS_MANAGER) throw new ForbiddenException('Only the mess manager can manage payment collection');
    return actor.messId;
  }
  private student(actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.STUDENT) throw new ForbiddenException('Student account required');
    return actor.messId;
  }
  async getSetup(actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.MESS_MANAGER &&
actor.role !== UserRole.STAFF &&
actor.role !== UserRole.STUDENT) throw new ForbiddenException('Mess account required');
    return this.prisma.messPaymentSetup.findUnique({ where: { messId: actor.messId } });
  }
  async saveSetup(actor: AuthUser, dto: PaymentSetupDto) {
    const messId = this.manager(actor);
    const upiId = dto.upiId?.trim() || null;
    const qrImageUrl = dto.qrImageUrl?.trim() || null;
    const instructions = dto.instructions?.trim() || null;
    if (dto.method === CollectionMethod.UPI_QR && !upiId && !qrImageUrl) throw new BadRequestException('Add a UPI ID or QR image URL for UPI collection');
    if (dto.method === CollectionMethod.SBI_COLLECT && !instructions) throw new BadRequestException('Add the SBI Collect portal instructions for students');
    if (dto.method === CollectionMethod.OTHER_MANUAL && !instructions) throw new BadRequestException('Add payment instructions for students');
    const saved = await this.prisma.messPaymentSetup.upsert({
      where: { messId },
      create: { messId, method: dto.method, upiId, qrImageUrl, institutionName: dto.institutionName?.trim() || null, instructions },
      update: { method: dto.method, upiId, qrImageUrl, institutionName: dto.institutionName?.trim() || null, instructions },
    });
    await this.prisma.auditLog.create({ data: { messId, actorId: actor.userId, action: 'MESS_PAYMENT_SETUP_UPDATED', entityType: 'MessPaymentSetup', entityId: saved.id, metadata: { method: dto.method } } });
    return saved;
  }
  async submit(actor: AuthUser, billId: string, dto: SubmitStudentPaymentDto) {
    const messId = this.student(actor);
    const bill = await this.prisma.bill.findFirst({ where: { id: billId, messId, studentId: actor.userId } });
    if (!bill) throw new NotFoundException('Bill not found');
    if (bill.status !== BillStatus.ISSUED &&
bill.status !== BillStatus.PARTIALLY_PAID) throw new BadRequestException('Only issued unpaid bills can receive payment submissions');
    const policy = await this.fines.policyForMess(messId);
    const due = this.fines.describe(bill, policy);
    const amountDue = new Prisma.Decimal(due.amountDue);
    if (new Prisma.Decimal(dto.amount).lessThan(amountDue)) throw new BadRequestException('This version supports full bill payment only. Enter the exact amount due: ' + due.amountDue.toFixed(2) + (due.fine > 0 ? ' (bill ' + due.totalAmount.toFixed(2) + ' + late fine ' + due.fine.toFixed(2) + ')' : ''));
    if (new Prisma.Decimal(dto.amount).greaterThan(amountDue)) throw new BadRequestException('Payment amount cannot exceed the amount due: ' + due.amountDue.toFixed(2));
    const pending = await this.prisma.studentPaymentSubmission.findFirst({ where: { billId, studentId: actor.userId, status: PaymentSubmissionStatus.PENDING } });
    if (pending) throw new ConflictException('A payment submission is already awaiting contractor review');
    return this.prisma.$transaction(async tx => {
      const submission = await tx.studentPaymentSubmission.create({
        data: { messId, billId, studentId: actor.userId, amount: new Prisma.Decimal(dto.amount), fineAtSubmission: new Prisma.Decimal(due.fine), reference: dto.reference.trim(), note: dto.note?.trim() || null },
      });
      const managers = await tx.user.findMany({ where: { messId, role: UserRole.MESS_MANAGER, isActive: true }, select: { id: true } });
      if (managers.length) await tx.notification.createMany({ data: managers.map(manager => ({
        messId, userId: manager.id, title: 'Student payment submitted',
        body: 'A student submitted a payment reference for bill review.',
        data: { paymentSubmissionId: submission.id, billId },
      })) });
      await tx.auditLog.create({ data: { messId, actorId: actor.userId, action: 'STUDENT_PAYMENT_SUBMITTED', entityType: 'StudentPaymentSubmission', entityId: submission.id, metadata: { billId, amount: dto.amount } } });
      return submission;
    });
  }
  async listStudent(actor: AuthUser) {
    const messId = this.student(actor);
    return this.prisma.studentPaymentSubmission.findMany({ where: { messId, studentId: actor.userId }, include: { bill: { select: { id: true, periodYear: true, periodMonth: true, totalAmount: true, status: true } } }, orderBy: { createdAt: 'desc' } });
  }
  async listManager(actor: AuthUser) {
    const messId = this.manager(actor);
    return this.prisma.studentPaymentSubmission.findMany({
      where: { messId },
      include: { student: { select: { id: true, name: true, rollNumber: true, roomNumber: true } }, bill: { select: { id: true, periodYear: true, periodMonth: true, totalAmount: true, status: true } } },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }
  async review(actor: AuthUser, id: string, dto: ReviewStudentPaymentDto) {
    const messId = this.manager(actor);
    const submission = await this.prisma.studentPaymentSubmission.findFirst({ where: { id, messId }, include: { bill: true } });
    if (!submission) throw new NotFoundException('Payment submission not found');
    if (submission.status !== PaymentSubmissionStatus.PENDING) throw new ConflictException('This payment submission has already been reviewed');
    if (dto.decision === 'APPROVED' && new Prisma.Decimal(submission.amount).lessThan(new Prisma.Decimal(submission.bill.totalAmount).add(submission.fineAtSubmission))) throw new BadRequestException('Payment amount does not cover the bill total');
    return this.prisma.$transaction(async tx => {
      const changed = await tx.studentPaymentSubmission.updateMany({ where: { id, status: PaymentSubmissionStatus.PENDING }, data: { status: dto.decision, reviewedById: actor.userId, reviewedAt: new Date(), reviewNote: dto.reviewNote?.trim() || null } });
      if (changed.count !== 1) throw new ConflictException('This payment submission has already been reviewed');
      if (dto.decision === 'APPROVED') {
        const updatedBill = await tx.bill.updateMany({ where: { id: submission.billId, messId, status: { in: [BillStatus.ISSUED, BillStatus.PARTIALLY_PAID] } }, data: { status: BillStatus.PAID, fineAmount: submission.fineAtSubmission } });
        if (updatedBill.count !== 1) throw new ConflictException('Bill is no longer awaiting payment');
      }
      const result = await tx.studentPaymentSubmission.findUniqueOrThrow({ where: { id }, include: { student: { select: { name: true } }, bill: true } });
      await tx.notification.create({ data: { messId, userId: submission.studentId, title: dto.decision === 'APPROVED' ? 'Payment verified' : 'Payment needs attention', body: dto.reviewNote?.trim() || (dto.decision === 'APPROVED' ? 'Your payment was verified and the bill is marked paid.' : 'Your payment submission was rejected. Please review the contractor note and resubmit.'), data: { paymentSubmissionId: id, billId: submission.billId, decision: dto.decision } } });
      await tx.auditLog.create({ data: { messId, actorId: actor.userId, action: 'STUDENT_PAYMENT_' + dto.decision, entityType: 'StudentPaymentSubmission', entityId: id, metadata: { billId: submission.billId } } });
      return result;
    });
  }
}
