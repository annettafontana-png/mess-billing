import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';

export class CreateMealDisputeDto {
  @IsString()
  @MinLength(5)
  @MaxLength(500)
  reason!: string;
}

export class DecideMealDisputeDto {
  @IsIn(['ACCEPTED', 'REJECTED'])
  decision!: 'ACCEPTED' | 'REJECTED';

  @IsString()
  @MinLength(3)
  @MaxLength(500)
  response!: string;
}
