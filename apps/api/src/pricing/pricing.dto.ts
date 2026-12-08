import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { MealType } from '@prisma/client';

export class MealRateItemDto {
  @IsEnum(MealType) type!: MealType;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000) unitPrice!: number;
}

export class UpdateMealRatesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(3) @ValidateNested({ each: true }) @Type(() => MealRateItemDto)
  rates!: MealRateItemDto[];
}

export class CreateAddOnDto {
  @IsString() @MinLength(2) @MaxLength(80) name!: string;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000) price!: number;
}

export class UpdateAddOnDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) name?: string;
  @IsOptional() @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(100000) price?: number;
  @IsOptional() @IsBoolean() isActive?: boolean;
}
