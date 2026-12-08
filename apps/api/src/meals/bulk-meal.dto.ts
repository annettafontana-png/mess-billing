import { ArrayMaxSize, ArrayMinSize, IsArray, IsDateString, IsEnum, IsString } from 'class-validator';
import { MealType } from '@prisma/client';

export class BulkMealDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(1000) @IsString({ each: true })
  studentIds!: string[];

  @IsEnum(MealType)
  type!: MealType;

  @IsDateString()
  serviceDate!: string;
}
