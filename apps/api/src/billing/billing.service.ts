import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { BillStatus, MealStatus, Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { FinesService } from '../fines/fines.service';
import { SmsService } from '../sms/sms.service';
import { computeDueAt } from '../fines/fine.calc';
import { BillingChargeDto, BillingGenerateDto, BillingPeriodDto } from './billing.dto';
@Injectable()
export class BillingService {
 constructor(private readonly prisma:PrismaService,private readonly fines:FinesService,private readonly sms:SmsService){}
 private manager(actor:AuthUser){if(!actor.messId||actor.role!==UserRole.MESS_MANAGER)throw new ForbiddenException('Only the mess manager can generate and issue bills');return actor.messId;}
 private range(p:BillingPeriodDto){if(!p.year||!p.month)throw new BadRequestException('Select a billing year and month');return {start:new Date(Date.UTC(p.year,p.month-1,1)),end:new Date(Date.UTC(p.year,p.month,1))};}
 async charges(actor:AuthUser){return this.prisma.messBillingCharge.findMany({where:{messId:this.manager(actor)},orderBy:{createdAt:'asc'}});}
 async addCharge(actor:AuthUser,dto:BillingChargeDto){const messId=this.manager(actor);return this.prisma.messBillingCharge.create({data:{messId,name:dto.name.trim(),calculationType:dto.calculationType,value:new Prisma.Decimal(dto.value)}});}
 async updateCharge(actor:AuthUser,id:string,dto:Partial<BillingChargeDto>&{isActive?:boolean}){const messId=this.manager(actor);const old=await this.prisma.messBillingCharge.findFirst({where:{id,messId}});if(!old)throw new NotFoundException('Charge not found');return this.prisma.messBillingCharge.update({where:{id},data:{...(dto.name!==undefined?{name:dto.name.trim()}:{}),...(dto.calculationType?{calculationType:dto.calculationType}:{}),...(dto.value!==undefined?{value:new Prisma.Decimal(dto.value)}:{}),...(dto.isActive!==undefined?{isActive:dto.isActive}:{})}});}
 private amountForCharges(subtotal:Prisma.Decimal,charges:any[]){return charges.reduce((sum,c)=>sum.add(c.calculationType==='PERCENTAGE'?subtotal.mul(c.value).div(100).toDecimalPlaces(2):new Prisma.Decimal(c.value)),new Prisma.Decimal(0));}
 async preview(actor:AuthUser,p:BillingPeriodDto,includeAdditionalCharges=true){
  const messId=this.manager(actor),{start,end}=this.range(p);
  const [students,meals,existing,charges]=await Promise.all([
   this.prisma.user.findMany({where:{messId,role:UserRole.STUDENT},select:{id:true,name:true,rollNumber:true,roomNumber:true},orderBy:{name:'asc'}}),
   this.prisma.mealEntry.findMany({where:{messId,serviceDate:{gte:start,lt:end},status:MealStatus.CONFIRMED},include:{addOns:true},orderBy:{serviceDate:'asc'}}),
   this.prisma.bill.findMany({where:{messId,periodYear:p.year!,periodMonth:p.month!},select:{studentId:true,status:true,totalAmount:true}}),
   this.prisma.messBillingCharge.findMany({where:{messId,isActive:true},orderBy:{createdAt:'asc'}})
  ]);
  const billed=new Map(existing.map(b=>[b.studentId,b]));
  const grouped=new Map<string,{student:(typeof students)[number];mealCount:number;regularMealCount:number;baseAmount:number;addOnAmount:number}>();
  const byId=new Map(students.map(s=>[s.id,s]));
  for(const meal of meals){const student=byId.get(meal.studentId);if(!student)continue;const row=grouped.get(meal.studentId)||{student,mealCount:0,regularMealCount:0,baseAmount:0,addOnAmount:0};row.mealCount++;if(meal.mealTaken)row.regularMealCount++;row.baseAmount+=Number(meal.basePrice);row.addOnAmount+=meal.addOns.reduce((sum,a)=>sum+Number(a.lineTotal),0);grouped.set(meal.studentId,row);}
  const rows=[...grouped.values()].map(row=>{const subtotal=new Prisma.Decimal(row.baseAmount).add(row.addOnAmount);const chargeAmount=includeAdditionalCharges?this.amountForCharges(subtotal,charges).toNumber():0;return {...row,chargeAmount,totalAmount:subtotal.toNumber()+chargeAmount,existingBill:billed.has(row.student.id)?{status:billed.get(row.student.id)!.status,totalAmount:Number(billed.get(row.student.id)!.totalAmount)}:null};});
  return {period:{year:p.year,month:p.month},includeAdditionalCharges,studentsWithMeals:rows.length,mealEntries:meals.length,baseTotal:rows.reduce((s,r)=>s+r.baseAmount,0),addOnTotal:rows.reduce((s,r)=>s+r.addOnAmount,0),chargeTotal:rows.reduce((s,r)=>s+r.chargeAmount,0),activeCharges:charges,grandTotal:rows.reduce((s,r)=>s+r.totalAmount,0),alreadyGenerated:existing.length,students:rows};
 }
 async generate(actor:AuthUser,p:BillingGenerateDto){
  const messId=this.manager(actor),{start,end}=this.range(p),includeAdditionalCharges=p.includeAdditionalCharges!==false;
  const [meals,charges]=await Promise.all([this.prisma.mealEntry.findMany({where:{messId,serviceDate:{gte:start,lt:end},status:MealStatus.CONFIRMED},include:{addOns:true},orderBy:{serviceDate:'asc'}}),this.prisma.messBillingCharge.findMany({where:{messId,isActive:true},orderBy:{createdAt:'asc'}})]);
  const grouped=new Map<string,typeof meals>();for(const m of meals){const a=grouped.get(m.studentId)||[];a.push(m);grouped.set(m.studentId,a);}
  const existing=await this.prisma.bill.findMany({where:{messId,periodYear:p.year!,periodMonth:p.month!},select:{studentId:true}});
  const existingIds=new Set(existing.map(x=>x.studentId));let created=0;
  for(const [studentId,items] of [...grouped.entries()].filter(([id])=>!existingIds.has(id))){
   const base=items.reduce((s,m)=>s.add(m.basePrice),new Prisma.Decimal(0));
   const addon=items.reduce((s,m)=>s.add(m.addOns.reduce((a,x)=>a.add(x.lineTotal),new Prisma.Decimal(0))),new Prisma.Decimal(0));
   const subtotal=base.add(addon);
   const chargeLines=includeAdditionalCharges?charges.map(c=>{const amount=c.calculationType==='PERCENTAGE'?subtotal.mul(c.value).div(100).toDecimalPlaces(2):new Prisma.Decimal(c.value);return {description:c.name+(c.calculationType==='PERCENTAGE'?' ('+c.value.toString()+'%)':' (fixed)'),quantity:1,unitPrice:amount,amount};}):[];
   const additional=chargeLines.reduce((sum,line)=>sum.add(line.amount),new Prisma.Decimal(0));
   const lines=items.flatMap(m=>[...(m.mealTaken?[{mealEntryId:m.id,description:m.type+' meal · '+m.serviceDate.toISOString().slice(0,10),quantity:1,unitPrice:m.basePrice,amount:m.basePrice}]:[]),...m.addOns.map(a=>({mealEntryId:m.id,description:a.itemName,quantity:a.quantity,unitPrice:a.unitPrice,amount:a.lineTotal}))]);
   try{await this.prisma.bill.create({data:{messId,studentId,periodYear:p.year!,periodMonth:p.month!,baseAmount:base,addOnAmount:addon,additionalAmount:additional,totalAmount:subtotal.add(additional),status:BillStatus.DRAFT,lines:{create:[...lines,...chargeLines]}}});created++;}
   catch(e){if(e instanceof Prisma.PrismaClientKnownRequestError&&e.code==='P2002')continue;throw e;}
  }
  await this.prisma.auditLog.create({data:{messId,actorId:actor.userId,action:'MONTHLY_BILLS_GENERATED',entityType:'Bill',entityId:p.year+'-'+String(p.month).padStart(2,'0'),metadata:{created,skippedExisting:existingIds.size,periodYear:p.year,periodMonth:p.month,includeAdditionalCharges}}});
  return {created,skippedExisting:existingIds.size,includeAdditionalCharges,period:{year:p.year,month:p.month}};
 }
 async list(actor:AuthUser,p?:BillingPeriodDto){const messId=this.manager(actor);const policy=await this.fines.policyForMess(messId);const bills=await this.prisma.bill.findMany({where:{messId,...(p?.year&&p?.month?{periodYear:p.year,periodMonth:p.month}:{})},include:{student:{select:{id:true,name:true,rollNumber:true,roomNumber:true}},_count:{select:{lines:true}}},orderBy:[{periodYear:'desc'},{periodMonth:'desc'},{student:{name:'asc'}}]});return bills.map(b=>({...b,fine:this.fines.describe(b,policy)}));}
 async issue(actor:AuthUser,id:string){const messId=this.manager(actor);const bill=await this.prisma.bill.findFirst({where:{id,messId}});if(!bill)throw new NotFoundException('Bill not found in this mess');if(bill.status!==BillStatus.DRAFT)throw new ConflictException('Only draft bills can be issued');const policy=await this.fines.policyForMess(messId);const issuedAt=new Date();const issued=await this.prisma.bill.update({where:{id},data:{status:BillStatus.ISSUED,issuedAt,dueAt:computeDueAt(issuedAt,policy.graceDay)},include:{student:{select:{name:true,rollNumber:true}}}});void this.sms.sendBillIssued(id);return issued;}
}
