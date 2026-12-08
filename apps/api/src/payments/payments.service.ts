import { BadRequestException, Injectable, InternalServerErrorException, NotFoundException, ServiceUnavailableException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillStatus, PaymentStatus, UserRole } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async createPaymentLink(_billId: string, _actor: AuthUser) {
    throw new ServiceUnavailableException(
      'Online gateway checkout is not enabled yet. This mess uses its configured offline payment instructions until a gateway is selected for the tenant.',
    );
  }

  async handleRazorpayWebhook(rawBody: Buffer, signature?: string) {
    const webhookSecret = this.config.get<string>('RAZORPAY_WEBHOOK_SECRET');
    if (!webhookSecret) throw new InternalServerErrorException('Payment webhook is not configured');
    if (!signature) throw new UnauthorizedException('Missing webhook signature');
    const expected = createHmac('sha256', webhookSecret).update(rawBody).digest();
    let received: Buffer;
    try { received = Buffer.from(signature, 'hex'); } catch { throw new UnauthorizedException('Invalid webhook signature'); }
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      throw new UnauthorizedException('Invalid webhook signature');
    }

    const event = JSON.parse(rawBody.toString('utf8')) as {
      event?: string;
      payload?: {
        payment_link?: { entity?: { id?: string; status?: string; amount_paid?: number; amount?: number } };
        payment?: { entity?: { id?: string; payment_link_id?: string; status?: string } };
      };
    };
    if (event.event !== 'payment_link.paid') return { received: true, ignored: true };

    const link = event.payload?.payment_link?.entity;
    if (!link?.id) return { received: true, ignored: true };
    const payment = await this.prisma.payment.findUnique({ where: { providerLinkId: link.id } });
    if (!payment) throw new NotFoundException('Payment link is not registered yet; retry webhook delivery');
    if (payment.status === PaymentStatus.PAID) return { received: true, paid: true, duplicate: true };
    const paidPaise = Number(link.amount_paid ?? 0);
    const expectedPaise = Math.round(Number(payment.amount) * 100);
    if (link.status !== 'paid' || paidPaise < expectedPaise) {
      return { received: true, pending: true };
    }

    await this.prisma.$transaction(async tx => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.PAID,
          paidAt: new Date(),
          providerPaymentId: event.payload?.payment?.entity?.id,
          rawEvent: JSON.parse(rawBody.toString('utf8')),
        },
      });
      await tx.bill.update({ where: { id: payment.billId }, data: { status: BillStatus.PAID } });
      await tx.auditLog.create({
        data: {
          messId: payment.messId,
          action: 'BILL_PAYMENT_CONFIRMED',
          entityType: 'Bill',
          entityId: payment.billId,
          metadata: { paymentId: payment.id, providerLinkId: link.id, amount: payment.amount.toString() },
        },
      });
    });
    return { received: true, paid: true };
  }
}
