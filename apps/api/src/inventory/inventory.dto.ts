import { IsEnum, IsNumber, IsOptional, IsString, Length } from 'class-validator';

export enum InventoryMovementInput {
  PURCHASE = 'PURCHASE',
  CONSUMPTION = 'CONSUMPTION',
  ADJUSTMENT = 'ADJUSTMENT',
}

export class CreateStockItemDto {
  @IsString() @Length(1, 100) name!: string;
  @IsString() @Length(1, 24) unit!: string;
  @IsNumber({ maxDecimalPlaces: 3 }) quantity!: number;
  @IsNumber({ maxDecimalPlaces: 3 }) minimumQuantity!: number;
}

export class UpdateStockItemDto {
  @IsOptional() @IsString() @Length(1, 100) name?: string;
  @IsOptional() @IsString() @Length(1, 24) unit?: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 3 }) minimumQuantity?: number;
}

export class CreateStockMovementDto {
  @IsEnum(InventoryMovementInput) type!: InventoryMovementInput;
  @IsNumber({ maxDecimalPlaces: 3 }) quantity!: number;
  @IsOptional() @IsString() @Length(0, 300) note?: string;
}
