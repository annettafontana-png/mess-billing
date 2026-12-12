import { Body, Controller, Get, Param, Patch, Post, Put, Req, Res, UploadedFile, UseGuards, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Request, Response } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { MAX_RECEIPT_BYTES, UploadedReceipt } from '../storage/receipt.util';
import { PaymentSetupDto, ReviewStudentPaymentDto, SubmitStudentPaymentDto } from './payments.dto';
import { PaymentsService } from './payments.service';
type AuthenticatedRequest = Request & { user: AuthUser };
@Controller('payments')
@UseGuards(JwtAuthGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}
  @Get('setup') getSetup(@Req() req: AuthenticatedRequest) { return this.payments.getSetup(req.user); }
  @Put('setup') saveSetup(@Req() req: AuthenticatedRequest, @Body() dto: PaymentSetupDto) { return this.payments.saveSetup(req.user, dto); }
  /** multipart/form-data: fields amount, reference, note (optional) and the receipt file in the field named "receipt". */
  @Post('bills/:billId/submit')
  @UseInterceptors(FileInterceptor('receipt', { limits: { fileSize: MAX_RECEIPT_BYTES, files: 1 } }))
  submit(@Param('billId') billId: string, @Body() dto: SubmitStudentPaymentDto, @UploadedFile() file: UploadedReceipt | undefined, @Req() req: AuthenticatedRequest) { return this.payments.submit(req.user, billId, dto, file); }
  @Get('mine') listStudent(@Req() req: AuthenticatedRequest) { return this.payments.listStudent(req.user); }
  @Get('submissions') listManager(@Req() req: AuthenticatedRequest) { return this.payments.listManager(req.user); }
  /** Receipt file for the student who owns it, the mess manager/staff of that mess, or the warden of its hostel. */
  @Get('receipts/:id')
  async receipt(@Param('id') id: string, @Req() req: AuthenticatedRequest, @Res() res: Response) {
    const file = await this.payments.getReceipt(req.user, id);
    res.set({ 'Content-Type': file.mime, 'Content-Disposition': 'inline', 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    res.send(file.data);
  }
  @Patch('submissions/:id/review') review(@Param('id') id: string, @Body() dto: ReviewStudentPaymentDto, @Req() req: AuthenticatedRequest) { return this.payments.review(req.user, id, dto); }
}
