import {
  IsArray,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

export class SaveWorkspaceDraftDto {
  @IsInt()
  @Min(1)
  @Max(3)
  roundNumber!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  caseNumber?: number;

  @IsString()
  @MaxLength(65536)
  sourceCode!: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['c', 'cpp', 'java', 'python', 'javascript', 'json'])
  language!: string;
}

export class SubmitWorkspaceDto {
  @IsInt()
  @Min(1)
  @Max(3)
  roundNumber!: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(3)
  caseNumber?: number;

  @IsString()
  @IsNotEmpty()
  @MaxLength(65536)
  sourceCode!: string;

  @IsString()
  @IsNotEmpty()
  @IsIn(['c', 'cpp', 'java', 'python', 'javascript', 'json'])
  language!: string;
}

export class TestRunAnalyticsDto {
  @IsString()
  @IsNotEmpty()
  questionId!: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(65536)
  sourceCode!: string;
}

export class CaseAnswerItemDto {
  @IsString()
  @IsNotEmpty()
  questionId!: string;

  @IsString()
  @IsIn(['A', 'B', 'C', 'D'])
  selectedOption!: 'A' | 'B' | 'C' | 'D';
}

export class SubmitAnalyticsCaseDto {
  @IsInt()
  @IsIn([1, 2, 3])
  caseNumber!: 1 | 2 | 3;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CaseAnswerItemDto)
  answers!: CaseAnswerItemDto[];
}

export class FocusEventDto {
  @IsInt()
  @Min(1)
  @Max(3)
  roundNumber!: number;

  @IsString()
  @IsIn(['FOCUS_LOST', 'TAB_SWITCH', 'WINDOW_BLUR'])
  eventType!: 'FOCUS_LOST' | 'TAB_SWITCH' | 'WINDOW_BLUR';

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  details?: string;
}
