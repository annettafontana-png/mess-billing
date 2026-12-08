import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
export class BillingPeriodDto {
 @IsOptional() @Type(() => Number) @IsInt() @Min(2020) @Max(2100) year?: number;
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
}