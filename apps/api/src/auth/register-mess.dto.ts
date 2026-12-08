import { CollectionMethod } from '@prisma/client';
import { IsEmail, IsEnum, IsOptional, IsString, IsUrl, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterMessDto {
  @IsString() @MinLength(2) @MaxLength(100) messName!: string;
  @IsString() @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) @MaxLength(60) messSlug!: string;
  @IsString() @MinLength(2) @MaxLength(100) ownerName!: string;
  @IsEmail() email!: string;
  @IsOptional() @IsString() @MaxLength(20) phone?: string;
  @IsString() @MinLength(10) @MaxLength(100) password!: string;
  @IsEnum(CollectionMethod) collectionMethod!: CollectionMethod;
  @IsOptional() @IsString() @MaxLength(120) upiId?: string;
  @IsOptional() @IsUrl({ require_protocol: true }) @MaxLength(1000) qrImageUrl?: string;
  @IsOptional() @IsString() @MaxLength(150) institutionName?: string;
  @IsOptional() @IsString() @MaxLength(2000) paymentInstructions?: string;
}
