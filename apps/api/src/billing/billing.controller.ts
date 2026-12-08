import { Body, Controller, Get, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BillingPeriodDto } from './billing.dto';
import { BillingService } from './billing.service';
type AuthenticatedRequest=Request&{user:AuthUser};
@Controller('billing')
@UseGuards(JwtAuthGuard)
export class BillingController{
 constructor(private readonly billing:BillingService){}
 @Get('preview') preview(@Req() req:AuthenticatedRequest,@Query() p:BillingPeriodDto){return this.billing.preview(req.user,p);}
 @Get() list(@Req() req:AuthenticatedRequest,@Query() p:BillingPeriodDto){return this.billing.list(req.user,p);}
 @Post('generate') generate(@Req() req:AuthenticatedRequest,@Body() p:BillingPeriodDto){return this.billing.generate(req.user,p);}
 @Post(':id/issue') issue(@Req() req:AuthenticatedRequest,@Param('id') id:string){return this.billing.issue(req.user,id);}
}