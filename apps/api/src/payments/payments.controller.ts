import { BadRequestException, Body, Controller, Headers, Param, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaymentsService } from './payments.service';

type AuthenticatedRequest = Request & { user: AuthUser; rawBody?: Buffer };

@Controller('payments')
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('bills/:billId/link')
  @UseGuards(JwtAuthGuard)
  createLink(@Param('billId') billId: string, @Req() req: AuthenticatedRequest) {
    return this.payments.createPaymentLink(billId, req.user);
  }

  @Post('webhook/razorpay')
  handleRazorpayWebhook(
    @Req() req: AuthenticatedRequest,
    @Headers('x-razorpay-signature') signature?: string,
  ) {
    if (!req.rawBody) throw new BadRequestException('Raw webhook body is unavailable');
    return this.payments.handleRazorpayWebhook(req.rawBody, signature);
  }
}
