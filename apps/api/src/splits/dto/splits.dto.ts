import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMinSize,
  IsArray,
  IsDateString,
  IsEnum,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { SplitExpenseCategory, SplitType } from '@ridersclub/types';

export class CreateSplitGroupDto {
  @ApiProperty({ example: 'Ladakh 2026 Ride' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  name!: string;

  @ApiPropertyOptional({ example: 'Shared fuel, stays, and meals for the Ladakh tour' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  description?: string;

  @ApiPropertyOptional({ example: 'INR', default: 'INR' })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(3)
  currency?: string;
}

export class CreateSplitExpenseShareDto {
  @ApiProperty()
  @IsUUID()
  userId!: string;

  @ApiPropertyOptional({ example: 150000 })
  @IsOptional()
  @IsInt()
  @Min(0)
  amountCents?: number;

  @ApiPropertyOptional({ example: 50 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  percentage?: number;
}

export class CreateSplitExpenseDto {
  @ApiProperty({ example: 'Highway Fuel Refill' })
  @IsString()
  @MinLength(2)
  @MaxLength(140)
  description!: string;

  @ApiProperty({ example: 240000, description: 'Amount in minor currency units (paise/cents)' })
  @IsInt()
  @Min(1)
  @Max(1000000000)
  amountCents!: number;

  @ApiPropertyOptional({ description: 'Defaults to the authenticated user if omitted' })
  @IsOptional()
  @IsUUID()
  paidByUserId?: string;

  @ApiPropertyOptional({ enum: SplitExpenseCategory, default: SplitExpenseCategory.OTHER })
  @IsOptional()
  @IsEnum(SplitExpenseCategory)
  category?: SplitExpenseCategory;

  @ApiProperty({ enum: SplitType, default: SplitType.EQUAL })
  @IsEnum(SplitType)
  splitType!: SplitType;

  @ApiPropertyOptional({ example: '2026-12-02T10:00:00.000Z' })
  @IsOptional()
  @IsDateString()
  expenseDate?: string;

  @ApiPropertyOptional({ example: '4 bikes topped up at HPCL Manali' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  notes?: string;

  @ApiPropertyOptional({ type: [String], description: 'Participant user IDs for EQUAL split' })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @IsUUID('4', { each: true })
  participantUserIds?: string[];

  @ApiPropertyOptional({
    type: [CreateSplitExpenseShareDto],
    description: 'Explicit shares for EXACT or PERCENTAGE splits',
  })
  @IsOptional()
  @IsArray()
  @ArrayMinSize(1)
  @ValidateNested({ each: true })
  @Type(() => CreateSplitExpenseShareDto)
  shares?: CreateSplitExpenseShareDto[];
}

export class CreateSplitSettlementDto {
  @ApiProperty()
  @IsUUID()
  fromUserId!: string;

  @ApiProperty()
  @IsUUID()
  toUserId!: string;

  @ApiProperty({ example: 80000, description: 'Settlement amount in minor currency units' })
  @IsInt()
  @Min(1)
  @Max(1000000000)
  amountCents!: number;

  @ApiPropertyOptional({ example: 'Settled via UPI' })
  @IsOptional()
  @IsString()
  @MaxLength(240)
  note?: string;
}
