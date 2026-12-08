import { ForbiddenException, Injectable } from '@nestjs/common';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
@Injectable()
export class StudentPortalService {
 constructor(private prisma:PrismaService){}
 private scope(a:AuthUser){if(!a.messId||a.role!=='STUDENT')throw new ForbiddenException('Student account required');return {messId:a.messId,studentId:a.userId};}
 me(a:AuthUser){const s=this.scope(a);return this.prisma.user.findFirst({where:{id:s.studentId,messId:s.messId,role:'STUDENT'},select:{id:true,name:true,email:true,rollNumber:true,roomNumber:true,mess:{select:{name:true,slug:true}}}});}
 meals(a:AuthUser){const s=this.scope(a);return this.prisma.mealEntry.findMany({where:s,include:{addOns:true,dispute:true},orderBy:{serviceDate:'desc'}});}
 bills(a:AuthUser){const s=this.scope(a);return this.prisma.bill.findMany({where:{...s,status:{in:['ISSUED','PARTIALLY_PAID','PAID']}},include:{lines:true},orderBy:[{periodYear:'desc'},{periodMonth:'desc'}]});}
}