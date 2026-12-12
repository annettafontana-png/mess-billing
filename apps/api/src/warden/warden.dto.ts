import { Transform, Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsNumber, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

export class WardenLoginDto {
  @IsString() @MaxLength(80) hostelSlug!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}

export class WardenBillsQueryDto {
  @IsOptional() @Type(() => Number) @IsInt() @Min(2000) @Max(2100) year?: number;
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(12) month?: number;
  @IsOptional() @IsIn(['ISSUED', 'PARTIALLY_PAID', 'PAID', 'VOID', 'OVERDUE']) status?: string;
  @IsOptional() @IsString() @MaxLength(60) messId?: string;
  @IsOptional() @IsString() @MaxLength(80) q?: string;
}

export class FinePolicyDto {
  @Type(() => Number) @IsInt() @Min(1) @Max(28) graceDay!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) initialAmount!: number;
  @Type(() => Number) @IsInt() @Min(1) @Max(365) escalationAfterDays!: number;
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(100000) escalationAmount!: number;
  @IsOptional() @Transform(({ value }) => (value === null || value === '' ? null : Number(value))) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0) @Max(1000000) maxAmount?: number | null;
}

export class FineAdjustmentDto {
  /** Positive increases the fine, negative decreases it (the total fine never goes below 0). */
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(-100000) @Max(100000) adjustment!: number;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
