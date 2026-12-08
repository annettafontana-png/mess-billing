import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
export class BillingPeriodDto {
 @IsOptional() @Type(() => Number) @IsInt() @Min(2020) @Max(2100) year?: number;
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
}
import { IsIn, IsNumber, IsString, Length } from 'class-validator';
export class BillingChargeDto { @IsString() @Length(2,80) name!:string; @IsIn(['PERCENTAGE','FIXED']) calculationType!: 'PERCENTAGE'|'FIXED'; @Type(()=>Number) @IsNumber({maxDecimalPlaces:2}) @Min(0.01) @Max(100000) value!:number; }
