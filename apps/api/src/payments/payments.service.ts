import { BadRequestException, ForbiddenException, Injectable, InternalServerErrorException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { BillStatus, PaymentStatus, UserRole } from '@prisma/client';
import { createHmac, timingSafeEqual } from 'crypto';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';

@Injectable()
export class PaymentsService {
  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  async createPaymentLink(billId: string, actor: AuthUser) {
    if (!actor.messId || ![UserRole.MESS_MANAGER, UserRole.STAFF, UserRole.STUDENT].includes(actor.role)) throw new ForbiddenException('Only mess staff or the billed student can create a payment link');
    const bill = await this.prisma.bill.findFirst({
      where: {
        id: billId,
        messId: actor.messId,
        ...(actor.role === UserRole.STUDENT ? { studentId: actor.userId } : {}),
      },
      include: { student: { select: { name: true, email: true, phone: true } } },
    });
    if (!bill) throw new NotFoundException('Bill not found');
    if (![BillStatus.ISSUED, BillStatus.PARTIALLY_PAID].includes(bill.status)) {
      if (bill.status === BillStatus.PAID) throw new BadRequestException('This bill is already paid');
      throw new BadRequestException('Only issued bills can be paid');
    }

    const keyId = this.config.get<string>('RAZORPAY_KEY_ID');
    const keySecret = this.config.get<string>('RAZORPAY_KEY_SECRET');
    if (!keyId || !keySecret) throw new InternalServerErrorException('Online payments are not configured');

    const amountPaise = Math.round(Number(bill.totalAmount) * 100);
    if (!Number.isSafeInteger(amountPaise) || amountPaise <= 0) throw new BadRequestException('Bill amount must be greater than zero');
    const webUrl = this.config.get<string>('WEB_URL')?.split(',')[0];
    const payload = {
      amount: amountPaise,
      currency: 'INR',
      accept_partial: false,
      reference_id: bill.id,
      description: `MessFlow bill ${bill.periodMonth}/${bill.periodYear}`,
      customer: {
        name: bill.student.name,
        ...(bill.student.email ? { email: bill.student.email } : {}),
        ...(bill.student.phone ? { contact: bill.student.phone } : {}),
      },
      notify: { sms: false, email: false },
      reminder_enable: false,
      notes: { billId: bill.id, messId: actor.messId },
      ...(webUrl ? { callback_url: `${webUrl.replace(/\/$/, '')}/payment/return`, callback_method: 'get' } : {}),
    };

    const response = await fetch('https://api.razorpay.com/v1/payment_links', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${keyId}:${keySecret}`).toString('base64')}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    const result = await response.json() as { id?: string; short_url?: string; status?: string; error?: { description?: string } };
    if (!response.ok || !result.id || !result.short_url) {
      throw new BadRequestException(result.error?.description ?? 'Payment provider could not create a payment link');
    }

    const payment = await this.prisma.payment.create({
      data: {
        messId: actor.messId,
        billId: bill.id,
        providerLinkId: result.id,
        shortUrl: result.short_url,
        amount: bill.totalAmount,
        status: result.status === 'created' ? PaymentStatus.CREATED : PaymentStatus.PENDING,
      },
    });
    return { paymentId: payment.id, paymentUrl: payment.shortUrl, amount: payment.amount, currency: payment.currency, status: payment.status };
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
