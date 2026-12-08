import { Body, Controller, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { BillingChargeDto, BillingGenerateDto, BillingPeriodDto } from './billing.dto';
import { BillingService } from './billing.service';
type AuthenticatedRequest=Request&{user:AuthUser};
@Controller('billing')
@UseGuards(JwtAuthGuard)
export class BillingController {
 constructor(private readonly billing:BillingService){}
 @Get('charges') charges(@Req() req:AuthenticatedRequest){return this.billing.charges(req.user);}
 @Post('charges') addCharge(@Req() req:AuthenticatedRequest,@Body() dto:BillingChargeDto){return this.billing.addCharge(req.user,dto);}
 @Patch('charges/:id') updateCharge(@Req() req:AuthenticatedRequest,@Param('id') id:string,@Body() dto:Partial<BillingChargeDto>&{isActive?:boolean}){return this.billing.updateCharge(req.user,id,dto);}
 @Get('preview') preview(@Req() req:AuthenticatedRequest,@Query() p:BillingPeriodDto,@Query('includeAdditionalCharges') include?:string){return this.billing.preview(req.user,p,include!=='false');}
 @Get() list(@Req() req:AuthenticatedRequest,@Query() p:BillingPeriodDto){return this.billing.list(req.user,p);}
 @Post('generate') generate(@Req() req:AuthenticatedRequest,@Body() p:BillingGenerateDto){return this.billing.generate(req.user,p);}
 @Post(':id/issue') issue(@Req() req:AuthenticatedRequest,@Param('id') id:string){return this.billing.issue(req.user,id);}
}
