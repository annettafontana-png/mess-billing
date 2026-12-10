import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MealType, UserRole, Prisma } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateAddOnDto, UpdateAddOnDto, UpdateMealRatesDto } from './pricing.dto';

@Injectable()
export class PricingService {
  constructor(private readonly prisma: PrismaService) {}

  private messId(actor: AuthUser) {
    if (!actor.messId || actor.role !== UserRole.MESS_MANAGER && actor.role !== UserRole.STAFF) {
      throw new ForbiddenException('A mess manager or staff account is required');
    }
    return actor.messId;
  }

  private assertManager(actor: AuthUser) {
    const messId = this.messId(actor);
    if (actor.role !== UserRole.MESS_MANAGER) throw new ForbiddenException('Only the mess contractor/manager can change prices');
    return messId;
  }

  async getConfiguration(actor: AuthUser) {
    const messId = this.messId(actor);
    const [rates, addOns] = await Promise.all([
      this.prisma.mealRate.findMany({ where: { messId }, orderBy: { type: 'asc' } }),
      this.prisma.addOnCatalogItem.findMany({ where: { messId }, orderBy: [{ isActive: 'desc' }, { name: 'asc' }] }),
    ]);
    return { rates, addOns };
  }

  async updateRates(actor: AuthUser, dto: UpdateMealRatesDto) {
    const messId = this.assertManager(actor);
    const types = dto.rates.map(x => x.type);
    if (new Set(types).size !== types.length) throw new BadRequestException('Each meal session can appear only once');
    const saved = await this.prisma.$transaction(dto.rates.map(rate =>
      this.prisma.mealRate.upsert({
        where: { messId_type: { messId, type: rate.type as MealType } },
        create: { messId, type: rate.type as MealType, unitPrice: rate.unitPrice },
        update: { unitPrice: rate.unitPrice, isActive: true },
      }),
    ));
    await this.prisma.auditLog.create({
      data: { messId, actorId: actor.userId, action: 'MEAL_RATES_UPDATED', entityType: 'MealRate', entityId: saved[0].id,
        metadata: { rates: saved.map(x => ({ type: x.type, unitPrice: x.unitPrice.toString() })) } },
    });
    return saved;
  }

  async createAddOn(actor: AuthUser, dto: CreateAddOnDto) {
    const messId = this.assertManager(actor);
    try {
      const item = await this.prisma.addOnCatalogItem.create({ data: { messId, name: dto.name.trim(), price: dto.price } });
      await this.prisma.auditLog.create({ data: { messId, actorId: actor.userId, action: 'ADDON_CREATED', entityType: 'AddOnCatalogItem', entityId: item.id } });
      return item;
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('An add-on with this name already exists in your mess');
      throw error;
    }
  }

  async updateAddOn(actor: AuthUser, id: string, dto: UpdateAddOnDto) {
    const messId = this.assertManager(actor);
    if (!Object.keys(dto).length) throw new BadRequestException('Provide at least one field to update');
    try {
      const item = await this.prisma.addOnCatalogItem.update({
        where: { id, messId },
        data: { ...dto, ...(dto.name ? { name: dto.name.trim() } : {}) },
      });
      await this.prisma.auditLog.create({ data: { messId, actorId: actor.userId, action: 'ADDON_UPDATED', entityType: 'AddOnCatalogItem', entityId: item.id, metadata: { ...dto } } });
      return item;
    } catch (error: any) {
      if (error?.code === 'P2025') throw new NotFoundException('Add-on not found in this mess');
      if (error?.code === 'P2002') throw new ConflictException('An add-on with this name already exists in your mess');
      throw error;
    }
  }
}
