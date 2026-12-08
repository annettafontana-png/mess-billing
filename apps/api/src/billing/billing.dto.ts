import { Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsNumber, IsOptional, IsString, Length, Max, Min } from 'class-validator';
export class BillingPeriodDto {
 @IsOptional() @Type(() => Number) @IsInt() @Min(2020) @Max(2100) year?: number;
 @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
}
export class BillingGenerateDto extends BillingPeriodDto {
 @IsOptional() @IsBoolean() includeAdditionalCharges?: boolean;
}
export class BillingChargeDto {
 @IsString() @Length(2,80) name!:string;
 @IsIn(['PERCENTAGE','FIXED']) calculationType!: 'PERCENTAGE'|'FIXED';
 @Type(()=>Number) @IsNumber({maxDecimalPlaces:2}) @Min(0.01) @Max(100000) value!:number;
}
