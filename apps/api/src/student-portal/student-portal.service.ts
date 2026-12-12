import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { FinesService } from '../fines/fines.service';
@Injectable()
export class StudentPortalService {
 constructor(private prisma:PrismaService,private fines:FinesService){}
 private scope(a:AuthUser){if(!a.messId||a.role!=='STUDENT')throw new ForbiddenException('Student account required');return {messId:a.messId,studentId:a.userId};}
 async me(a:AuthUser){const s=this.scope(a);const u=await this.prisma.user.findFirst({where:{id:s.studentId,messId:s.messId,role:'STUDENT'},select:{id:true,name:true,email:true,rollNumber:true,roomNumber:true,mustChangePassword:true,passwordHash:true,mess:{select:{name:true,slug:true}}}});if(!u)return null;const {passwordHash,...rest}=u;return {...rest,mustChangePassword:u.mustChangePassword||!passwordHash};}
 meals(a:AuthUser){const s=this.scope(a);return this.prisma.mealEntry.findMany({where:s,include:{addOns:true,dispute:true},orderBy:{serviceDate:'desc'}});}
 async bills(a:AuthUser){const s=this.scope(a);const policy=await this.fines.policyForMess(s.messId);const bills=await this.prisma.bill.findMany({where:{...s,status:{in:['ISSUED','PARTIALLY_PAID','PAID']}},include:{lines:true},orderBy:[{periodYear:'desc'},{periodMonth:'desc'}]});return bills.map(b=>({...b,fine:this.fines.describe(b,policy)}));}
}
