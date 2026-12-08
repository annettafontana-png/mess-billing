import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEmail, IsOptional, IsString, Length, Matches, ValidateNested } from 'class-validator';

export class StudentRowDto {
  @IsString() @Length(1, 120) name!: string;
  @IsOptional() @IsString() @Length(1, 80) rollNumber?: string;
  @IsOptional() @IsString() @Length(1, 40) roomNumber?: string;
  @IsOptional() @IsString() @Matches(/^[+0-9() .-]{7,20}$/) phone?: string;
  @IsOptional() @IsEmail() email?: string;
}

export class ImportStudentsDto {
  @IsString() @Length(1, 180) fileName!: string;
  @IsArray() @ArrayMaxSize(1000) @ValidateNested({ each: true }) @Type(() => StudentRowDto)
  students!: StudentRowDto[];
}

export class CreateStudentDto extends StudentRowDto {}

export class StudentCredentialDto { @IsString() @Length(8,128) temporaryPassword!: string; }
