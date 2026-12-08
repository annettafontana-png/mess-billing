import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsDateString, IsEnum, IsInt, IsOptional, IsString, MaxLength, Min, ValidateNested } from 'class-validator';
import { MealType } from '@prisma/client';
class MealAddOnDto { @IsString() catalogItemId!: string; @Type(() => Number) @IsInt() @Min(1) quantity!: number; }
export class CreateMealDto {
 @IsString() studentId!: string;
 @IsEnum(MealType) type!: MealType;
 @IsDateString() serviceDate!: string;
 @IsOptional() @IsString() @MaxLength(500) note?: string;
 @IsOptional() @IsBoolean() regularMeal?: boolean;
 @IsOptional() @IsArray() @ArrayMaxSize(10) @ValidateNested({ each: true }) @Type(() => MealAddOnDto) addOns?: MealAddOnDto[];
}
