import { Body, Controller, Get, Param, Post, Put, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { ChangePasswordDto } from './change-password.dto';
import { RegisterMessDto } from './register-mess.dto';
import { UpdatePaymentSetupDto } from './update-payment-setup.dto';
import { AuthUser } from './auth.types';
import { JwtAuthGuard } from './jwt-auth.guard';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('auth')
export class AuthController {
 constructor(private auth: AuthService) {}

 @Post('register-mess')
 registerMess(@Body() dto: RegisterMessDto) {
  return this.auth.registerMess(dto);
 }

 @Get('payment-method/:messSlug')
 getPaymentMethod(@Param('messSlug') messSlug: string) {
  return this.auth.getPublicPaymentMethod(messSlug);
 }

 @Put('payment-method')
 @UseGuards(JwtAuthGuard)
 updatePaymentMethod(@Body() dto: UpdatePaymentSetupDto, @Req() req: AuthenticatedRequest) {
  return this.auth.updatePaymentSetup(dto, req.user);
 }

 @Post('login')
 login(@Body() dto: LoginDto) {
  return this.auth.login(dto);
 }

 @Post('change-password')
 @UseGuards(JwtAuthGuard)
 changePassword(@Body() dto: ChangePasswordDto, @Req() req: AuthenticatedRequest) {
  return this.auth.changePassword(req.user, dto);
 }
}
