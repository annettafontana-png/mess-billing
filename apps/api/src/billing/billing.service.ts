import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillStatus, MealStatus, Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { BillingPeriodDto } from './billing.dto';
@Injectable()
export class BillingService {
 constructor(private readonly prisma:PrismaService){}
 private manager(actor:AuthUser){if(!actor.messId||actor.role!==UserRole.MESS_MANAGER)throw new ForbiddenException('Only the mess manager can generate and issue bills');return actor.messId;}
 private range(p:BillingPeriodDto){if(!p.year||!p.month)throw new BadRequestException('Select a billing year and month');return {start:new Date(Date.UTC(p.year,p.month-1,1)),end:new Date(Date.UTC(p.year,p.month,1))};}
 async preview(actor:AuthUser,p:BillingPeriodDto){
  const messId=this.manager(actor),{start,end}=this.range(p);
  const [students,meals,existing]=await Promise.all([
   this.prisma.user.findMany({where:{messId,role:UserRole.STUDENT},select:{id:true,name:true,rollNumber:true,roomNumber:true},orderBy:{name:'asc'}}),
   this.prisma.mealEntry.findMany({where:{messId,serviceDate:{gte:start,lt:end},status:MealStatus.CONFIRMED},include:{addOns:true},orderBy:{serviceDate:'asc'}}),
   this.prisma.bill.findMany({where:{messId,periodYear:p.year!,periodMonth:p.month!},select:{studentId:true,status:true,totalAmount:true}})
  ]);
  const billed=new Map(existing.map(b=>[b.studentId,b]));
  const grouped=new Map<string,{student:(typeof students)[number];mealCount:number;baseAmount:number;addOnAmount:number;totalAmount:number}>();
  const byId=new Map(students.map(s=>[s.id,s]));
  for(const meal of meals){const student=byId.get(meal.studentId);if(!student)continue;const row=grouped.get(meal.studentId)||{student,mealCount:0,baseAmount:0,addOnAmount:0,totalAmount:0};row.mealCount++;row.baseAmount+=Number(meal.basePrice);row.addOnAmount+=meal.addOns.reduce((sum,a)=>sum+Number(a.lineTotal),0);row.totalAmount=row.baseAmount+row.addOnAmount;grouped.set(meal.studentId,row);}
  const rows=[...grouped.values()].map(row=>({...row,existingBill:billed.has(row.student.id)?{status:billed.get(row.student.id)!.status,totalAmount:Number(billed.get(row.student.id)!.totalAmount)}:null}));
  return {period:{year:p.year,month:p.month},studentsWithMeals:rows.length,mealEntries:meals.length,baseTotal:rows.reduce((s,r)=>s+r.baseAmount,0),addOnTotal:rows.reduce((s,r)=>s+r.addOnAmount,0),grandTotal:rows.reduce((s,r)=>s+r.totalAmount,0),alreadyGenerated:existing.length,students:rows};
 }
 async generate(actor:AuthUser,p:BillingPeriodDto){
  const messId=this.manager(actor),{start,end}=this.range(p);
  const meals=await this.prisma.mealEntry.findMany({where:{messId,serviceDate:{gte:start,lt:end},status:MealStatus.CONFIRMED},include:{addOns:true},orderBy:{serviceDate:'asc'}});
  const grouped=new Map<string,typeof meals>();for(const m of meals){const a=grouped.get(m.studentId)||[];a.push(m);grouped.set(m.studentId,a);}
  const existing=await this.prisma.bill.findMany({where:{messId,periodYear:p.year!,periodMonth:p.month!},select:{studentId:true}});
  const existingIds=new Set(existing.map(x=>x.studentId));let created=0;
  for(const [studentId,items] of [...grouped.entries()].filter(([id])=>!existingIds.has(id))){
   const base=items.reduce((s,m)=>s.add(m.basePrice),new Prisma.Decimal(0));
   const addon=items.reduce((s,m)=>s.add(m.addOns.reduce((a,x)=>a.add(x.lineTotal),new Prisma.Decimal(0))),new Prisma.Decimal(0));
   const lines=items.flatMap(m=>[{mealEntryId:m.id,description:m.type+' meal · '+m.serviceDate.toISOString().slice(0,10),quantity:1,unitPrice:m.basePrice,amount:m.basePrice},...m.addOns.map(a=>({mealEntryId:m.id,description:a.itemName,quantity:a.quantity,unitPrice:a.unitPrice,amount:a.lineTotal}))]);
   try{await this.prisma.bill.create({data:{messId,studentId,periodYear:p.year!,periodMonth:p.month!,baseAmount:base,addOnAmount:addon,totalAmount:base.add(addon),status:BillStatus.DRAFT,lines:{create:lines}}});created++;}
   catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')continue;throw e;}
  }
  await this.prisma.auditLog.create({data:{messId,actorId:actor.userId,action:'MONTHLY_BILLS_GENERATED',entityType:'Bill',entityId:p.year+'-'+String(p.month).padStart(2,'0'),metadata:{created,skippedExisting:existingIds.size,periodYear:p.year,periodMonth:p.month}}});
  return {created,skippedExisting:existingIds.size,period:{year:p.year,month:p.month}};
 }
 list(actor:AuthUser,p?:BillingPeriodDto){const messId=this.manager(actor);return this.prisma.bill.findMany({where:{messId,...(p?.year&&p?.month?{periodYear:p.year,periodMonth:p.month}:{})},include:{student:{select:{id:true,name:true,rollNumber:true,roomNumber:true}},_count:{select:{lines:true}}},orderBy:[{periodYear:'desc'},{periodMonth:'desc'},{student:{name:'asc'}}]});}
 async issue(actor:AuthUser,id:string){const messId=this.manager(actor);const bill=await this.prisma.bill.findFirst({where:{id,messId}});if(!bill)throw new NotFoundException('Bill not found in this mess');if(bill.status!==BillStatus.DRAFT)throw new ConflictException('Only draft bills can be issued');return this.prisma.bill.update({where:{id},data:{status:BillStatus.ISSUED,issuedAt:new Date()},include:{student:{select:{name:true,rollNumber:true}}}});}
}