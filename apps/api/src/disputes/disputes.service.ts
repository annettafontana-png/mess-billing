import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { DisputeStatus, MealStatus, UserRole } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';

@Injectable()
export class DisputesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(mealEntryId: string, reason: string, actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.STUDENT) throw new ForbiddenException('Student account required');
    const meal = await this.prisma.mealEntry.findFirst({
      where: { id: mealEntryId, messId: actor.messId, studentId: actor.userId },
      include: { student: { select: { name: true } } },
    });
    if (!meal) throw new NotFoundException('Meal entry not found');
    if (meal.status !== MealStatus.CONFIRMED) throw new BadRequestException('Only confirmed meal entries can be disputed');
    const expiresAt = new Date(meal.serviceDate);
    expiresAt.setUTCDate(expiresAt.getUTCDate() + 8);
    if (Date.now() >= expiresAt.getTime()) throw new BadRequestException('The 7-day dispute window for this meal has closed');

    return this.prisma.$transaction(async tx => {
      const dispute = await tx.mealDispute.create({
        data: { mealEntryId: meal.id, studentId: actor.userId, reason: reason.trim(), expiresAt },
        include: { mealEntry: { select: { id: true, type: true, serviceDate: true, basePrice: true, mealTaken: true } } },
      });
      await tx.mealEntry.update({ where: { id: meal.id }, data: { status: MealStatus.DISPUTED } });
      const managers = await tx.user.findMany({ where: { messId: actor.messId!, role: UserRole.MESS_MANAGER, isActive: true }, select: { id: true } });
      if (managers.length) await tx.notification.createMany({ data: managers.map(manager => ({
        messId: actor.messId!, userId: manager.id, title: 'New meal dispute',
        body: `${meal.student.name} disputed a ${meal.type.toLowerCase()} entry. Review it in MessFlow.`,
        data: { disputeId: dispute.id, mealEntryId: meal.id },
      })) });
      await tx.auditLog.create({ data: { messId: actor.messId!, actorId: actor.userId, action: 'MEAL_DISPUTE_CREATED', entityType: 'MealDispute', entityId: dispute.id, metadata: { mealEntryId: meal.id } } });
      return dispute;
    });
  }

  async list(actor: AuthUser) {
    if (!actor.messId) throw new ForbiddenException('Mess account required');
    if (actor.role === UserRole.STUDENT) {
      return this.prisma.mealDispute.findMany({
        where: { studentId: actor.userId, mealEntry: { messId: actor.messId } },
        include: { mealEntry: { select: { id: true, type: true, serviceDate: true, basePrice: true, mealTaken: true, addOns: true } } },
        orderBy: { createdAt: 'desc' },
      });
    }
    if (![UserRole.MESS_MANAGER, UserRole.STAFF].includes(actor.role as UserRole)) throw new ForbiddenException('Mess staff account required');
    return this.prisma.mealDispute.findMany({
      where: { mealEntry: { messId: actor.messId } },
      include: {
        student: { select: { id: true, name: true, rollNumber: true, roomNumber: true } },
        mealEntry: { select: { id: true, type: true, serviceDate: true, basePrice: true, mealTaken: true, addOns: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
    });
  }

  async decide(id: string, decision: 'ACCEPTED' | 'REJECTED', response: string, actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.MESS_MANAGER) {
      throw new ForbiddenException('Only the mess manager can resolve disputes');
    }
    const dispute = await this.prisma.mealDispute.findFirst({
      where: { id, mealEntry: { messId: actor.messId } },
      include: { mealEntry: true, student: { select: { id: true } } },
    });
    if (!dispute) throw new NotFoundException('Dispute not found');
    if (dispute.status !== DisputeStatus.OPEN) throw new BadRequestException('This dispute has already been reviewed');

    return this.prisma.$transaction(async tx => {
      const changed = await tx.mealDispute.updateMany({
        where: { id, status: DisputeStatus.OPEN },
        data: { status: decision, response: response.trim(), resolvedAt: new Date() },
      });
      if (changed.count !== 1) throw new BadRequestException('This dispute has already been reviewed');
      const updated = await tx.mealDispute.findUniqueOrThrow({
        where: { id },
        include: { mealEntry: true, student: { select: { id: true, name: true } } },
      });
      await tx.mealEntry.update({
        where: { id: dispute.mealEntryId },
        data: { status: decision === 'ACCEPTED' ? MealStatus.VOIDED : MealStatus.CONFIRMED },
      });
      await tx.notification.create({ data: {
        messId: actor.messId!, userId: dispute.studentId,
        title: decision === 'ACCEPTED' ? 'Meal dispute accepted' : 'Meal dispute rejected',
        body: response.trim(),
        data: { disputeId: id, mealEntryId: dispute.mealEntryId, decision },
      } });
      await tx.auditLog.create({ data: { messId: actor.messId!, actorId: actor.userId, action: `MEAL_DISPUTE_${decision}`, entityType: 'MealDispute', entityId: id, metadata: { mealEntryId: dispute.mealEntryId } } });
      return updated;
    });
  }
}
