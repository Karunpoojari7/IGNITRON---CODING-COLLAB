import {
  Injectable,
  NotFoundException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import {
  AdminSubmissionListItem,
  AdminSubmissionDetailDto,
  GradeSubmissionDto,
  SubmissionStatus,
  Round3TeamSummaryDto,
  Round3TeamDetailDto,
  GradeRound3TeamDto,
} from '@ignitron/shared';
import {
  ROUND3_RUBRIC_VERSION,
  ROUND3_CASE_MAX_MARKS,
  ROUND3_CASE_TITLES,
  ROUND3_QUESTION_MAX_MARKS,
  ROUND3_QUESTION_CASE_MAP,
  computeRound3Summary,
  clampScore,
} from './round3-scoring';

@Injectable()
export class EvaluationService {
  private readonly logger = new Logger(EvaluationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * List submissions for admin inspection
   */
  async listSubmissions(filter: {
    roundNumber?: number;
    teamId?: string;
    status?: SubmissionStatus | string;
    historyMode?: 'ACTIVE' | 'HISTORY' | 'AUDIT';
  }): Promise<AdminSubmissionListItem[]> {
    const where: any = {
      isTestRun: false,
    };

    if (filter.historyMode === 'HISTORY') {
      where.isArchived = true;
      where.excludeFromHistory = false;
    } else if (filter.historyMode !== 'AUDIT') {
      where.isArchived = false;
    }

    if (filter.teamId) {
      where.teamId = filter.teamId;
    }

    let targetRound = null;
    if (filter.roundNumber) {
      targetRound = await this.prisma.competitionRound.findFirst({
        where: { roundNumber: filter.roundNumber },
      });
      if (targetRound) {
        where.roundId = targetRound.id;
      }
    }

    const submissions = await this.prisma.submission.findMany({
      where,
      include: {
        team: {
          select: {
            id: true,
            teamName: true,
            teamCode: true,
            institution: true,
          },
        },
        round: {
          select: {
            roundNumber: true,
          },
        },
        question: {
          select: {
            id: true,
            title: true,
            caseNumber: true,
          },
        },
        evaluations: {
          include: {
            evaluator: {
              select: { fullName: true },
            },
          },
          orderBy: { evaluatedAt: 'desc' },
          take: 1,
        },
      },
      orderBy: { submittedAt: 'desc' },
    });

    const items: AdminSubmissionListItem[] = submissions.map((s) => {
      const latestEval = s.evaluations[0];
      const isAutoSubmit = Boolean(
        s.testCaseResults && (s.testCaseResults as any).autoSubmit,
      );

      let calculatedStatus: string;
      if (isAutoSubmit) {
        calculatedStatus = 'TIMEOUT_FINALIZED';
      } else if (
        s.submissionStatus === 'PENDING' ||
        s.submissionStatus === 'EVALUATING'
      ) {
        calculatedStatus = 'PENDING';
      } else {
        calculatedStatus = 'EVALUATED';
      }

      const roundNum = s.round?.roundNumber || 0;
      const questionTitle =
        s.question?.title ||
        (roundNum === 1
          ? 'MCQ Arena (15 Questions)'
          : roundNum === 2
          ? 'Bug Hunt: Distributed Token Bucket Rate Limiter'
          : s.question?.caseNumber
          ? `Event Analytics (Case ${s.question.caseNumber})`
          : 'Final Coding');

      return {
        id: s.id,
        teamId: s.teamId,
        teamName: s.team.teamName,
        teamCode: s.team.teamCode,
        institution: s.team.institution,
        roundNumber: roundNum,
        questionId: s.questionId,
        questionTitle,
        caseNumber: s.question?.caseNumber || null,
        language: s.language || '—',
        submissionStatus: calculatedStatus as any,
        score: s.score !== null ? Number(s.score) : null,
        submittedAt: s.submittedAt ? s.submittedAt.toISOString() : null,
        evaluatedAt: s.evaluatedAt ? s.evaluatedAt.toISOString() : null,
        evaluatorName: latestEval?.evaluator?.fullName || null,
        isAutoSubmit,
        verdict: s.submissionStatus,
      };
    });

    // If viewing a specific round, also include eligible teams that have NO SUBMISSION
    if (targetRound) {
      const roundProgresses = await this.prisma.teamRoundProgress.findMany({
        where: {
          roundId: targetRound.id,
          ...(filter.teamId ? { teamId: filter.teamId } : {}),
        },
        include: {
          team: {
            select: {
              id: true,
              teamName: true,
              teamCode: true,
              institution: true,
            },
          },
        },
        orderBy: { createdAt: 'asc' },
      });

      const submittedTeamIds = new Set(submissions.map((s) => s.teamId));

      for (const prog of roundProgresses) {
        if (!submittedTeamIds.has(prog.teamId)) {
          const roundNum = targetRound.roundNumber;
          const questionTitle =
            roundNum === 1
              ? 'MCQ Arena (15 Questions)'
              : roundNum === 2
              ? 'Bug Hunt: Distributed Token Bucket Rate Limiter'
              : 'Final Coding';

          items.push({
            id: `unsubmitted-${targetRound.id}-${prog.teamId}`,
            teamId: prog.teamId,
            teamName: prog.team.teamName,
            teamCode: prog.team.teamCode,
            institution: prog.team.institution,
            roundNumber: roundNum,
            questionId: null,
            questionTitle,
            caseNumber: null,
            language: '—',
            submissionStatus: 'NO_SUBMISSION',
            score: null,
            submittedAt: null,
            evaluatedAt: null,
            evaluatorName: null,
            isAutoSubmit: false,
            verdict: null,
          });
        }
      }
    }

    // Apply status filter if provided
    if (filter.status && filter.status !== 'all' && filter.status !== 'ALL') {
      const sFilter = filter.status.toUpperCase();
      return items.filter((item) => {
        if (sFilter === 'EVALUATED') {
          return item.submissionStatus === 'EVALUATED';
        }
        if (sFilter === 'PENDING') {
          return item.submissionStatus === 'PENDING';
        }
        if (sFilter === 'TIMEOUT_FINALIZED') {
          return (
            item.submissionStatus === 'TIMEOUT_FINALIZED' ||
            Boolean(item.isAutoSubmit)
          );
        }
        if (sFilter === 'NO_SUBMISSION') {
          return item.submissionStatus === 'NO_SUBMISSION';
        }
        return (
          item.submissionStatus === sFilter ||
          (item.verdict && item.verdict.toUpperCase() === sFilter)
        );
      });
    }

    return items;
  }

  /**
   * Get submission detail for evaluation
   */
  async getSubmissionDetail(id: string): Promise<AdminSubmissionDetailDto> {
    const s = await this.prisma.submission.findUnique({
      where: { id },
      include: {
        team: {
          select: {
            id: true,
            teamName: true,
            teamCode: true,
            institution: true,
          },
        },
        round: {
          select: { roundNumber: true },
        },
        question: {
          select: {
            id: true,
            title: true,
            description: true,
            starterCode: true,
            caseNumber: true,
            rubric: true,
          },
        },
        evaluations: {
          include: {
            evaluator: { select: { fullName: true } },
          },
          orderBy: { evaluatedAt: 'desc' },
          take: 1,
        },
      },
    });

    if (!s) {
      throw new NotFoundException(`Submission with ID ${id} not found.`);
    }

    const latestEval = s.evaluations[0];

    let bugReports = null;
    if (s.round?.roundNumber === 2) {
      bugReports = await this.prisma.teamBugReport.findMany({
        where: {
          teamId: s.teamId,
          ...(s.questionId ? { questionId: s.questionId } : {}),
        },
        orderBy: { createdAt: 'asc' },
      });
    }

    const roundNum = s.round?.roundNumber || 0;

    let lockedLanguage: string | null = null;
    let languageDrafts: Record<string, string> | undefined = undefined;
    if (roundNum === 2 && s.roundId) {
      const [progress, draft] = await Promise.all([
        this.prisma.teamRoundProgress.findUnique({
          where: { teamId_roundId: { teamId: s.teamId, roundId: s.roundId } },
          select: { lockedLanguage: true },
        }),
        this.prisma.workspaceDraft.findUnique({
          where: { teamId_roundId_caseNumber: { teamId: s.teamId, roundId: s.roundId, caseNumber: 1 } },
          select: { languageDrafts: true },
        }),
      ]);
      lockedLanguage = progress?.lockedLanguage || s.language || null;
      const rawDrafts = (draft?.languageDrafts as Record<string, string>) || {};
      const cleanedDrafts: Record<string, string> = {};
      for (const [k, v] of Object.entries(rawDrafts)) {
        if (typeof v === 'string' && v.trim() !== '') {
          cleanedDrafts[k.toLowerCase()] = v;
        }
      }
      // Final submitted sourceCode always takes precedence for the submitted language
      if (s.language && typeof s.sourceCode === 'string' && s.sourceCode.trim() !== '') {
        cleanedDrafts[s.language.toLowerCase()] = s.sourceCode;
      }
      languageDrafts = cleanedDrafts;
    }

    const questionTitle =
      s.question?.title ||
      (roundNum === 1
        ? 'MCQ Arena (15 Questions)'
        : roundNum === 2
        ? 'Bug Hunt: Student Result Analyzer'
        : 'Final Coding');

    const questionDescription =
      s.question?.description ||
      (roundNum === 1
        ? 'Round 1 Multiple Choice Question Arena (15 questions assessing core computer science and programming fundamentals).'
        : roundNum === 2
        ? 'Student Result Analyzer Debugging & Code Repair challenge.'
        : null);

    return {
      id: s.id,
      teamId: s.teamId,
      teamName: s.team.teamName,
      teamCode: s.team.teamCode,
      institution: s.team.institution,
      roundNumber: roundNum,
      questionId: s.questionId,
      questionTitle,
      questionDescription,
      starterCode: s.question?.starterCode || null,
      caseNumber: s.question?.caseNumber || null,
      language: s.language,
      lockedLanguage,
      submittedLanguage: s.language,
      supportedLanguages: roundNum === 2 ? ['c', 'cpp', 'java', 'python'] : [s.language],
      languageDrafts,
      sourceCode: s.sourceCode,
      stdout: s.stdout,
      stderr: s.stderr,
      compileOutput: s.compileOutput,
      submissionStatus: s.submissionStatus as SubmissionStatus,
      score: s.score !== null ? Number(s.score) : null,
      testCaseResults: s.testCaseResults,
      bugReports,
      criteriaScores: (latestEval?.criteriaScores as Record<string, number>) || null,
      feedback: latestEval?.feedback || null,
      submittedAt: s.submittedAt.toISOString(),
      evaluatedAt: s.evaluatedAt ? s.evaluatedAt.toISOString() : null,
      evaluatorName: latestEval?.evaluator?.fullName || null,
    };
  }

  /**
   * Grade a submission with rubric scores and feedback
   */
  async gradeSubmission(submissionId: string, evaluatorId: string, dto: GradeSubmissionDto) {
    const submission = await this.prisma.submission.findUnique({
      where: { id: submissionId },
      include: {
        round: true,
        team: true,
        question: true,
      },
    });

    if (!submission) {
      throw new NotFoundException(`Submission with ID ${submissionId} not found.`);
    }
    if (submission.isArchived) {
      throw new BadRequestException(
        'Archived submissions from previous restarted attempts cannot be graded into the active round score.',
      );
    }

    const now = new Date();

    // 1. Update Submission record
    await this.prisma.submission.update({
      where: { id: submissionId },
      data: {
        score: dto.totalScore,
        submissionStatus: 'EVALUATED',
        evaluatedAt: now,
      },
    });

    // 2. Create Evaluation record
    await this.prisma.evaluation.create({
      data: {
        submissionId,
        evaluatorId,
        teamId: submission.teamId,
        roundNumber: submission.round?.roundNumber,
        totalScore: dto.totalScore,
        criteriaScores: dto.criteriaScores ? (dto.criteriaScores as any) : null,
        feedback: dto.feedback || null,
        evaluatedAt: now,
      },
    });

    // 3. Update TeamRoundProgress
    if (submission.roundId) {
      const progress = await this.prisma.teamRoundProgress.findUnique({
        where: {
          teamId_roundId: {
            teamId: submission.teamId,
            roundId: submission.roundId,
          },
        },
      });

      if (progress) {
        let finalRoundScore = dto.totalScore;
        let scoreBreakdownToSave = dto.criteriaScores ? (dto.criteriaScores as any) : undefined;

        // If Round 3, aggregate active question submissions into 30/30/40 cases cleanly
        if (submission.round?.roundNumber === 3) {
          const allR3Submissions = await this.prisma.submission.findMany({
            where: {
              teamId: submission.teamId,
              roundId: submission.roundId,
              isTestRun: false,
              isArchived: false,
            },
            include: { question: true },
          });

          const prevBreakdown = (progress.scoreBreakdown as Record<string, any>) || {};
          const summary = computeRound3Summary(allR3Submissions, {
            ...prevBreakdown,
            rubricVersion: ROUND3_RUBRIC_VERSION,
            // Individual question grade supersedes stale adminCaseScores for that case
            adminCaseScores: undefined,
            isDraft: false,
          });

          finalRoundScore = summary.totalScore;
          scoreBreakdownToSave = {
            ...prevBreakdown,
            rubricVersion: ROUND3_RUBRIC_VERSION,
            questionScores: summary.questionScores,
            case1Score: summary.case1Score ?? 0,
            case2Score: summary.case2Score ?? 0,
            case3Score: summary.case3Score ?? 0,
            totalScore: summary.totalScore,
            isDraft: false,
          };
        }

        await this.prisma.teamRoundProgress.update({
          where: { id: progress.id },
          data: {
            score: finalRoundScore,
            evaluatedAt: now,
            scoreBreakdown: scoreBreakdownToSave,
          },
        });
      }
    }

    // 4. Activity Log
    await this.prisma.activityLog.create({
      data: {
        actorType: 'ADMIN',
        actorId: evaluatorId,
        action: 'GRADE_SUBMISSION',
        description: `Graded submission for team "${submission.team.teamName}" in Round ${
          submission.round?.roundNumber
        }. Score: ${dto.totalScore}.`,
        metadata: {
          submissionId,
          teamId: submission.teamId,
          totalScore: dto.totalScore,
          criteriaScores: dto.criteriaScores,
        },
      },
    });

    return {
      success: true,
      message: `Submission graded successfully with score ${dto.totalScore}.`,
      submissionId,
      score: dto.totalScore,
    };
  }

  /**
   * Admin inspection of a team's Round 1 MCQ answers
   */
  async getTeamMcqReview(teamId: string) {
    const round = await this.prisma.competitionRound.findFirst({
      where: { roundNumber: 1 },
    });
    if (!round) {
      throw new NotFoundException('Round 1 not found.');
    }

    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      select: { id: true, teamName: true, teamCode: true, institution: true },
    });
    if (!team) {
      throw new NotFoundException(`Team ${teamId} not found.`);
    }

    const progress = await this.prisma.teamRoundProgress.findUnique({
      where: { teamId_roundId: { teamId, roundId: round.id } },
    });

    const questions = await this.prisma.question.findMany({
      where: { roundId: round.id, isActive: true },
      orderBy: { orderNumber: 'asc' },
    });

    const teamAnswers = await this.prisma.teamMcqAnswer.findMany({
      where: { teamId },
    });

    const answersMap = new Map<string, { selectedOption: number | null; isFlagged: boolean }>();
    for (const a of teamAnswers) {
      answersMap.set(a.questionId, { selectedOption: a.selectedOption, isFlagged: a.isFlagged });
    }

    const reviewQuestions = questions.map((q) => {
      const userAns = answersMap.get(q.id);
      const isCorrect =
        userAns?.selectedOption !== null &&
        userAns?.selectedOption !== undefined &&
        userAns.selectedOption === q.correctOption;

      return {
        questionId: q.id,
        orderNumber: q.orderNumber,
        title: q.title,
        description: q.description,
        options: q.options as string[],
        correctOption: q.correctOption,
        explanation: q.explanation,
        marks: Number(q.marks),
        selectedOption: userAns ? userAns.selectedOption : null,
        isFlagged: userAns ? userAns.isFlagged : false,
        isCorrect,
      };
    });

    return {
      team,
      roundNumber: 1,
      score: progress ? Number(progress.score) : 0,
      participationStatus: progress?.participationStatus || 'NOT_STARTED',
      submittedAt: progress?.submittedAt ? progress.submittedAt.toISOString() : null,
      totalQuestions: questions.length,
      correctCount: reviewQuestions.filter((q) => q.isCorrect).length,
      questions: reviewQuestions,
    };
  }

  // ============================================================================
  // ROUND 3 TEAM-LEVEL AGGREGATION & EVALUATION (30 + 30 + 40 = 100 MARKS)
  // ============================================================================

  async listRound3Teams(filter: {
    search?: string;
    status?: string;
  }): Promise<Round3TeamSummaryDto[]> {
    const round3 = await this.prisma.competitionRound.findFirst({
      where: { roundNumber: 3 },
    });
    if (!round3) return [];

    const [questions, progressList, allSubs, latestEvals] = await Promise.all([
      this.prisma.question.findMany({
        where: { roundId: round3.id, isActive: true },
        orderBy: { orderNumber: 'asc' },
      }),
      this.prisma.teamRoundProgress.findMany({
        where: { roundId: round3.id, eligibilityStatus: 'ELIGIBLE' },
        include: {
          team: { select: { id: true, teamName: true, teamCode: true, institution: true, isActive: true } },
        },
        orderBy: { team: { teamName: 'asc' } },
      }),
      this.prisma.submission.findMany({
        where: { roundId: round3.id, isTestRun: false },
        include: {
          question: { select: { id: true, orderNumber: true, caseNumber: true, marks: true } },
        },
        orderBy: { submittedAt: 'desc' },
      }),
      this.prisma.evaluation.findMany({
        where: { roundNumber: 3 },
        include: { evaluator: { select: { fullName: true } } },
        orderBy: { evaluatedAt: 'desc' },
      }),
    ]);

    const activeSubsByTeam = new Map<string, typeof allSubs>();
    const archivedCountByTeam = new Map<string, number>();
    for (const s of allSubs) {
      if (s.isArchived) {
        if (!s.excludeFromHistory) {
          archivedCountByTeam.set(s.teamId, (archivedCountByTeam.get(s.teamId) || 0) + 1);
        }
        continue;
      }
      const list = activeSubsByTeam.get(s.teamId) || [];
      list.push(s);
      activeSubsByTeam.set(s.teamId, list);
    }

    const latestEvalByTeam = new Map<string, (typeof latestEvals)[number]>();
    for (const ev of latestEvals) {
      if (ev.teamId && !latestEvalByTeam.has(ev.teamId)) {
        latestEvalByTeam.set(ev.teamId, ev);
      }
    }

    const rows: Round3TeamSummaryDto[] = [];
    for (const prog of progressList) {
      if (!prog.team.isActive) continue;
      const teamSubs = activeSubsByTeam.get(prog.teamId) || [];
      const breakdown = (prog.scoreBreakdown as Record<string, any>) || {};
      const summary = computeRound3Summary(teamSubs, breakdown, Number(prog.score ?? 0));
      const latestEval = latestEvalByTeam.get(prog.teamId);

      const distinctSubmittedQs = new Set(teamSubs.map((s) => s.questionId).filter(Boolean)).size;
      const hasAdminFinal = Boolean(
        summary.rubricVersion === ROUND3_RUBRIC_VERSION &&
        !summary.isDraft &&
        (breakdown.adminCaseScores || breakdown.case1Criteria || breakdown.case2Criteria || breakdown.case3Criteria || breakdown.case1Score !== undefined || breakdown.case2Score !== undefined || breakdown.case3Score !== undefined),
      );
      const hasAdminDraft = Boolean(breakdown.isDraft);
      const isLegacyFinalized =
        (summary.rubricVersion === 'interim-30-30-40' && !breakdown.isDraft) ||
        summary.rubricVersion === 'legacy-6';

      let status: Round3TeamSummaryDto['status'] = 'NOT_SUBMITTED';
      if (hasAdminFinal || isLegacyFinalized) {
        status = 'EVALUATED';
      } else if (hasAdminDraft) {
        status = 'DRAFT';
      } else if (distinctSubmittedQs > 0) {
        if (prog.participationStatus === 'SUBMITTED' || distinctSubmittedQs >= Math.max(1, questions.length)) {
          status = 'SUBMITTED';
        } else {
          status = 'DRAFT';
        }
      }

      const latestSubmittedAt = teamSubs[0]?.submittedAt?.toISOString() || prog.submittedAt?.toISOString() || null;

      rows.push({
        teamId: prog.teamId,
        teamName: prog.team.teamName,
        teamCode: prog.team.teamCode,
        institution: prog.team.institution,
        case1Score: summary.case1Score,
        case1Max: 20,
        case2Score: summary.case2Score,
        case2Max: 25,
        case3Score: summary.case3Score,
        case3Max: 55,
        totalScore: summary.totalScore,
        maxScore: 100,
        status,
        isDraft: summary.isDraft,
        rubricVersion: summary.rubricVersion,
        needsReview: summary.needsReview,
        submittedCount: distinctSubmittedQs,
        totalQuestions: questions.length || 6,
        archivedAttemptsCount: archivedCountByTeam.get(prog.teamId) || 0,
        submittedAt: latestSubmittedAt,
        evaluatedAt: latestEval?.evaluatedAt?.toISOString() || prog.evaluatedAt?.toISOString() || null,
        evaluatorName: latestEval?.evaluator?.fullName || null,
      });
    }

    const qSearch = (filter.search || '').trim().toLowerCase();
    const statusFilter = (filter.status || '').trim().toUpperCase();

    return rows.filter((r) => {
      if (qSearch && !r.teamName.toLowerCase().includes(qSearch) && !r.teamCode.toLowerCase().includes(qSearch)) {
        return false;
      }
      if (statusFilter && statusFilter !== 'ALL' && r.status !== statusFilter) {
        return false;
      }
      return true;
    });
  }

  async getRound3TeamDetail(teamId: string): Promise<Round3TeamDetailDto> {
    const [team, round3] = await Promise.all([
      this.prisma.team.findUnique({
        where: { id: teamId },
        select: { id: true, teamName: true, teamCode: true, institution: true },
      }),
      this.prisma.competitionRound.findFirst({ where: { roundNumber: 3 } }),
    ]);

    if (!team) throw new NotFoundException(`Team ${teamId} not found.`);
    if (!round3) throw new NotFoundException('Round 3 not found.');

    const [questions, progress, allSubs, latestEval] = await Promise.all([
      this.prisma.question.findMany({
        where: { roundId: round3.id, isActive: true },
        orderBy: { orderNumber: 'asc' },
      }),
      this.prisma.teamRoundProgress.findUnique({
        where: { teamId_roundId: { teamId, roundId: round3.id } },
      }),
      this.prisma.submission.findMany({
        where: { teamId, roundId: round3.id, isTestRun: false },
        include: { question: { select: { id: true, title: true, orderNumber: true, caseNumber: true, marks: true } } },
        orderBy: [{ attemptNumber: 'desc' }, { submittedAt: 'desc' }],
      }),
      this.prisma.evaluation.findFirst({
        where: { teamId, roundNumber: 3 },
        include: { evaluator: { select: { fullName: true } } },
        orderBy: { evaluatedAt: 'desc' },
      }),
    ]);

    const activeSubs = allSubs.filter((s) => !s.isArchived);
    const archivedSubs = allSubs.filter((s) => s.isArchived && !s.excludeFromHistory);
    const breakdown = (progress?.scoreBreakdown as Record<string, any>) || {};
    const summary = computeRound3Summary(activeSubs, breakdown, progress?.score !== undefined ? Number(progress.score) : null);

    const subByQuestionId = new Map<string, (typeof activeSubs)[number]>();
    for (const s of activeSubs) {
      if (s.questionId && !subByQuestionId.has(s.questionId)) {
        subByQuestionId.set(s.questionId, s);
      }
    }

    const cases = ([1, 2, 3] as const).map((caseNum) => {
      const caseQuestions = questions
        .filter((q) => (q.caseNumber ?? ROUND3_QUESTION_CASE_MAP[q.orderNumber]) === caseNum)
        .map((q) => {
          const sub = subByQuestionId.get(q.id);
          const qMax = ROUND3_QUESTION_MAX_MARKS[q.orderNumber] || Number(q.marks || 15);
          return {
            questionId: q.id,
            orderNumber: q.orderNumber,
            caseNumber: caseNum,
            title: q.title,
            maxMarks: qMax,
            submissionId: sub?.id || null,
            sourceCode: sub?.sourceCode || null,
            stdout: sub?.stdout || null,
            submissionStatus: (sub?.submissionStatus as SubmissionStatus) || null,
            score: sub && sub.score !== null ? clampScore(Number(sub.score), qMax) : null,
            testCaseResults: sub?.testCaseResults || null,
            submittedAt: sub?.submittedAt?.toISOString() || null,
            evaluatedAt: sub?.evaluatedAt?.toISOString() || null,
          };
        });

      const caseScore = caseNum === 1 ? summary.case1Score : caseNum === 2 ? summary.case2Score : summary.case3Score;
      return {
        caseNumber: caseNum,
        caseTitle: ROUND3_CASE_TITLES[caseNum],
        maxMarks: ROUND3_CASE_MAX_MARKS[caseNum] as 20 | 25 | 55,
        score: caseScore,
        questions: caseQuestions,
      };
    });

    const draftCases = breakdown.isDraft && breakdown.adminCaseScores ? breakdown.adminCaseScores : null;
    const distinctSubmittedQs = subByQuestionId.size;
    const hasFinal20_25_55 = Boolean(
      summary.rubricVersion === ROUND3_RUBRIC_VERSION &&
      !summary.isDraft &&
      (breakdown.adminCaseScores || breakdown.case1Criteria || breakdown.case2Criteria || breakdown.case3Criteria || breakdown.case1Score !== undefined || breakdown.case2Score !== undefined || breakdown.case3Score !== undefined),
    );
    const isLegacyFinalized =
      (summary.rubricVersion === 'interim-30-30-40' && !breakdown.isDraft) ||
      summary.rubricVersion === 'legacy-6';
    let status: Round3TeamDetailDto['status'] = 'NOT_SUBMITTED';
    if (hasFinal20_25_55 || isLegacyFinalized) {
      status = 'EVALUATED';
    } else if (breakdown.isDraft) {
      status = 'DRAFT';
    } else if (distinctSubmittedQs > 0) {
      status = (progress?.participationStatus === 'SUBMITTED' || distinctSubmittedQs >= Math.max(1, questions.length)) ? 'SUBMITTED' : 'DRAFT';
    }

    return {
      teamId: team.id,
      teamName: team.teamName,
      teamCode: team.teamCode,
      institution: team.institution,
      case1Score: summary.case1Score,
      case2Score: summary.case2Score,
      case3Score: summary.case3Score,
      totalScore: summary.totalScore,
      maxScore: 100,
      draftCase1Score: draftCases?.case1 ?? null,
      draftCase2Score: draftCases?.case2 ?? null,
      draftCase3Score: draftCases?.case3 ?? null,
      isDraft: summary.isDraft,
      rubricVersion: summary.rubricVersion,
      needsReview: summary.needsReview,
      status,
      feedback: latestEval?.feedback || breakdown.feedback || null,
      evaluatorName: latestEval?.evaluator?.fullName || null,
      evaluatedAt: latestEval?.evaluatedAt?.toISOString() || progress?.evaluatedAt?.toISOString() || null,
      submittedAt: activeSubs[0]?.submittedAt?.toISOString() || progress?.submittedAt?.toISOString() || null,
      cases,
      archivedAttempts: archivedSubs.map((a) => ({
        attemptNumber: a.attemptNumber || 1,
        submissionId: a.id,
        questionTitle: a.question?.title || 'Round 3 Question',
        caseNumber: a.question?.caseNumber ?? null,
        score: a.score !== null ? Number(a.score) : null,
        submissionStatus: a.submissionStatus as SubmissionStatus,
        submittedAt: a.submittedAt.toISOString(),
      })),
    };
  }

  async gradeRound3Team(
    teamId: string,
    evaluatorId: string,
    dto: GradeRound3TeamDto,
  ) {
    const round3 = await this.prisma.competitionRound.findFirst({ where: { roundNumber: 3 } });
    if (!round3) throw new NotFoundException('Round 3 not found.');

    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) throw new NotFoundException(`Team ${teamId} not found.`);

    const c1 = Number(dto.case1Score);
    const c2 = Number(dto.case2Score);
    const c3 = Number(dto.case3Score);

    if (
      !Number.isFinite(c1) || c1 < 0 || c1 > 20 ||
      !Number.isFinite(c2) || c2 < 0 || c2 > 25 ||
      !Number.isFinite(c3) || c3 < 0 || c3 > 55
    ) {
      throw new BadRequestException(
        'Invalid Round 3 case marks. Allowed ranges: Case 1 (0–20), Case 2 (0–25), Case 3 (0–55).',
      );
    }

    const case1Score = clampScore(c1, 20);
    const case2Score = clampScore(c2, 25);
    const case3Score = clampScore(c3, 55);
    const totalScore = clampScore(case1Score + case2Score + case3Score, 100);
    const finalize = dto.finalize !== false;
    const now = new Date();

    const progress = await this.prisma.teamRoundProgress.upsert({
      where: { teamId_roundId: { teamId, roundId: round3.id } },
      update: {},
      create: {
        teamId,
        roundId: round3.id,
        eligibilityStatus: 'ELIGIBLE',
        participationStatus: 'NOT_STARTED',
        score: 0,
      },
    });

    const activeSubs = await this.prisma.submission.findMany({
      where: { teamId, roundId: round3.id, isTestRun: false, isArchived: false },
      include: { question: true },
      orderBy: { submittedAt: 'asc' },
    });

    const prevBreakdown = (progress.scoreBreakdown as Record<string, any>) || {};
    const autoSummary = computeRound3Summary(activeSubs, { ...prevBreakdown, adminCaseScores: undefined, isDraft: false });

    const nextBreakdown = {
      ...prevBreakdown,
      rubricVersion: ROUND3_RUBRIC_VERSION,
      questionScores: autoSummary.questionScores,
      adminCaseScores: {
        case1: case1Score,
        case2: case2Score,
        case3: case3Score,
      },
      case1Score: finalize ? case1Score : (prevBreakdown.case1Score ?? autoSummary.case1Score ?? 0),
      case2Score: finalize ? case2Score : (prevBreakdown.case2Score ?? autoSummary.case2Score ?? 0),
      case3Score: finalize ? case3Score : (prevBreakdown.case3Score ?? autoSummary.case3Score ?? 0),
      totalScore: finalize ? totalScore : Number(progress.score || autoSummary.totalScore || 0),
      isDraft: !finalize,
      feedback: dto.feedback ?? prevBreakdown.feedback ?? null,
    };

    await this.prisma.teamRoundProgress.update({
      where: { id: progress.id },
      data: {
        ...(finalize ? { score: totalScore, evaluatedAt: now } : {}),
        scoreBreakdown: nextBreakdown as any,
      },
    });

    if (finalize && activeSubs.length > 0) {
      await this.prisma.submission.updateMany({
        where: { id: { in: activeSubs.map((s) => s.id) } },
        data: { submissionStatus: 'EVALUATED', evaluatedAt: now },
      });
    }

    // Preserve evaluation audit trail if team has an active Round 3 submission
    if (activeSubs[0]) {
      await this.prisma.evaluation.create({
        data: {
          submissionId: activeSubs[0].id,
          evaluatorId,
          teamId,
          roundNumber: 3,
          totalScore,
          criteriaScores: {
            rubricVersion: ROUND3_RUBRIC_VERSION,
            case1Score,
            case2Score,
            case3Score,
            isDraft: !finalize,
          } as any,
          feedback: dto.feedback || null,
          evaluatedAt: now,
        },
      });
    }

    await this.prisma.activityLog.create({
      data: {
        actorType: 'ADMIN',
        actorId: evaluatorId,
        action: finalize ? 'GRADE_ROUND3_TEAM_FINAL' : 'GRADE_ROUND3_TEAM_DRAFT',
        description: `${finalize ? 'Finalized' : 'Saved draft'} Round 3 evaluation for "${team.teamName}" (${case1Score}/20 + ${case2Score}/25 + ${case3Score}/55 = ${totalScore}/100).`,
        metadata: { teamId, case1Score, case2Score, case3Score, totalScore, finalize, rubricVersion: ROUND3_RUBRIC_VERSION },
      },
    });

    return {
      success: true,
      teamId,
      case1Score,
      case2Score,
      case3Score,
      totalScore,
      isDraft: !finalize,
      rubricVersion: ROUND3_RUBRIC_VERSION,
    };
  }
}

