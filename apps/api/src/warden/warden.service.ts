import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { FinesService } from '../fines/fines.service';
import { FineAdjustmentDto, FinePolicyDto, WardenBillsQueryDto } from './warden.dto';

const OPEN = ['ISSUED', 'PARTIALLY_PAID'];

@Injectable()
export class WardenService {
  constructor(private readonly prisma: PrismaService, private readonly fines: FinesService) {}

  private async scope(actor: AuthUser) {
    if (actor.role !== 'WARDEN' || !actor.hostelId) throw new ForbiddenException('Warden account required');
    const user = await this.prisma.user.findFirst({ where: { id: actor.userId, role: 'WARDEN', isActive: true, hostelId: actor.hostelId }, select: { id: true, name: true, email: true } });
    if (!user) throw new ForbiddenException('Warden account is not active');
    return { hostelId: actor.hostelId, user };
  }

  async me(actor: AuthUser) {
    const { hostelId, user } = await this.scope(actor);
    const hostel = await this.prisma.hostel.findUnique({ where: { id: hostelId }, select: { id: true, name: true, slug: true, messes: { select: { id: true, name: true, slug: true } } } });
    return { user, hostel };
  }

  private async load(actor: AuthUser, q: WardenBillsQueryDto, take: number) {
    const { hostelId } = await this.scope(actor);
    const policy = await this.fines.policyForHostel(hostelId);
    const now = new Date();
    const where: any = { mess: { hostelId }, status: { in: ['ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID'] } };
    if (q.messId) where.messId = q.messId;
    if (q.year) where.periodYear = q.year;
    if (q.month) where.periodMonth = q.month;
    if (q.status === 'OVERDUE') {
      where.status = { in: OPEN };
      where.dueAt = { lt: now };
    } else if (q.status) where.status = q.status;
    if (q.q?.trim()) {
      const term = q.q.trim();
      where.student = { OR: [{ name: { contains: term, mode: 'insensitive' } }, { rollNumber: { contains: term, mode: 'insensitive' } }, { roomNumber: { contains: term, mode: 'insensitive' } }] };
    }
    const bills = await this.prisma.bill.findMany({
      where,
      include: {
        student: { select: { id: true, name: true, rollNumber: true, roomNumber: true, phone: true } },
        mess: { select: { id: true, name: true, slug: true } },
        paymentSubmissions: { orderBy: { createdAt: 'desc' }, take: 1, select: { id: true, status: true, amount: true, reference: true, receiptPath: true, createdAt: true } },
      },
      orderBy: [{ periodYear: 'desc' }, { periodMonth: 'desc' }, { student: { name: 'asc' } }],
      take,
    });
    return bills.map(({ paymentSubmissions, ...bill }) => {
      const latest = paymentSubmissions[0];
      return {
        ...bill,
        fine: this.fines.describe(bill, policy, now),
        overdue: OPEN.includes(bill.status) && !!bill.dueAt && bill.dueAt < now,
        latestPayment: latest ? { id: latest.id, status: latest.status, amount: Number(latest.amount), reference: latest.reference, createdAt: latest.createdAt, hasReceipt: !!latest.receiptPath } : null,
      };
    });
  }

  bills(actor: AuthUser, q: WardenBillsQueryDto) {
    return this.load(actor, q, 500);
  }

  async summary(actor: AuthUser, q: WardenBillsQueryDto) {
    const rows = await this.load(actor, { ...q, status: undefined }, 5000);
    const live = rows.filter((r) => r.status !== 'VOID');
    const sum = (list: typeof rows, pick: (r: (typeof rows)[number]) => number) => Math.round(list.reduce((s, r) => s + pick(r), 0) * 100) / 100;
    const paid = live.filter((r) => r.status === 'PAID');
    const open = live.filter((r) => OPEN.includes(r.status));
    return {
      bills: live.length,
      paid: paid.length,
      unpaid: open.length,
      overdue: open.filter((r) => r.overdue).length,
      billedAmount: sum(live, (r) => r.fine.totalAmount),
      collectedAmount: sum(paid, (r) => r.fine.amountDue),
      outstandingAmount: sum(open, (r) => r.fine.amountDue),
      fineOutstanding: sum(open, (r) => r.fine.fine),
      fineCollected: sum(paid, (r) => r.fine.fine),
    };
  }

  async policy(actor: AuthUser) {
    const { hostelId } = await this.scope(actor);
    return this.fines.policyForHostel(hostelId);
  }

  async savePolicy(actor: AuthUser, dto: FinePolicyDto) {
    const { hostelId, user } = await this.scope(actor);
    const data = {
      graceDay: dto.graceDay,
      initialAmount: new Prisma.Decimal(dto.initialAmount),
      escalationAfterDays: dto.escalationAfterDays,
      escalationAmount: new Prisma.Decimal(dto.escalationAmount),
      maxAmount: dto.maxAmount === null || dto.maxAmount === undefined ? null : new Prisma.Decimal(dto.maxAmount),
      updatedById: user.id,
    };
    await this.prisma.hostelFinePolicy.upsert({ where: { hostelId }, create: { hostelId, ...data }, update: data });
    const messes = await this.prisma.mess.findMany({ where: { hostelId }, select: { id: true } });
    if (messes.length) await this.prisma.auditLog.createMany({ data: messes.map((m) => ({ messId: m.id, actorId: user.id, action: 'HOSTEL_FINE_POLICY_UPDATED', entityType: 'HostelFinePolicy', entityId: hostelId, metadata: { graceDay: dto.graceDay, initialAmount: dto.initialAmount, escalationAfterDays: dto.escalationAfterDays, escalationAmount: dto.escalationAmount, maxAmount: dto.maxAmount ?? null } })) });
    // Fines are computed from the policy on every read, so all unpaid bills follow the new policy automatically.
    return this.fines.policyForHostel(hostelId);
  }

  async adjustFine(actor: AuthUser, billId: string, dto: FineAdjustmentDto) {
    const { hostelId, user } = await this.scope(actor);
    const bill = await this.prisma.bill.findFirst({ where: { id: billId, mess: { hostelId } } });
    if (!bill) throw new NotFoundException('Bill not found in this hostel');
    if (!OPEN.includes(bill.status)) throw new BadRequestException('The fine can only be changed on issued, unpaid bills');
    const pending = await this.prisma.studentPaymentSubmission.count({ where: { billId, status: 'PENDING' } });
    if (pending) throw new BadRequestException('A payment for this bill is awaiting review. Change the fine after it is approved or rejected.');
    const updated = await this.prisma.$transaction(async (tx) => {
      const next = await tx.bill.update({ where: { id: billId }, data: { fineAdjustment: new Prisma.Decimal(dto.adjustment), fineAdjustmentNote: dto.note?.trim() || null, fineAdjustedById: user.id } });
      await tx.notification.create({ data: { messId: bill.messId, userId: bill.studentId, title: 'Late fine updated', body: 'Your warden updated the late fine on your ' + String(bill.periodMonth).padStart(2, '0') + '/' + bill.periodYear + ' mess bill.', data: { billId } } });
      await tx.auditLog.create({ data: { messId: bill.messId, actorId: user.id, action: 'WARDEN_FINE_ADJUSTED', entityType: 'Bill', entityId: billId, metadata: { adjustment: dto.adjustment, previousAdjustment: Number(bill.fineAdjustment), note: dto.note ?? null } } });
      return next;
    });
    const policy = await this.fines.policyForHostel(hostelId);
    return { ...updated, fine: this.fines.describe(updated, policy) };
  }
}
