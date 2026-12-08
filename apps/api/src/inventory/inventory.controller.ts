import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { Request } from 'express';
import { AuthUser } from '../auth/auth.types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CreateStockItemDto, CreateStockMovementDto, UpdateStockItemDto } from './inventory.dto';
import { InventoryService } from './inventory.service';

type AuthenticatedRequest = Request & { user: AuthUser };

@Controller('inventory')
@UseGuards(JwtAuthGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}
  @Get() list(@Req() req: AuthenticatedRequest) { return this.inventory.list(req.user); }
  @Get('movements') movements(@Req() req: AuthenticatedRequest) { return this.inventory.movements(req.user); }
  @Post() create(@Body() dto: CreateStockItemDto, @Req() req: AuthenticatedRequest) { return this.inventory.create(req.user, dto); }
  @Patch(':id') update(@Param('id') id: string, @Body() dto: UpdateStockItemDto, @Req() req: AuthenticatedRequest) { return this.inventory.update(req.user, id, dto); }
  @Post(':id/movements') addMovement(@Param('id') id: string, @Body() dto: CreateStockMovementDto, @Req() req: AuthenticatedRequest) { return this.inventory.addMovement(req.user, id, dto); }
}
