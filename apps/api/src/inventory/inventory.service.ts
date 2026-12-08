import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma, StockMovementType } from '@prisma/client';
import { AuthUser } from '../auth/auth.types';
import { PrismaService } from '../prisma.service';
import { CreateStockItemDto, CreateStockMovementDto, UpdateStockItemDto } from './inventory.dto';

@Injectable()
export class InventoryService {
  constructor(private readonly prisma: PrismaService) {}

  private mess(actor: AuthUser) {
    if (!actor.messId || !['MESS_MANAGER', 'STAFF'].includes(actor.role)) {
      throw new ForbiddenException('Only mess managers and staff can access inventory');
    }
    return actor.messId;
  }

  private manager(actor: AuthUser) {
    const messId = this.mess(actor);
    if (actor.role !== 'MESS_MANAGER') throw new ForbiddenException('Only the mess manager can create or edit stock items');
    return messId;
  }

  async list(actor: AuthUser) {
    const messId = this.mess(actor);
    const items = await this.prisma.stockItem.findMany({
      where: { messId },
      orderBy: { name: 'asc' },
      include: { movements: { orderBy: { createdAt: 'desc' }, take: 5 } },
    });
    return items.map(item => ({
      ...item,
      isLowStock: item.quantity.lessThanOrEqualTo(item.minimumQuantity),
    }));
  }

  async create(actor: AuthUser, dto: CreateStockItemDto) {
    const messId = this.manager(actor);
    if (dto.quantity < 0 || dto.minimumQuantity < 0) throw new BadRequestException('Stock and minimum quantity cannot be negative');
    try {
      if (!dto.name.trim() || !dto.unit.trim()) throw new BadRequestException('Item name and unit are required');
      return await this.prisma.$transaction(async tx => {
        const item = await tx.stockItem.create({
          data: {
            messId, name: dto.name.trim(), unit: dto.unit.trim(),
            quantity: new Prisma.Decimal(dto.quantity),
            minimumQuantity: new Prisma.Decimal(dto.minimumQuantity),
          },
        });
        if (dto.quantity > 0) {
          await tx.stockMovement.create({
            data: { stockItemId: item.id, type: StockMovementType.PURCHASE, quantity: new Prisma.Decimal(dto.quantity), note: 'Opening stock' },
          });
        }
        await tx.auditLog.create({
          data: { messId, actorId: actor.userId, action: 'STOCK_ITEM_CREATED', entityType: 'StockItem', entityId: item.id },
        });
        return item;
      });
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('A stock item with this name already exists in this mess');
      throw error;
    }
  }

  async update(actor: AuthUser, id: string, dto: UpdateStockItemDto) {
    const messId = this.manager(actor);
    if (dto.minimumQuantity !== undefined && dto.minimumQuantity < 0) throw new BadRequestException('Minimum quantity cannot be negative');
    if (dto.name !== undefined && !dto.name.trim()) throw new BadRequestException('Item name cannot be empty');
    if (dto.unit !== undefined && !dto.unit.trim()) throw new BadRequestException('Unit cannot be empty');
    const existing = await this.prisma.stockItem.findFirst({ where: { id, messId } });
    if (!existing) throw new NotFoundException('Stock item not found');
    try {
      const item = await this.prisma.stockItem.update({
        where: { id },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.unit !== undefined ? { unit: dto.unit.trim() } : {}),
          ...(dto.minimumQuantity !== undefined ? { minimumQuantity: new Prisma.Decimal(dto.minimumQuantity) } : {}),
        },
      });
      await this.prisma.auditLog.create({
        data: { messId, actorId: actor.userId, action: 'STOCK_ITEM_UPDATED', entityType: 'StockItem', entityId: id },
      });
      return item;
    } catch (error: any) {
      if (error?.code === 'P2002') throw new ConflictException('A stock item with this name already exists in this mess');
      throw error;
    }
  }

  async movements(actor: AuthUser) {
    const messId = this.mess(actor);
    return this.prisma.stockMovement.findMany({
      where: { stockItem: { messId } },
      include: { stockItem: { select: { id: true, name: true, unit: true } } },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
  }

  async addMovement(actor: AuthUser, id: string, dto: CreateStockMovementDto) {
    const messId = this.mess(actor);
    const quantity = new Prisma.Decimal(dto.quantity);
    if (quantity.isZero()) throw new BadRequestException('Movement quantity cannot be zero');
    if (dto.type !== StockMovementType.ADJUSTMENT && quantity.isNegative()) {
      throw new BadRequestException('Purchase and consumption quantities must be positive');
    }
    const item = await this.prisma.stockItem.findFirst({ where: { id, messId } });
    if (!item) throw new NotFoundException('Stock item not found');

    return this.prisma.$transaction(async tx => {
      const delta = dto.type === StockMovementType.CONSUMPTION ? quantity.negated() : quantity;
      const nextQuantity = item.quantity.plus(delta);
      if (nextQuantity.isNegative()) throw new BadRequestException('This movement would make stock negative');
      const changed = await tx.stockItem.updateMany({
        where: { id, messId, quantity: item.quantity },
        data: { quantity: nextQuantity },
      });
      if (changed.count !== 1) throw new ConflictException('Stock changed while this movement was being saved. Refresh and try again.');
      const movement = await tx.stockMovement.create({
        data: { stockItemId: id, type: dto.type, quantity, note: dto.note?.trim() || null },
        include: { stockItem: { select: { id: true, name: true, unit: true } } },
      });
      await tx.auditLog.create({
        data: {
          messId, actorId: actor.userId, action: 'STOCK_MOVEMENT_RECORDED',
          entityType: 'StockMovement', entityId: movement.id,
          metadata: { stockItemId: id, type: dto.type, quantity: dto.quantity, resultingQuantity: nextQuantity.toString() },
        },
      });
      return { ...movement, resultingQuantity: nextQuantity };
    });
  }
}
