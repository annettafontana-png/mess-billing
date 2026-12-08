import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { MealType, Prisma, UserRole } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateMealDto } from './create-meal.dto';
import { BulkMealDto } from './bulk-meal.dto';

@Injectable()
export class MealsService {
 constructor(private prisma: PrismaService) {}
 async create(dto: CreateMealDto, actor: AuthUser) {
  if (!actor.messId || ![UserRole.MESS_MANAGER, UserRole.STAFF].includes(actor.role as UserRole)) throw new BadRequestException('Only mess staff can record meals');
  const student = await this.prisma.user.findFirst({ where: { id: dto.studentId, messId: actor.messId, role: UserRole.STUDENT, isActive: true }, select: { id: true, name: true } });
  if (!student) throw new NotFoundException('Student not found in this mess');
  const regularMeal = dto.regularMeal !== false;
  const inputs = dto.addOns ?? [];
  if (!regularMeal && !inputs.length) throw new BadRequestException('Select at least one add-on when the student did not take the regular meal');
  const rate = regularMeal ? await this.prisma.mealRate.findFirst({ where: { messId: actor.messId, type: dto.type as MealType, isActive: true } }) : null;
  if (regularMeal && !rate) throw new BadRequestException('No active price is configured for this meal');
  const ids = [...new Set(inputs.map(x => x.catalogItemId))];
  const catalog = ids.length ? await this.prisma.addOnCatalogItem.findMany({ where: { id: { in: ids }, messId: actor.messId, isActive: true } }) : [];
  if (catalog.length !== ids.length) throw new BadRequestException('One or more add-ons are unavailable');
  const byId = new Map(catalog.map(x => [x.id, x]));
  const addOnCreates = inputs.map(item => { const addon = byId.get(item.catalogItemId)!; const price = new Prisma.Decimal(addon.price); return { catalogItemId: addon.id, itemName: addon.name, unitPrice: price, quantity: item.quantity, lineTotal: price.mul(item.quantity) }; });
  const serviceDate = new Date(`${dto.serviceDate.slice(0,10)}T00:00:00.000Z`);
  try {
   return await this.prisma.$transaction(async tx => {
    const meal = await tx.mealEntry.create({ data: { messId: actor.messId!, studentId: student.id, markedById: actor.userId, type: dto.type, serviceDate, basePrice: rate?.unitPrice ?? new Prisma.Decimal(0), mealTaken: regularMeal, note: dto.note, addOns: { create: addOnCreates } }, include: { addOns: true, student: { select: { id: true, name: true } } } });
    await tx.notification.create({ data: { messId: actor.messId!, userId: student.id, title: `${dto.type[0]}${dto.type.slice(1).toLowerCase()} recorded`, body: regularMeal ? `Your ${dto.type.toLowerCase()} has been recorded. Open MessFlow to review it.` : `Only your selected ${dto.type.toLowerCase()} extras have been recorded; no regular meal charge was added.`, data: { mealEntryId: meal.id, serviceDate: dto.serviceDate } } });
    await tx.auditLog.create({ data: { messId: actor.messId!, actorId: actor.userId, action: 'MEAL_RECORDED', entityType: 'MealEntry', entityId: meal.id, metadata: { studentId: student.id, type: dto.type, regularMeal } } });
    return meal;
   });
  } catch (error) {
   if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') throw new BadRequestException('This student already has this meal recorded for the selected date');
   throw error;
  }
 }
 async bulk(dto: BulkMealDto, actor: AuthUser) {
  if (!actor.messId || ![UserRole.MESS_MANAGER, UserRole.STAFF].includes(actor.role as UserRole)) throw new BadRequestException('Only mess staff can record meals');
  const studentIds = [...new Set(dto.studentIds)];
  if (!studentIds.length) throw new BadRequestException('Select at least one student');
  const students = await this.prisma.user.findMany({ where: { id: { in: studentIds }, messId: actor.messId, role: UserRole.STUDENT, isActive: true }, select: { id: true } });
  if (students.length !== studentIds.length) throw new BadRequestException('One or more selected students are unavailable in this mess');
  const rate = await this.prisma.mealRate.findFirst({ where: { messId: actor.messId, type: dto.type, isActive: true } });
  if (!rate) throw new BadRequestException('No active price is configured for this meal');
  const serviceDate = new Date(`${dto.serviceDate.slice(0,10)}T00:00:00.000Z`);
  const before = await this.prisma.mealEntry.findMany({ where: { messId: actor.messId, studentId: { in: studentIds }, type: dto.type, serviceDate }, select: { studentId: true } });
  const already = new Set(before.map(x => x.studentId));
  const newIds = studentIds.filter(id => !already.has(id));
  const created = await this.prisma.$transaction(async tx => {
    const result = await tx.mealEntry.createMany({ data: newIds.map(studentId => ({ messId: actor.messId!, studentId, markedById: actor.userId, type: dto.type, serviceDate, basePrice: rate.unitPrice })), skipDuplicates: true });
    const inserted = await tx.mealEntry.findMany({ where: { messId: actor.messId!, studentId: { in: newIds }, type: dto.type, serviceDate }, select: { id: true, studentId: true } });
    const notifications = inserted.filter(x => !already.has(x.studentId));
    if (notifications.length) await tx.notification.createMany({ data: notifications.map(x => ({ messId: actor.messId!, userId: x.studentId, title: `${dto.type[0]}${dto.type.slice(1).toLowerCase()} recorded`, body: `Your ${dto.type.toLowerCase()} has been recorded. Open MessFlow to review it.`, data: { mealEntryId: x.id, serviceDate: dto.serviceDate } })) });
    if (result.count) await tx.auditLog.create({ data: { messId: actor.messId!, actorId: actor.userId, action: 'MEAL_ATTENDANCE_BULK_RECORDED', entityType: 'MealEntry', entityId: inserted[0]?.id ?? 'bulk', metadata: { type: dto.type, serviceDate: dto.serviceDate, created: result.count, requested: studentIds.length } } });
    return result.count;
  });
  return { created, skipped: studentIds.length - created, requested: studentIds.length, type: dto.type, serviceDate: dto.serviceDate };
 }
 list(actor: AuthUser, serviceDate?: string) {
  if (!actor.messId) throw new BadRequestException('Mess account is required');
  const where: Prisma.MealEntryWhereInput = { messId: actor.messId, ...(actor.role === UserRole.STUDENT ? { studentId: actor.userId } : {}), ...(serviceDate ? { serviceDate: new Date(`${serviceDate.slice(0,10)}T00:00:00.000Z`) } : {}) };
  return this.prisma.mealEntry.findMany({ where, include: { student: { select: { id: true, name: true, rollNumber: true } }, addOns: true }, orderBy: [{ serviceDate: 'desc' }, { servedAt: 'desc' }], take: 200 });
 }
}
