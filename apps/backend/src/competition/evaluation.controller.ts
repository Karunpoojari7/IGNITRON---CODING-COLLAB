import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Query,
  Res,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { Response } from 'express';
import { IsNumber, Min, Max, IsOptional, IsString, IsBoolean } from 'class-validator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { AuthUser, SubmissionStatus, GradeSubmissionDto } from '@ignitron/shared';
import { EvaluationService } from './evaluation.service';
import { SubmissionPdfService } from './submission-pdf.service';

export class GradeRound3TeamInputDto {
  @IsNumber()
  @Min(0)
  @Max(30)
  case1Score!: number;

  @IsNumber()
  @Min(0)
  @Max(30)
  case2Score!: number;

  @IsNumber()
  @Min(0)
  @Max(40)
  case3Score!: number;

  @IsOptional()
  @IsString()
  feedback?: string;

  @IsOptional()
  @IsBoolean()
  finalize?: boolean;
}

@Controller('competition/evaluation')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('ADMIN')
export class EvaluationController {
  constructor(
    private readonly evaluationService: EvaluationService,
    private readonly submissionPdfService: SubmissionPdfService,
  ) {}

  /**
   * Admin: List submissions with filters
   */
  @Get('submissions')
  async listSubmissions(
    @Query('roundNumber') roundNumber?: string,
    @Query('teamId') teamId?: string,
    @Query('status') status?: string,
    @Query('historyMode') historyMode?: string,
  ) {
    const rNum = roundNumber ? parseInt(roundNumber, 10) : undefined;
    const subStatus = status ? status.toUpperCase() : undefined;
    const normalizedHistoryMode =
      historyMode === 'HISTORY' || historyMode === 'AUDIT' ? historyMode : 'ACTIVE';
    const data = await this.evaluationService.listSubmissions({
      roundNumber: rNum,
      teamId,
      status: subStatus,
      historyMode: normalizedHistoryMode,
    });
    return { success: true, data };
  }

  /**
   * Admin: Get single submission details for inspection / grading
   */
  @Get('submissions/:id')
  async getSubmissionDetail(@Param('id') id: string) {
    const data = await this.evaluationService.getSubmissionDetail(id);
    return { success: true, data };
  }

  /**
   * Admin: Grade submission with score breakdown & feedback
   */
  @Post('submissions/:id/grade')
  @HttpCode(HttpStatus.OK)
  async gradeSubmission(
    @Param('id') id: string,
    @CurrentUser() adminUser: AuthUser,
    @Body() dto: GradeSubmissionDto,
  ) {
    const data = await this.evaluationService.gradeSubmission(id, adminUser.id, dto);
    return { success: true, data };
  }

  /**
   * Admin: Review team's Round 1 MCQ answer sheet
   */
  @Get('teams/:teamId/mcq')
  async getTeamMcqReview(@Param('teamId') teamId: string) {
    const data = await this.evaluationService.getTeamMcqReview(teamId);
    return { success: true, data };
  }

  /**
   * Admin: Export official participant submission PDF report for a single team
   */
  @Get('teams/:teamId/export-pdf')
  async exportTeamPdf(
    @Param('teamId') teamId: string,
    @Res() res: Response,
  ) {
    const { buffer, filename } = await this.submissionPdfService.generateTeamSubmissionReport(teamId);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    res.setHeader('Content-Length', String(buffer.length));
    res.send(buffer);
  }

  /**
   * Admin: List Round 3 teams (1 row per team with Case 1/30, Case 2/30, Case 3/40, Total/100)
   */
  @Get('round3/teams')
  async listRound3Teams(
    @Query('search') search?: string,
    @Query('status') status?: string,
  ) {
    const data = await this.evaluationService.listRound3Teams({ search, status });
    return { success: true, data };
  }

  /**
   * Admin: Get team-level Round 3 evaluation detail (Cases 1-3 + Q1-Q6 evidence + archived attempts)
   */
  @Get('round3/teams/:teamId')
  async getRound3TeamDetail(@Param('teamId') teamId: string) {
    const data = await this.evaluationService.getRound3TeamDetail(teamId);
    return { success: true, data };
  }

  /**
   * Admin: Grade or save draft evaluation for a team's Round 3 (30 + 30 + 40 = 100)
   */
  @Post('round3/teams/:teamId/grade')
  @HttpCode(HttpStatus.OK)
  async gradeRound3Team(
    @Param('teamId') teamId: string,
    @CurrentUser() adminUser: AuthUser,
    @Body() dto: GradeRound3TeamInputDto,
  ) {
    const data = await this.evaluationService.gradeRound3Team(teamId, adminUser.id, dto);
    return { success: true, data };
  }
}
