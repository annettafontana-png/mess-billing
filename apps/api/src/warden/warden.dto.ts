import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class WardenLoginDto {
  @IsString() @MaxLength(80) hostelSlug!: string;
  @IsEmail() email!: string;
  @IsString() @MinLength(8) @MaxLength(128) password!: string;
}
