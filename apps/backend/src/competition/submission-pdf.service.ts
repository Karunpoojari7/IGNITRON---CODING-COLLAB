import { Injectable, NotFoundException } from '@nestjs/common';
import PDFDocument from 'pdfkit';
import { PrismaService } from '../database/prisma.service';
import { computeRound3Summary, ROUND3_QUESTION_MAX_MARKS } from './round3-scoring';

interface ParsedJsonResult<T = any> {
  ok: boolean;
  data?: T;
  error?: string;
}

@Injectable()
export class SubmissionPdfService {
  constructor(private readonly prisma: PrismaService) {}

  async generateTeamSubmissionReport(teamId: string): Promise<{
    buffer: Buffer;
    filename: string;
    teamCode: string;
  }> {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: {
        participants: {
          select: { id: true, fullName: true, email: true, studentId: true, isActive: true },
        },
        roundProgress: {
          include: {
            round: { select: { roundNumber: true, name: true, maximumMarks: true } },
          },
          orderBy: { round: { roundNumber: 'asc' } },
        },
        submissions: {
          where: { isTestRun: false },
          include: {
            round: { select: { roundNumber: true, name: true } },
            question: {
              select: {
                id: true,
                title: true,
                orderNumber: true,
                caseNumber: true,
                marks: true,
                options: true,
                correctOption: true,
              },
            },
            evaluations: {
              include: { evaluator: { select: { fullName: true } } },
              orderBy: { evaluatedAt: 'desc' },
            },
          },
          orderBy: [{ attemptNumber: 'asc' }, { submittedAt: 'asc' }],
        },
        mcqAnswers: {
          include: {
            question: {
              select: {
                id: true,
                roundId: true,
                orderNumber: true,
                title: true,
                options: true,
                correctOption: true,
                marks: true,
                round: { select: { roundNumber: true } },
              },
            },
          },
        },
        bugReports: {
          include: {
            question: { select: { id: true, title: true } },
          },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!team) {
      throw new NotFoundException('Team not found.');
    }

    const [rounds, restartLogs, proctoringLogs] = await Promise.all([
      this.prisma.competitionRound.findMany({
        orderBy: { roundNumber: 'asc' },
      }),
      this.prisma.activityLog?.findMany
        ? this.prisma.activityLog
            .findMany({
              where: {
                action: { in: ['GLOBAL_ROUND_RESTART', 'ROUND_ENDED', 'ROUND_AUTO_CONCLUDED'] },
              },
              orderBy: { createdAt: 'desc' },
              take: 25,
            })
            .catch(() => [])
        : Promise.resolve([]),
      this.prisma.proctoringAuditLog?.findMany
        ? this.prisma.proctoringAuditLog
            .findMany({
              where: { teamId: team.id },
              orderBy: { createdAt: 'desc' },
              take: 25,
            })
            .catch(() => [])
        : Promise.resolve([]),
    ]);

    const reportTimestamp = new Date().toISOString();
    const safeCode = (team.teamCode || team.id).replace(/[^A-Za-z0-9_-]/g, '_');
    const reportId = `IGN-RPT-${safeCode}-${Date.now().toString(36).toUpperCase()}`;
    const filename = `IGNITRON_2K26_Team_${safeCode}_Submission_Report.pdf`;

    const buffer = await this.buildPdfBuffer({
      team,
      rounds,
      restartLogs: Array.isArray(restartLogs) ? restartLogs : [],
      proctoringLogs: Array.isArray(proctoringLogs) ? proctoringLogs : [],
      reportId,
      reportTimestamp,
    });

    return { buffer, filename, teamCode: team.teamCode };
  }

  private tryParseJson<T = any>(raw: any): ParsedJsonResult<T> {
    if (raw === null || raw === undefined) {
      return { ok: false, error: 'Empty payload' };
    }
    if (typeof raw === 'object') {
      return { ok: true, data: raw as T };
    }
    if (typeof raw !== 'string') {
      return { ok: false, error: 'Unsupported payload type' };
    }
    const trimmed = raw.trim();
    if (!trimmed) {
      return { ok: false, error: 'Empty string payload' };
    }
    try {
      return { ok: true, data: JSON.parse(trimmed) as T };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Malformed JSON' };
    }
  }

  private buildPdfBuffer(ctx: {
    team: any;
    rounds: any[];
    restartLogs: any[];
    proctoringLogs: any[];
    reportId: string;
    reportTimestamp: string;
  }): Promise<Buffer> {
    const { team, rounds, restartLogs, proctoringLogs, reportId, reportTimestamp } = ctx;

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({
        size: 'A4',
        margin: 42,
        bufferPages: true,
        info: {
          Title: `IGNITRON 2K26 — Official Submission Report (${team.teamCode})`,
          Author: 'IGNITRON 2K26 Coding Collab',
        },
      });

      const chunks: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      const left = doc.page.margins.left;
      const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;
      const maxBottomY = () => doc.page.height - doc.page.margins.bottom - 26;
      const fmtDate = (d: any) =>
        d ? new Date(d).toISOString().replace('T', ' ').slice(0, 19) + ' UTC' : 'N/A';

      const ensureSpace = (needed = 60) => {
        if (doc.y + needed > maxBottomY()) {
          doc.addPage();
        }
      };

      const sectionTitle = (title: string) => {
        ensureSpace(55);
        doc.moveDown(0.6);
        doc.font('Helvetica-Bold').fontSize(13).fillColor('#065f46').text(title);
        doc
          .moveTo(left, doc.y + 2)
          .lineTo(left + pageWidth, doc.y + 2)
          .strokeColor('#10b981')
          .lineWidth(1)
          .stroke();
        doc.moveDown(0.5);
        doc.fillColor('#111827').font('Helvetica').fontSize(9);
      };

      const subHeading = (title: string) => {
        ensureSpace(32);
        doc.moveDown(0.3);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#065f46').text(title);
        doc.font('Helvetica').fontSize(9).fillColor('#111827');
        doc.moveDown(0.15);
      };

      const kvLine = (label: string, value: string) => {
        ensureSpace(18);
        doc.font('Helvetica-Bold').fontSize(9).fillColor('#374151').text(`${label}: `, {
          continued: true,
        });
        doc.font('Helvetica').fillColor('#111827').text(value);
      };

      /**
       * Structured bordered table renderer with cell wrapping and repeated headers on page breaks.
       */
      const drawTable = (
        headers: string[],
        rows: string[][],
        colFractions: number[],
      ) => {
        const totalFrac = colFractions.reduce((a, b) => a + b, 0) || 1;
        const colWidths = colFractions.map((f) => (f / totalFrac) * pageWidth);
        const padX = 5;
        const padY = 4;

        const measureRowHeight = (cells: string[], fontName: string, fontSize: number) => {
          doc.font(fontName).fontSize(fontSize);
          let maxH = 14;
          cells.forEach((cell, idx) => {
            const h = doc.heightOfString(String(cell ?? ''), {
              width: Math.max(20, colWidths[idx] - padX * 2),
              lineGap: 1.5,
            });
            if (h + padY * 2 > maxH) maxH = h + padY * 2;
          });
          return maxH;
        };

        const renderHeader = () => {
          const h = measureRowHeight(headers, 'Helvetica-Bold', 8);
          if (doc.y + h > maxBottomY()) {
            doc.addPage();
          }
          const y = doc.y;
          let x = left;
          doc.save();
          doc.rect(left, y, pageWidth, h).fill('#ecfdf5');
          doc.restore();
          doc.font('Helvetica-Bold').fontSize(8).fillColor('#065f46');
          headers.forEach((head, idx) => {
            doc.rect(x, y, colWidths[idx], h).strokeColor('#a7f3d0').lineWidth(0.6).stroke();
            doc.text(head, x + padX, y + padY, {
              width: Math.max(20, colWidths[idx] - padX * 2),
              lineGap: 1.5,
            });
            x += colWidths[idx];
          });
          doc.y = y + h;
        };

        renderHeader();

        rows.forEach((row, rIdx) => {
          const rowH = measureRowHeight(row, 'Helvetica', 8);
          if (doc.y + rowH > maxBottomY()) {
            doc.addPage();
            renderHeader();
          }
          const y = doc.y;
          let x = left;
          if (rIdx % 2 === 1) {
            doc.save();
            doc.rect(left, y, pageWidth, rowH).fill('#f8fafc');
            doc.restore();
          }
          doc.font('Helvetica').fontSize(8).fillColor('#111827');
          row.forEach((cell, idx) => {
            doc.rect(x, y, colWidths[idx], rowH).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
            doc.text(String(cell ?? '—'), x + padX, y + padY, {
              width: Math.max(20, colWidths[idx] - padX * 2),
              lineGap: 1.5,
            });
            x += colWidths[idx];
          });
          doc.y = y + rowH;
        });

        doc.x = left;
        doc.moveDown(0.4);
      };

      const codeBlock = (title: string, code: string) => {
        subHeading(title);
        const lines = (code || '// No source code recorded').replace(/\r\n/g, '\n').split('\n');
        doc.font('Courier').fontSize(7.6).fillColor('#1e293b');
        for (const line of lines) {
          const lineText = line.length > 0 ? line : ' ';
          const lineH = doc.heightOfString(lineText, { width: pageWidth - 12, lineGap: 1.2 });
          if (doc.y + lineH + 4 > maxBottomY()) {
            doc.addPage();
            doc.font('Courier').fontSize(7.6).fillColor('#1e293b');
          }
          doc.text(lineText, left + 6, doc.y, { width: pageWidth - 12, lineGap: 1.2 });
        }
        doc.x = left;
        doc.font('Helvetica').fontSize(9).fillColor('#111827');
        doc.moveDown(0.4);
      };

      const renderTelemetryTable = (rawTelemetry: any) => {
        const parsed = this.tryParseJson<any>(rawTelemetry);
        if (!parsed.ok) {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#6b7280')
            .text('Execution telemetry was not recorded or is unavailable for this submission.');
          doc.font('Helvetica').fillColor('#111827');
          return;
        }
        if (Array.isArray(parsed.data)) {
          if (parsed.data.length === 0) {
            doc
              .font('Helvetica-Oblique')
              .fontSize(8.5)
              .fillColor('#6b7280')
              .text('Execution telemetry was not recorded or is unavailable for this submission.');
            doc.font('Helvetica').fillColor('#111827');
            return;
          }
          const rows = parsed.data.map((tc: any, i: number) => [
            `Case #${tc.caseIndex ?? i + 1}${tc.isHidden ? ' (Hidden)' : ' (Visible)'}`,
            tc.isHidden ? '[Hidden]' : String(tc.stdin ?? '—').slice(0, 120),
            tc.isHidden ? '[Hidden]' : String(tc.expectedOutput ?? '—').slice(0, 120),
            tc.isHidden ? '[Hidden]' : String(tc.actualOutput ?? '—').slice(0, 120),
            `${tc.status || 'UNKNOWN'} (${tc.passed ? 'PASSED' : 'FAILED'})`,
          ]);
          drawTable(
            ['Test Case', 'Input (stdin)', 'Expected Output', 'Actual Output', 'Result'],
            rows,
            [0.18, 0.2, 0.22, 0.22, 0.18],
          );
          return;
        }
        // Object telemetry summary (e.g. Round 1 { totalQuestions, answeredCount, correctCount, autoSubmit })
        const obj = parsed.data as Record<string, any>;
        if (obj.totalQuestions !== undefined || obj.correctCount !== undefined) {
          drawTable(
            ['Metric', 'Recorded Value'],
            [
              ['Total Questions', String(obj.totalQuestions ?? 'N/A')],
              ['Answered Count', String(obj.answeredCount ?? 'N/A')],
              ['Correct Count', String(obj.correctCount ?? 'N/A')],
              ['Auto-Submitted on Expiry/End', obj.autoSubmit ? 'Yes' : 'No'],
            ],
            [0.45, 0.55],
          );
        } else {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#6b7280')
            .text('Execution telemetry was not recorded or is unavailable for this submission.');
          doc.font('Helvetica').fillColor('#111827');
        }
      };

      const renderRound1JsonPayload = (rawPayload: string | null | undefined, telemetry: any) => {
        if (telemetry) {
          renderTelemetryTable(telemetry);
        }
        const parsed = this.tryParseJson<any>(rawPayload);
        if (!parsed.ok) {
          doc
            .font('Helvetica-Oblique')
            .fontSize(8.5)
            .fillColor('#92400e')
            .text(
              `Stored Round 1 answer payload could not be parsed (${parsed.error || 'unavailable'}).`,
            );
          if (typeof rawPayload === 'string' && rawPayload.trim()) {
            codeBlock('[Unparsed Diagnostic Preview]', rawPayload.slice(0, 800));
          }
          doc.font('Helvetica').fillColor('#111827');
          return;
        }
        if (!Array.isArray(parsed.data) || parsed.data.length === 0) {
          doc.text('No individual Round 1 MCQ responses were recorded in this payload.');
          return;
        }
        const rows = parsed.data.map((item: any, idx: number) => {
          const optIdx = item?.selectedOption;
          const letter =
            optIdx !== null && optIdx !== undefined && Number.isInteger(Number(optIdx))
              ? String.fromCharCode(65 + Number(optIdx))
              : null;
          const selText = item?.selectedOptionText
            ? `Option ${letter || '?'}: ${item.selectedOptionText}`
            : letter
            ? `Option ${letter} (Index ${optIdx})`
            : 'Unanswered';
          const qLabel = item?.questionTitle
            ? String(item.questionTitle)
            : `${String(item?.questionId || `Item ${idx + 1}`)} (Historical text unavailable)`;
          const resLabel =
            typeof item?.isCorrect === 'boolean'
              ? item.isCorrect
                ? 'Correct'
                : 'Incorrect'
              : 'Recorded (See Aggregate)';
          return [qLabel, selText, resLabel];
        });
        drawTable(['Question ID / Snapshot', 'Selected Answer', 'Result'], rows, [0.42, 0.36, 0.22]);
      };

      // =======================================================================
      // 1. COVER & TEAM IDENTIFICATION
      // =======================================================================
      doc.font('Helvetica-Bold').fontSize(18).fillColor('#064e3b').text('IGNITRON 2K26 — Coding Collab');
      doc.font('Helvetica-Bold').fontSize(13).fillColor('#047857').text('Official Participant Submission Report');
      doc.moveDown(0.5);

      kvLine('Report ID', reportId);
      kvLine('Generated At', fmtDate(reportTimestamp));
      kvLine('Team Name', team.teamName);
      kvLine('Team Code', team.teamCode);
      kvLine('College / Institution', team.institution || 'Not specified');
      kvLine('Team Status', team.status);

      subHeading('Registered Participants');
      if (team.participants?.length > 0) {
        drawTable(
          ['Participant Name', 'Email Address', 'Student ID', 'Account Status'],
          team.participants.map((p: any) => [
            p.fullName || 'N/A',
            p.email || 'N/A',
            p.studentId || 'N/A',
            p.isActive ? 'ACTIVE' : 'INACTIVE',
          ]),
          [0.3, 0.36, 0.18, 0.16],
        );
      } else {
        doc.text('No participant records available.');
      }

      // =======================================================================
      // 2. COMPETITION SUMMARY
      // =======================================================================
      sectionTitle('Competition Summary');

      const progressByRound = new Map<number, any>();
      for (const prog of team.roundProgress || []) {
        if (prog.round?.roundNumber) {
          progressByRound.set(prog.round.roundNumber, prog);
        }
      }

      let officialTotal = 0;
      const summaryRows: string[][] = [];
      for (const r of rounds) {
        const prog = progressByRound.get(r.roundNumber);
        const activeSubs = (team.submissions || []).filter(
          (s: any) => s.round?.roundNumber === r.roundNumber && !s.isArchived,
        );
        const archivedSubs = (team.submissions || []).filter(
          (s: any) => s.round?.roundNumber === r.roundNumber && s.isArchived && !s.excludeFromHistory,
        );

        let statusLabel = 'Not Started';
        if (prog) {
          if (prog.participationStatus === 'SUBMITTED') {
            statusLabel = prog.evaluatedAt ? 'Evaluated' : 'Submitted';
          } else if (prog.participationStatus === 'IN_PROGRESS') {
            statusLabel = 'In Progress (Not Submitted)';
          } else if (prog.lastRestartedAt || (prog.attemptNumber || 1) > 1) {
            statusLabel = `Reopened / Restarted (Attempt #${prog.attemptNumber})`;
          } else if (prog.eligibilityStatus === 'NOT_ELIGIBLE') {
            statusLabel = 'Not Eligible';
          }
        }

        const scoreVal = prog ? Number(prog.score || 0) : 0;
        officialTotal += scoreVal;
        const latestSubAt = activeSubs[activeSubs.length - 1]?.submittedAt || prog?.submittedAt;

        summaryRows.push([
          `Round ${r.roundNumber}: ${r.name}`,
          statusLabel,
          `Attempt #${prog?.attemptNumber || 1}`,
          `${scoreVal.toFixed(2)} / ${Number(r.maximumMarks).toFixed(2)}`,
          fmtDate(latestSubAt),
          archivedSubs.length > 0 ? `${archivedSubs.length} archived` : 'None',
        ]);
      }

      drawTable(
        ['Round', 'Status', 'Active Attempt', 'Official Score', 'Submitted At', 'History'],
        summaryRows,
        [0.24, 0.2, 0.12, 0.15, 0.19, 0.1],
      );
      kvLine('Official Aggregate Score (Across Active Rounds)', `${officialTotal.toFixed(2)}`);

      // =======================================================================
      // 3. ROUND 1 — MCQ ARENA
      // =======================================================================
      doc.addPage();
      sectionTitle('Round 1 — MCQ Arena');

      const r1Progress = progressByRound.get(1);
      const r1ActiveSub = (team.submissions || []).find(
        (s: any) => s.round?.roundNumber === 1 && !s.isArchived,
      );

      if (!r1Progress && !r1ActiveSub) {
        doc.text('No Round 1 progress or submission recorded for this team.');
      } else {
        const r1Eval = r1ActiveSub?.evaluations?.[0];
        kvLine('Active Attempt', `Attempt #${r1Progress?.attemptNumber || r1ActiveSub?.attemptNumber || 1}`);
        kvLine('Total Round 1 Marks', `${Number(r1Progress?.score ?? r1ActiveSub?.score ?? 0).toFixed(2)} / 30.00`);
        kvLine(
          'Evaluation Source',
          r1Eval
            ? `Manual Admin Evaluation (${r1Eval.evaluator?.fullName || 'Administrator'})`
            : r1ActiveSub?.score !== null && r1ActiveSub?.score !== undefined
            ? 'Automated Scoring'
            : 'Not Evaluated',
        );
        kvLine('Submitted At', fmtDate(r1ActiveSub?.submittedAt || r1Progress?.submittedAt));
        kvLine('Evaluated At', fmtDate(r1ActiveSub?.evaluatedAt || r1Progress?.evaluatedAt));

        const r1Answers = (team.mcqAnswers || []).filter((a: any) => a.question?.round?.roundNumber === 1);
        if (r1Answers.length > 0) {
          subHeading('Round 1 Responses (Active Attempt)');
          const rows = r1Answers
            .sort((a: any, b: any) => (a.question?.orderNumber || 0) - (b.question?.orderNumber || 0))
            .map((ans: any) => {
              const q = ans.question;
              const opts = Array.isArray(q?.options) ? q.options : [];
              const selIdx = ans.selectedOption;
              const corrIdx = q?.correctOption;
              const isCorrect =
                selIdx !== null && selIdx !== undefined && corrIdx !== null && selIdx === corrIdx;
              const selLabel =
                selIdx !== null && selIdx !== undefined
                  ? `Option ${String.fromCharCode(65 + selIdx)}: ${opts[selIdx] ?? ''}`
                  : 'Unanswered';
              const corrLabel =
                corrIdx !== null && corrIdx !== undefined
                  ? `Option ${String.fromCharCode(65 + corrIdx)}: ${opts[corrIdx] ?? ''}`
                  : 'N/A';
              return [
                `Q${q?.orderNumber || '?'}: ${q?.title || 'MCQ'}`,
                selLabel,
                corrLabel,
                isCorrect ? 'Correct' : 'Incorrect',
                isCorrect ? Number(q?.marks || 2).toFixed(2) : '0.00',
              ];
            });
          drawTable(
            ['Question', 'Selected Answer', 'Correct Answer', 'Result', 'Marks'],
            rows,
            [0.28, 0.25, 0.25, 0.12, 0.1],
          );
          if (r1ActiveSub?.testCaseResults) {
            subHeading('Submission Summary');
            renderTelemetryTable(r1ActiveSub.testCaseResults);
          }
        } else if (r1ActiveSub?.sourceCode) {
          subHeading('Recorded Round 1 Answer Sheet');
          renderRound1JsonPayload(r1ActiveSub.sourceCode, r1ActiveSub.testCaseResults);
        } else {
          doc.text('No individual Round 1 MCQ answers recorded in the active attempt.');
        }
      }

      // =======================================================================
      // 4. ROUND 2 — BUG HUNT ARENA
      // =======================================================================
      doc.addPage();
      sectionTitle('Round 2 — Bug Hunt Arena');

      const r2Progress = progressByRound.get(2);
      const r2ActiveSub = (team.submissions || []).find(
        (s: any) => s.round?.roundNumber === 2 && !s.isArchived,
      );

      if (!r2Progress && !r2ActiveSub) {
        doc.text('No Round 2 progress or submission recorded for this team.');
      } else {
        const latestEval = r2ActiveSub?.evaluations?.[0];
        const parsedBreakdown = this.tryParseJson<Record<string, any>>(
          latestEval?.criteriaScores || r2Progress?.scoreBreakdown,
        );
        const criteria = parsedBreakdown.ok && parsedBreakdown.data ? parsedBreakdown.data : {};

        kvLine('Active Attempt', `Attempt #${r2Progress?.attemptNumber || r2ActiveSub?.attemptNumber || 1}`);
        kvLine('Problem Title', r2ActiveSub?.question?.title || 'Not linked');
        kvLine('Problem ID', r2ActiveSub?.question?.id || 'N/A');
        kvLine('Selected Language', (r2ActiveSub?.language || r2Progress?.lockedLanguage || 'Not locked').toUpperCase());
        kvLine('Evaluation Status', r2ActiveSub?.submissionStatus || r2Progress?.participationStatus || 'NOT_SUBMITTED');
        kvLine(
          'Evaluation Source',
          latestEval
            ? `Manual Admin Evaluation (${latestEval.evaluator?.fullName || 'Administrator'})`
            : r2ActiveSub?.score !== null && r2ActiveSub?.score !== undefined
            ? 'Automated Evaluation'
            : 'Pending Evaluation',
        );
        kvLine('Final Score', `${Number(r2ActiveSub?.score ?? r2Progress?.score ?? 0).toFixed(2)} / 100.00`);
        kvLine('Submission Timestamp', fmtDate(r2ActiveSub?.submittedAt || r2Progress?.submittedAt));
        if (latestEval?.feedback) {
          kvLine('Evaluator Comments', latestEval.feedback);
        }

        subHeading('Rubric Score Breakdown');
        drawTable(
          ['Bug Identification', 'Test Correctness', 'Edge Cases', 'Code Quality', 'Total'],
          [
            [
              `${criteria.bugIdentification ?? 'N/A'} / 20`,
              `${criteria.testCorrectness ?? 'N/A'} / 50`,
              `${criteria.edgeCases ?? 'N/A'} / 20`,
              `${criteria.codeQuality ?? 'N/A'} / 10`,
              `${Number(r2ActiveSub?.score ?? r2Progress?.score ?? 0).toFixed(2)} / 100`,
            ],
          ],
          [0.2, 0.2, 0.2, 0.2, 0.2],
        );

        subHeading('Identified Defects (Bug Investigation)');
        if (team.bugReports?.length > 0) {
          drawTable(
            ['Bug #', 'Defect Identifier', 'Line', 'Selected Code / Expression'],
            team.bugReports.map((br: any, idx: number) => [
              String(idx + 1),
              br.bugKey || 'N/A',
              String(br.lineNumber ?? 'N/A'),
              br.selectedText || 'N/A',
            ]),
            [0.09, 0.28, 0.1, 0.53],
          );
        } else {
          doc.text('No defect reports recorded in the active attempt.');
        }

        subHeading('Execution & Test Telemetry');
        renderTelemetryTable(r2ActiveSub?.testCaseResults);

        if (r2ActiveSub?.sourceCode) {
          codeBlock('Submitted Source Code (Round 2)', r2ActiveSub.sourceCode);
        }
      }

      // =======================================================================
      // 5. ROUND 3 — FINAL CODING / EVENT ANALYTICS
      // =======================================================================
      doc.addPage();
      sectionTitle('Round 3 — Final Coding');

      const r3Progress = progressByRound.get(3);
      const r3ActiveSubs = (team.submissions || []).filter(
        (s: any) => s.round?.roundNumber === 3 && !s.isArchived,
      );

      if (!r3Progress && r3ActiveSubs.length === 0) {
        doc.text('No Round 3 progress or submissions recorded for this team.');
      } else {
        const r3Summary = computeRound3Summary(
          r3ActiveSubs,
          r3Progress?.scoreBreakdown as any,
          r3Progress?.score !== undefined ? Number(r3Progress.score) : null,
        );
        kvLine('Active Attempt', `Attempt #${r3Progress?.attemptNumber || 1}`);
        kvLine('Round 3 Status', r3Progress?.participationStatus || 'IN_PROGRESS');
        kvLine(
          'Case Breakdown',
          `Case 1: ${(r3Summary.case1Score ?? 0).toFixed(2)} / 20.00  |  Case 2: ${(r3Summary.case2Score ?? 0).toFixed(2)} / 25.00  |  Case 3: ${(r3Summary.case3Score ?? 0).toFixed(2)} / 55.00${r3Summary.needsReview ? '  [Needs Review — ' + r3Summary.rubricVersion + ']' : ''}`,
        );
        kvLine('Round 3 Total Score', `${r3Summary.totalScore.toFixed(2)} / 100.00`);
        kvLine('Submitted At', fmtDate(r3Progress?.submittedAt));

        if (r3ActiveSubs.length === 0) {
          doc.text('No individual Round 3 question submissions recorded yet.');
        } else {
          subHeading('Round 3 Question Summary');
          drawTable(
            ['Case / Q#', 'Task Title', 'Verdict', 'Evaluation Source', 'Marks', 'Submitted At'],
            r3ActiveSubs.map((sub: any) => {
              const r3Eval = sub.evaluations?.[0];
              const evalSource = r3Eval
                ? `Manual (${r3Eval.evaluator?.fullName || 'Admin'})`
                : sub.score !== null && sub.score !== undefined
                ? 'Automated'
                : 'Pending';
              const qMax = (sub.question?.orderNumber && ROUND3_QUESTION_MAX_MARKS[sub.question.orderNumber]) || Number(sub.question?.marks ?? 15);
              return [
                `Case ${sub.question?.caseNumber ?? '?'} / Q${sub.question?.orderNumber ?? '?'}`,
                sub.question?.title || 'Round 3 Question',
                sub.submissionStatus,
                evalSource,
                `${Number(sub.score ?? 0).toFixed(2)} / ${qMax.toFixed(2)}`,
                fmtDate(sub.submittedAt),
              ];
            }),
            [0.14, 0.28, 0.14, 0.16, 0.12, 0.16],
          );

          for (const sub of r3ActiveSubs) {
            const r3Eval = sub.evaluations?.[0];
            subHeading(
              `Case ${sub.question?.caseNumber ?? '?'} — Q${sub.question?.orderNumber ?? '?'}: ${
                sub.question?.title || 'Round 3 Question'
              }`,
            );
            if (r3Eval?.feedback) kvLine('Evaluator Comments', r3Eval.feedback);
            renderTelemetryTable(sub.testCaseResults);
            if (sub.sourceCode) {
              codeBlock('Submitted Code / Option Selection', sub.sourceCode);
            }
          }
        }
      }

      // =======================================================================
      // 6. HISTORICAL ATTEMPTS & RESTARTS
      // =======================================================================
      const allArchivedSubs = (team.submissions || []).filter((s: any) => s.isArchived);
      const visibleArchivedSubs = allArchivedSubs.filter((s: any) => !s.excludeFromHistory);
      const excludedArchivedCount = allArchivedSubs.filter((s: any) => s.excludeFromHistory).length;

      if (allArchivedSubs.length > 0) {
        doc.addPage();
        sectionTitle('Historical Attempts & Restarts (Archived)');
        doc.text(
          'Note: Archived attempts below are preserved for audit transparency and are NEVER combined with active official evaluation marks.',
        );
        if (excludedArchivedCount > 0) {
          doc.moveDown(0.2);
          doc
            .font('Helvetica-Oblique')
            .fillColor('#6b7280')
            .text(
              `${excludedArchivedCount} superseded attempt(s) were archived with administrator Option 2 (excluded from normal historical presentation).`,
            );
          doc.font('Helvetica').fillColor('#111827');
        }
        doc.moveDown(0.3);

        if (visibleArchivedSubs.length > 0) {
          drawTable(
            ['Round', 'Attempt #', 'Status', 'Archived Score', 'Submitted At', 'Archived At'],
            visibleArchivedSubs.map((arch: any) => [
              `Round ${arch.round?.roundNumber ?? '?'}`,
              `Attempt #${arch.attemptNumber}`,
              arch.submissionStatus,
              `${Number(arch.score ?? 0).toFixed(2)}`,
              fmtDate(arch.submittedAt),
              fmtDate(arch.archivedAt),
            ]),
            [0.12, 0.12, 0.18, 0.14, 0.22, 0.22],
          );

          for (const arch of visibleArchivedSubs) {
            subHeading(
              `Archived Evidence — Round ${arch.round?.roundNumber ?? '?'} (Attempt #${arch.attemptNumber})${
                arch.question?.title ? ` — ${arch.question.title}` : ''
              }`,
            );
            if (arch.round?.roundNumber === 1) {
              renderRound1JsonPayload(arch.sourceCode, arch.testCaseResults);
            } else {
              renderTelemetryTable(arch.testCaseResults);
              if (arch.sourceCode) {
                codeBlock(
                  `Archived Source / Submission (Attempt #${arch.attemptNumber})`,
                  arch.sourceCode,
                );
              }
            }
          }
        }
      }

      // =======================================================================
      // 7. FINAL EVALUATION SUMMARY & AUDIT HISTORY
      // =======================================================================
      sectionTitle('Final Evaluation Summary');
      drawTable(
        ['Component', 'Active Marks'],
        [
          ['Round 1 — MCQ Arena', Number(r1Progress?.score ?? 0).toFixed(2)],
          ['Round 2 — Bug Hunt Arena', Number(r2Progress?.score ?? 0).toFixed(2)],
          ['Round 3 — Final Coding', Number(r3Progress?.score ?? 0).toFixed(2)],
          ['Official Aggregate Total', officialTotal.toFixed(2)],
        ],
        [0.65, 0.35],
      );

      const allEvaluations = (team.submissions || [])
        .filter((s: any) => !s.excludeFromHistory)
        .flatMap((s: any) =>
        (s.evaluations || []).map((e: any) => ({
          roundNumber: s.round?.roundNumber,
          attemptLabel: s.isArchived ? `Attempt #${s.attemptNumber} (Archived)` : `Attempt #${s.attemptNumber} (Active)`,
          evaluatorName: e.evaluator?.fullName || 'Administrator',
          totalScore: Number(e.totalScore),
          feedback: e.feedback || '—',
          evaluatedAt: e.evaluatedAt,
        })),
      );
      if (allEvaluations.length > 0) {
        subHeading('Administrative Grading History');
        drawTable(
          ['Round', 'Attempt', 'Evaluator', 'Score', 'Feedback', 'Evaluated At'],
          allEvaluations.map((ev: any) => [
            `Round ${ev.roundNumber ?? '?'}`,
            ev.attemptLabel,
            ev.evaluatorName,
            ev.totalScore.toFixed(2),
            ev.feedback,
            fmtDate(ev.evaluatedAt),
          ]),
          [0.1, 0.16, 0.16, 0.1, 0.28, 0.2],
        );
      }

      if (restartLogs.length > 0 || proctoringLogs.length > 0) {
        subHeading('Restart & Administrative Audit History');
        const auditRows: string[][] = [
          ...restartLogs.map((l: any) => [
            fmtDate(l.createdAt),
            l.action || 'RESTART',
            l.description || 'Competition lifecycle event',
          ]),
          ...proctoringLogs.map((l: any) => [
            fmtDate(l.createdAt),
            `PROCTORING_${l.action}`,
            `${l.previousState || '?'} -> ${l.newState || '?'}${l.reason ? ` (${l.reason})` : ''}`,
          ]),
        ];
        drawTable(['Timestamp', 'Event', 'Details'], auditRows, [0.22, 0.24, 0.54]);
      }

      // =======================================================================
      // FOOTER & PAGE NUMBERS ON ALL PAGES
      // =======================================================================
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        const footerY = doc.page.height - doc.page.margins.bottom + 8;
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#6b7280')
          .text(
            `IGNITRON 2K26 | Team: ${team.teamCode} (${team.teamName}) | Generated: ${fmtDate(reportTimestamp)}`,
            left,
            footerY,
            { width: pageWidth * 0.75, align: 'left', lineBreak: false },
          );
        doc
          .font('Helvetica')
          .fontSize(7.5)
          .fillColor('#6b7280')
          .text(
            `Page ${i + 1} of ${range.count}`,
            left,
            footerY,
            { width: pageWidth, align: 'right', lineBreak: false },
          );
      }

      doc.end();
    });
  }
}
