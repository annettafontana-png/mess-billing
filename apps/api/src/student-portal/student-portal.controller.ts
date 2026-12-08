import { Controller,Get,Req,UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { StudentPortalService } from './student-portal.service';
@Controller('student-portal') @UseGuards(JwtAuthGuard)
export class StudentPortalController {
 constructor(private portal:StudentPortalService){}
 @Get('me') me(@Req() r:Request&{user:AuthUser}){return this.portal.me(r.user);}
 @Get('meals') meals(@Req() r:Request&{user:AuthUser}){return this.portal.meals(r.user);}
 @Get('bills') bills(@Req() r:Request&{user:AuthUser}){return this.portal.bills(r.user);}
}