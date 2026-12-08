import { IsEnum, IsNumber, IsOptional, IsString, IsUrl, Max, MaxLength, Min, MinLength } from 'class-validator';
import { Transform, Type } from 'class-transformer';
import { CollectionMethod } from '@prisma/client';

export class PaymentSetupDto {
  @IsEnum(CollectionMethod)
  method!: CollectionMethod;
  @IsOptional() @IsString() @MaxLength(120)
  upiId?: string;
  @Transform(({ value }) => value === '' ? undefined : value)\n  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(1000)
  qrImageUrl?: string;
  @IsOptional() @IsString() @MaxLength(200)
  institutionName?: string;
  @IsOptional() @IsString() @MaxLength(2000)
  instructions?: string;
}

export class SubmitStudentPaymentDto {
  @Type(() => Number) @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) @Max(10000000)
  amount!: number;
  @IsString() @MinLength(4) @MaxLength(120)
  reference!: string;
  @IsOptional() @IsString() @MaxLength(500)
  note?: string;
}

export class ReviewStudentPaymentDto {
  @IsEnum({ APPROVED: 'APPROVED', REJECTED: 'REJECTED' })
  decision!: 'APPROVED' | 'REJECTED';
  @IsOptional() @IsString() @MaxLength(500)
  reviewNote?: string;
}
