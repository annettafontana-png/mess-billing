import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../prisma.service';
import { normalizePhone } from '../auth/phone.util';
import { DEFAULT_BILL_TEMPLATE, SmsConfig, buildSmsRequest, formatDueDate, renderTemplate } from './sms.util';

@Injectable()
export class SmsService {
  private readonly logger = new Logger(SmsService.name);

  constructor(private readonly prisma: PrismaService, private readonly config: ConfigService) {}

  private settings(): SmsConfig {
    const get = (key: string) => (this.config.get<string>(key) ?? '').trim();
    return {
      apiUrl: get('SMS_API_URL'),
      apiKey: get('SMS_API_KEY'),
      senderId: get('SMS_SENDER_ID'),
      templateId: get('SMS_TEMPLATE_ID'),
      countryPrefix: get('SMS_COUNTRY_PREFIX'),
      billTemplate: get('SMS_BILL_TEMPLATE') || DEFAULT_BILL_TEMPLATE,
    };
  }

  /** Sends the "bill issued" SMS. Never throws: a failed SMS must not block issuing the bill. Every attempt is stored in SmsLog. */
  async sendBillIssued(billId: string): Promise<void> {
    try {
      const bill = await this.prisma.bill.findUnique({
        where: { id: billId },
        select: { id: true, messId: true, studentId: true, periodYear: true, periodMonth: true, totalAmount: true, dueAt: true, student: { select: { name: true, phone: true } }, mess: { select: { name: true } } },
      });
      if (!bill) return;
      const already = await this.prisma.smsLog.findFirst({ where: { billId, purpose: 'BILL_ISSUED', status: 'SENT' }, select: { id: true } });
      if (already) return;
      const phone = normalizePhone(bill.student.phone);
      const log = (status: 'SENT' | 'FAILED' | 'SKIPPED', detail: string) =>
        this.prisma.smsLog.create({ data: { messId: bill.messId, userId: bill.studentId, billId, phone: phone || bill.student.phone || '', purpose: 'BILL_ISSUED', status, providerResponse: detail.slice(0, 500) } });
      const cfg = this.settings();
      if (!phone) { await log('SKIPPED', 'Student has no valid 10-digit phone number'); return; }
      if (!cfg.apiUrl || !cfg.apiKey) { await log('SKIPPED', 'SMS_API_URL / SMS_API_KEY not configured'); return; }
      const message = renderTemplate(cfg.billTemplate, {
        name: bill.student.name,
        month: String(bill.periodMonth).padStart(2, '0'),
        year: bill.periodYear,
        amount: Number(bill.totalAmount).toFixed(2),
        due: formatDueDate(bill.dueAt),
        mess: bill.mess.name,
      });
      try {
        const res = await fetch(buildSmsRequest(cfg, phone, message).url, { method: 'GET', signal: AbortSignal.timeout(10000) });
        const body = await res.text();
        await log(res.ok ? 'SENT' : 'FAILED', 'HTTP ' + res.status + ' ' + body);
      } catch (error) {
        await log('FAILED', error instanceof Error ? error.message : 'Request failed');
      }
    } catch (error) {
      this.logger.error('SMS for bill ' + billId + ' could not be processed: ' + (error instanceof Error ? error.message : String(error)));
    }
  }
}
