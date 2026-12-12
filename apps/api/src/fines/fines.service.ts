import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';
import { DEFAULT_POLICY, FineBreakdown, FinePolicyInput, computeFine } from './fine.calc';

type PolicyRow = { graceDay: number; initialAmount: unknown; escalationAfterDays: number; escalationAmount: unknown; maxAmount: unknown };
type BillLike = { status: string; totalAmount: unknown; dueAt: Date | null; fineAdjustment: unknown; fineAmount: unknown };

export const toPolicyInput = (p: PolicyRow): FinePolicyInput => ({
  graceDay: p.graceDay,
  initialAmount: Number(p.initialAmount),
  escalationAfterDays: p.escalationAfterDays,
  escalationAmount: Number(p.escalationAmount),
  maxAmount: p.maxAmount === null || p.maxAmount === undefined ? null : Number(p.maxAmount),
});

@Injectable()
export class FinesService {
  constructor(private readonly prisma: PrismaService) {}

  async policyForMess(messId: string): Promise<FinePolicyInput> {
    const mess = await this.prisma.mess.findUnique({ where: { id: messId }, select: { hostel: { select: { finePolicy: true } } } });
    const policy = mess?.hostel?.finePolicy;
    return policy ? toPolicyInput(policy) : DEFAULT_POLICY;
  }

  async policyForHostel(hostelId: string): Promise<FinePolicyInput> {
    const policy = await this.prisma.hostelFinePolicy.findUnique({ where: { hostelId } });
    return policy ? toPolicyInput(policy) : DEFAULT_POLICY;
  }

  /** Fine for one bill right now. A paid bill keeps the fine that was frozen when the payment was approved. */
  describe(bill: BillLike, policy: FinePolicyInput, now = new Date()): FineBreakdown & { totalAmount: number; amountDue: number } {
    const total = Number(bill.totalAmount);
    const adjustment = Number(bill.fineAdjustment ?? 0);
    if (bill.status === 'PAID' && bill.fineAmount !== null && bill.fineAmount !== undefined) {
      const fine = Number(bill.fineAmount);
      return { daysLate: 0, automaticFine: fine - adjustment, adjustment, fine, frozen: true, totalAmount: total, amountDue: Math.round((total + fine) * 100) / 100 };
    }
    const open = bill.status === 'ISSUED' || bill.status === 'PARTIALLY_PAID';
    const base: FineBreakdown = open && bill.dueAt ? computeFine(policy, bill.dueAt, now, adjustment) : { daysLate: 0, automaticFine: 0, adjustment: 0, fine: 0, frozen: false };
    return { ...base, totalAmount: total, amountDue: Math.round((total + base.fine) * 100) / 100 };
  }
}
