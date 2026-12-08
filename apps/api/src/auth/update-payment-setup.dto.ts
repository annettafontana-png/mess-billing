import { CollectionMethod } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, IsUrl, MaxLength } from 'class-validator';

export class UpdatePaymentSetupDto {
  @IsEnum(CollectionMethod) collectionMethod!: CollectionMethod;
  @IsOptional() @IsString() @MaxLength(120) upiId?: string;
  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(1000) qrImageUrl?: string;
  @IsOptional() @IsString() @MaxLength(150) institutionName?: string;
  @IsOptional() @IsString() @MaxLength(2000) paymentInstructions?: string;
}
