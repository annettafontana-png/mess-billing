import { IsString, MinLength } from 'class-validator';
export class LoginDto {
 @IsString() messSlug!: string;
 @IsString() identifier!: string;
 @IsString() @MinLength(8) password!: string;
}
