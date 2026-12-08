import { IsEmail, IsString, MinLength } from 'class-validator';
export class LoginDto {
 @IsString() messSlug!: string;
 @IsEmail() email!: string;
 @IsString() @MinLength(8) password!: string;
}
