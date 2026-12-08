import { Body, Controller, Get, Param, Patch, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { PaymentSetupDto, ReviewStudentPaymentDto, SubmitStudentPaymentDto } from './payments.dto';
import { PaymentsService } from './payments.service';
type AuthenticatedRequest = Request & { user: AuthUser };
@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Get('setup') getSetup(@Req() req: AuthenticatedRequest) { return this.payments.getSetup(req.user); }
  @Put('setup') saveSetup(@Req() req: AuthenticatedRequest, @Body() dto: PaymentSetupDto) { return this.payments.saveSetup(req.user, dto); }
  @Post('bills/:billId/submit') submit(@Param('billId') billId: string, @Body() dto: SubmitStudentPaymentDto, @Req() req: AuthenticatedRequest) { return this.payments.submit(req.user, billId, dto); }
  @Get('mine') listStudent(@Req() req: AuthenticatedRequest) { return this.payments.listStudent(req.user); }
  @Get('submissions') listManager(@Req() req: AuthenticatedRequest) { return this.payments.listManager(req.user); }
  @Patch('submissions/:id/review') review(@Param('id') id: string, @Body() dto: ReviewStudentPaymentDto, @Req() req: AuthenticatedRequest) { return this.payments.review(req.user, id, dto); }
}
