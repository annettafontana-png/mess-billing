import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { AuthService } from './auth.service';
import { LoginDto } from './login.dto';
import { RegisterMessDto } from './register-mess.dto';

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

 @Post('login')
 login(@Body() dto: LoginDto) {
  return this.auth.login(dto);
 }
}
