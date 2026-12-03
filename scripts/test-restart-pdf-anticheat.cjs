#!/usr/bin/env node
/**
 * Isolated verification tests for:
 * 1. Global Round Restart (stateful Round 3 preservation before/after + both archive modes + RESUME_ROUND)
 * 2. Participant Submission PDF Export & EvaluationService historyMode (excludeFromHistory consistency)
 * 3. Anti-Cheat Archival & Unlock Synchronization (ACTIVE, WITHDRAWN, DISQUALIFIED, round-level DISQUALIFIED, teammate isolation)
 *
 * Uses compiled backend services with in-memory stateful mock PrismaService.
 */

const assert = require('node:assert/strict');
const path = require('node:path');

const { SubmissionPdfService } = require(path.resolve(__dirname, '../apps/backend/dist/competition/submission-pdf.service.js'));
const { CompetitionService } = require(path.resolve(__dirname, '../apps/backend/dist/competition/competition.service.js'));
const { EvaluationService } = require(path.resolve(__dirname, '../apps/backend/dist/competition/evaluation.service.js'));
const { ProctoringService } = require(path.resolve(__dirname, '../apps/backend/dist/proctoring/proctoring.service.js'));

async function testPdfAndHistoryModes() {
  const longCode = Array.from({ length: 120 }, (_, i) => `def line_${i + 1}(): return ${i + 1}`).join('\n');
  const submissionsStore = [
    { id: 'sub1_arch', teamId: 'team_1', roundId: 'r1', round: { roundNumber: 1, name: 'MCQ Arena' }, questionId: null, question: null, language: 'json', sourceCode: '[{"questionId":"q1","selectedOption":0,"isCorrect":true}]', testCaseResults: { totalQuestions: 15, answeredCount: 15, correctCount: 12, autoSubmit: false }, submissionStatus: 'EVALUATED', score: 24, attemptNumber: 1, isTestRun: false, isArchived: true, excludeFromHistory: false, archivedAt: new Date(), submittedAt: new Date(), evaluatedAt: new Date(), evaluations: [], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
    { id: 'sub1_bad', teamId: 'team_1', roundId: 'r1', round: { roundNumber: 1, name: 'MCQ Arena' }, questionId: null, question: null, language: 'json', sourceCode: '{malformed-json', submissionStatus: 'EVALUATED', score: 0, attemptNumber: 1, isTestRun: false, isArchived: true, excludeFromHistory: false, archivedAt: new Date(), submittedAt: new Date(), evaluatedAt: new Date(), evaluations: [], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
    { id: 'sub2_excl', teamId: 'team_1', roundId: 'r2', round: { roundNumber: 2, name: 'Bug Hunt Arena' }, questionId: 'q_r2', question: null, language: 'python', sourceCode: 'print("excluded")', submissionStatus: 'WRONG_ANSWER', score: 10, attemptNumber: 1, isTestRun: false, isArchived: true, excludeFromHistory: true, archivedAt: new Date(), submittedAt: new Date(), evaluatedAt: new Date(), evaluations: [{ totalScore: 10, feedback: 'Excluded attempt grade', evaluatedAt: new Date(), evaluator: { fullName: 'Admin' } }], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
    { id: 'sub1', teamId: 'team_1', roundId: 'r1', round: { roundNumber: 1, name: 'MCQ Arena' }, questionId: null, question: null, language: 'json', sourceCode: '[{"questionId":"q1","selectedOption":0}]', testCaseResults: { totalQuestions: 15, answeredCount: 15, correctCount: 13, autoSubmit: false }, submissionStatus: 'EVALUATED', score: 26, attemptNumber: 2, isTestRun: false, isArchived: false, excludeFromHistory: false, submittedAt: new Date(), evaluatedAt: new Date(), evaluations: [], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
    { id: 'sub2', teamId: 'team_1', roundId: 'r2', round: { roundNumber: 2, name: 'Bug Hunt Arena' }, questionId: 'q_r2', question: { id: 'q_r2', title: 'Bug Hunt: Campus Event Budget Analyzer' }, language: 'python', sourceCode: longCode, submissionStatus: 'ACCEPTED', score: 80, attemptNumber: 2, isTestRun: false, isArchived: false, excludeFromHistory: false, submittedAt: new Date(), evaluatedAt: new Date(), testCaseResults: [{ caseIndex: 1, isHidden: false, stdin: '90 30 90', expectedOutput: 'Total: 210', actualOutput: 'Total: 210', status: 'ACCEPTED', passed: true }], evaluations: [{ totalScore: 80, feedback: 'Clean repair', evaluatedAt: new Date(), evaluator: { fullName: 'Admin' }, criteriaScores: { bugIdentification: 20, testCorrectness: 50, edgeCases: 0, codeQuality: 10 } }], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
    { id: 'sub3', teamId: 'team_1', roundId: 'r3', round: { roundNumber: 3, name: 'Final Coding' }, questionId: 'q_r3', question: { id: 'q_r3', title: 'Top 5 Teams', caseNumber: 3, orderNumber: 6, marks: 1 }, language: 'python', sourceCode: '# Selected Option: B', submissionStatus: 'ACCEPTED', score: 1, attemptNumber: 1, isTestRun: false, isArchived: false, excludeFromHistory: false, submittedAt: new Date(), evaluatedAt: new Date(), testCaseResults: [{ caseIndex: 1, isHidden: true, status: 'RECORDED', passed: true }], evaluations: [], team: { id: 'team_1', teamName: 'Code Architects', teamCode: 'IGN-T01', institution: 'MIT' } },
  ];

  const sampleTeam = {
    id: 'team_1',
    teamCode: 'IGN-T01',
    teamName: 'Code Architects',
    institution: 'MIT College',
    status: 'ACTIVE',
    participants: [{ id: 'p1', fullName: 'Alice', email: 'alice@example.edu', studentId: 'S01', isActive: true }],
    roundProgress: [
      { round: { roundNumber: 1, name: 'MCQ Arena', maximumMarks: 30 }, eligibilityStatus: 'ELIGIBLE', participationStatus: 'SUBMITTED', score: 26, attemptNumber: 2, lastRestartedAt: new Date(), submittedAt: new Date(), evaluatedAt: new Date() },
      { round: { roundNumber: 2, name: 'Bug Hunt Arena', maximumMarks: 100 }, eligibilityStatus: 'ELIGIBLE', participationStatus: 'SUBMITTED', lockedLanguage: 'python', score: 80, attemptNumber: 2, lastRestartedAt: new Date(), submittedAt: new Date(), evaluatedAt: new Date(), scoreBreakdown: { bugIdentification: 20, testCorrectness: 50, edgeCases: 0, codeQuality: 10 } },
      { round: { roundNumber: 3, name: 'Final Coding', maximumMarks: 6 }, eligibilityStatus: 'ELIGIBLE', participationStatus: 'SUBMITTED', score: 5, attemptNumber: 1, submittedAt: new Date(), evaluatedAt: new Date() },
    ],
    submissions: submissionsStore,
    mcqAnswers: [{ question: { id: 'q1', orderNumber: 1, title: 'Sample MCQ', options: ['A', 'B', 'C', 'D'], correctOption: 0, marks: 2, round: { roundNumber: 1 } }, selectedOption: 0 }],
    bugReports: [{ bugKey: 'BUG_TOTAL_EXPENSE', lineNumber: 9, selectedText: 'total = venue + catering', question: { id: 'q_r2', title: 'Bug Hunt: Campus Event Budget Analyzer' } }],
  };

  const mockPrisma = {
    team: {
      findUnique: async ({ where }) =>
        where.id === 'team_1'
          ? sampleTeam
          : where.id === 'team_incomplete'
          ? { ...sampleTeam, id: 'team_incomplete', teamCode: 'IGN-T02', roundProgress: [], submissions: [], mcqAnswers: [], bugReports: [] }
          : null,
    },
    competitionRound: {
      findMany: async () => [
        { roundNumber: 1, name: 'MCQ Arena', maximumMarks: 30 },
        { roundNumber: 2, name: 'Bug Hunt Arena', maximumMarks: 100 },
        { roundNumber: 3, name: 'Final Coding', maximumMarks: 6 },
      ],
    },
    submission: {
      findMany: async ({ where }) =>
        submissionsStore.filter((s) => {
          if (where.isTestRun !== undefined && s.isTestRun !== where.isTestRun) return false;
          if (where.isArchived !== undefined && s.isArchived !== where.isArchived) return false;
          if (where.excludeFromHistory !== undefined && s.excludeFromHistory !== where.excludeFromHistory) return false;
          return true;
        }),
    },
    activityLog: { findMany: async () => [{ action: 'GLOBAL_ROUND_RESTART', description: 'Admin restarted Round 2', createdAt: new Date() }] },
    proctoringAuditLog: { findMany: async () => [{ action: 'UNLOCK', previousState: 'LOCKED_PENDING_REVIEW', newState: 'ACTIVE', reason: 'Verified', createdAt: new Date() }] },
  };

  const pdfService = new SubmissionPdfService(mockPrisma);
  const res1 = await pdfService.generateTeamSubmissionReport('team_1');
  assert.equal(res1.filename, 'IGNITRON_2K26_Team_IGN-T01_Submission_Report.pdf');
  assert.ok(Buffer.isBuffer(res1.buffer) && res1.buffer.length > 2000);
  assert.ok(res1.buffer.subarray(0, 5).toString('utf8').startsWith('%PDF-'));

  const res2 = await pdfService.generateTeamSubmissionReport('team_incomplete');
  assert.ok(res2.buffer.subarray(0, 5).toString('utf8').startsWith('%PDF-'));
  await assert.rejects(() => pdfService.generateTeamSubmissionReport('missing'), /Team not found/);

  // Verify EvaluationService historyMode & excludeFromHistory consistency
  const evalService = new EvaluationService(mockPrisma);
  const activeSubs = await evalService.listSubmissions({ historyMode: 'ACTIVE' });
  assert.equal(activeSubs.length, 3);
  assert.ok(activeSubs.every((s) => ['sub1', 'sub2', 'sub3'].includes(s.id)));

  const historySubs = await evalService.listSubmissions({ historyMode: 'HISTORY' });
  assert.equal(historySubs.length, 2);
  assert.ok(historySubs.every((s) => s.id !== 'sub2_excl'), 'Option 2 excluded attempt must stay hidden in normal HISTORY mode');

  const auditSubs = await evalService.listSubmissions({ historyMode: 'AUDIT' });
  assert.equal(auditSubs.length, 6);
  assert.ok(auditSubs.some((s) => s.id === 'sub2_excl'), 'AUDIT mode must still retain immutable access to Option 2 records');

  console.log('✓ PDF Export & excludeFromHistory consistency tests passed (ACTIVE/HISTORY/AUDIT modes, malformed JSON, pagination)');
}

async function testRound3PreservationOnRound2Restart() {
  const rounds = [
    { id: 'round_2', roundNumber: 2, name: 'Bug Hunt Arena', durationMinutes: 40, status: 'COMPLETED', isLeaderboardPublished: true, leaderboardPublishedAt: new Date('2026-12-01T10:00:00Z') },
    { id: 'round_3', roundNumber: 3, name: 'Final Coding', durationMinutes: 60, status: 'COMPLETED', isLeaderboardPublished: true, leaderboardPublishedAt: new Date('2026-12-01T12:00:00Z') },
  ];
  const roundProgress = [
    { id: 'trp_r2', teamId: 't1', roundId: 'round_2', eligibilityStatus: 'ELIGIBLE', participationStatus: 'SUBMITTED', lockedLanguage: 'python', score: 80, scoreBreakdown: { bugIdentification: 20 }, startedAt: new Date('2026-12-01T09:00:00Z'), submittedAt: new Date('2026-12-01T09:40:00Z'), evaluatedAt: new Date('2026-12-01T09:45:00Z'), attemptNumber: 1, lastRestartedAt: null },
    { id: 'trp_r3', teamId: 't1', roundId: 'round_3', eligibilityStatus: 'ELIGIBLE', participationStatus: 'SUBMITTED', lockedLanguage: 'python', score: 5, scoreBreakdown: { totalScore: 5 }, startedAt: new Date('2026-12-01T11:00:00Z'), submittedAt: new Date('2026-12-01T11:50:00Z'), evaluatedAt: new Date('2026-12-01T11:55:00Z'), attemptNumber: 1, lastRestartedAt: null },
  ];
  const submissions = [
    { id: 'sub_r2', teamId: 't1', roundId: 'round_2', questionId: 'q_r2', sourceCode: 'print("r2")', score: 80, submissionStatus: 'ACCEPTED', isTestRun: false, isArchived: false, excludeFromHistory: false, attemptNumber: 1, finalSubmissionKey: 't1:round_2:ROUND', submittedAt: new Date('2026-12-01T09:40:00Z'), evaluatedAt: new Date('2026-12-01T09:45:00Z') },
    { id: 'sub_r3', teamId: 't1', roundId: 'round_3', questionId: 'q_r3_1', sourceCode: '# Selected Option: B', score: 5, submissionStatus: 'ACCEPTED', isTestRun: false, isArchived: false, excludeFromHistory: false, attemptNumber: 1, finalSubmissionKey: 't1:round_3:q_r3_1', submittedAt: new Date('2026-12-01T11:50:00Z'), evaluatedAt: new Date('2026-12-01T11:55:00Z') },
  ];
  const evaluations = [
    { id: 'eval_r3', submissionId: 'sub_r3', evaluatorId: 'admin_0', teamId: 't1', roundNumber: 3, totalScore: 5, feedback: 'Verified R3', evaluatedAt: new Date('2026-12-01T11:55:00Z') },
  ];
  const mcqAnswers = [
    { id: 'mcq_r3', teamId: 't1', questionId: 'q_r3_1', roundId: 'round_3', selectedOption: 1 },
  ];
  const bugReports = [
    { id: 'br_r2', teamId: 't1', questionId: 'q_r2', roundId: 'round_2', bugKey: 'BUG_TOTAL_EXPENSE' },
  ];
  const workspaceDrafts = [
    { id: 'wd_r2', teamId: 't1', roundId: 'round_2', caseNumber: 1, sourceCode: 'draft_r2' },
    { id: 'wd_r3', teamId: 't1', roundId: 'round_3', caseNumber: 1, sourceCode: 'draft_r3' },
  ];

  // Snapshot all Round 3 data BEFORE Round 2 restart
  const r3BeforeSnapshot = JSON.stringify({
    round: rounds.find((r) => r.roundNumber === 3),
    progress: roundProgress.filter((p) => p.roundId === 'round_3'),
    submissions: submissions.filter((s) => s.roundId === 'round_3'),
    evaluations,
    mcqAnswers,
    workspaceDrafts: workspaceDrafts.filter((d) => d.roundId === 'round_3'),
  });

  let stateObj = { id: 'global', status: 'COMPLETED', isPaused: false, currentRoundNumber: 3, remainingDurationSeconds: 0 };

  const mockTx = {
    $queryRaw: async () => [],
    competitionState: {
      findUnique: async () => stateObj,
      update: async ({ data }) => { stateObj = { ...stateObj, ...data }; return stateObj; },
    },
    competitionRound: {
      findUnique: async ({ where }) => rounds.find((r) => r.roundNumber === where.roundNumber),
      update: async ({ where, data }) => {
        const r = rounds.find((x) => (where.id ? x.id === where.id : x.roundNumber === where.roundNumber));
        Object.assign(r, data);
        return r;
      },
    },
    team: { findMany: async () => [] },
    teamRoundProgress: {
      createMany: async () => ({ count: 0 }),
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const p of roundProgress) {
          if (p.roundId === where.roundId && p.eligibilityStatus === where.eligibilityStatus) {
            p.participationStatus = data.participationStatus;
            p.lockedLanguage = data.lockedLanguage;
            p.score = data.score;
            p.scoreBreakdown = data.scoreBreakdown;
            p.startedAt = data.startedAt;
            p.submittedAt = data.submittedAt;
            p.evaluatedAt = data.evaluatedAt;
            p.attemptNumber += data.attemptNumber.increment;
            p.lastRestartedAt = data.lastRestartedAt;
            count++;
          }
        }
        return { count };
      },
    },
    submission: {
      findMany: async ({ where }) => submissions.filter((s) => s.roundId === where.roundId && s.isArchived === where.isArchived),
      update: async ({ where, data }) => {
        const s = submissions.find((x) => x.id === where.id);
        Object.assign(s, data);
        return s;
      },
    },
    teamMcqAnswer: {
      deleteMany: async ({ where }) => {
        for (let i = mcqAnswers.length - 1; i >= 0; i--) {
          if (mcqAnswers[i].roundId === where.question.roundId) mcqAnswers.splice(i, 1);
        }
        return { count: 0 };
      },
    },
    teamBugReport: {
      deleteMany: async ({ where }) => {
        let count = 0;
        for (let i = bugReports.length - 1; i >= 0; i--) {
          if (bugReports[i].roundId === where.question.roundId) { bugReports.splice(i, 1); count++; }
        }
        return { count };
      },
    },
    workspaceDraft: {
      deleteMany: async ({ where }) => {
        let count = 0;
        for (let i = workspaceDrafts.length - 1; i >= 0; i--) {
          if (workspaceDrafts[i].roundId === where.roundId) { workspaceDrafts.splice(i, 1); count++; }
        }
        return { count };
      },
    },
    announcement: { create: async () => ({ id: 'ann1' }) },
    activityLog: { create: async ({ data }) => data },
  };

  const mockPrisma = {
    competitionState: mockTx.competitionState,
    competitionRound: mockTx.competitionRound,
    $transaction: async (fn) => fn(mockTx),
  };

  const compService = new CompetitionService(mockPrisma);

  // Test Option 1 (PRESERVE_HISTORY)
  await compService.executeRoundControl({ action: 'RESTART_ROUND', roundNumber: 2, archiveMode: 'PRESERVE_HISTORY' }, 'admin_1');
  assert.equal(submissions.find((s) => s.id === 'sub_r2').isArchived, true);
  assert.equal(submissions.find((s) => s.id === 'sub_r2').excludeFromHistory, false);
  assert.equal(roundProgress.find((p) => p.roundId === 'round_2').attemptNumber, 2);

  // Add a fresh Attempt #2 Round 2 submission, then restart Round 2 again with Option 2 (EXCLUDE_FROM_HISTORY)
  rounds[0].status = 'COMPLETED';
  submissions.push({ id: 'sub_r2_a2', teamId: 't1', roundId: 'round_2', questionId: 'q_r2', sourceCode: 'print("r2 a2")', score: 60, submissionStatus: 'ACCEPTED', isTestRun: false, isArchived: false, excludeFromHistory: false, attemptNumber: 2, finalSubmissionKey: 't1:round_2:ROUND' });
  await compService.executeRoundControl({ action: 'RESTART_ROUND', roundNumber: 2, archiveMode: 'EXCLUDE_FROM_HISTORY' }, 'admin_1');

  assert.equal(submissions.find((s) => s.id === 'sub_r2_a2').isArchived, true);
  assert.equal(submissions.find((s) => s.id === 'sub_r2_a2').excludeFromHistory, true);
  assert.equal(roundProgress.find((p) => p.roundId === 'round_2').attemptNumber, 3);

  // Assert EVERY Round 3 record is byte-for-byte identical after BOTH restarts!
  const r3AfterSnapshot = JSON.stringify({
    round: rounds.find((r) => r.roundNumber === 3),
    progress: roundProgress.filter((p) => p.roundId === 'round_3'),
    submissions: submissions.filter((s) => s.roundId === 'round_3'),
    evaluations,
    mcqAnswers,
    workspaceDrafts: workspaceDrafts.filter((d) => d.roundId === 'round_3'),
  });
  assert.equal(r3AfterSnapshot, r3BeforeSnapshot, 'All Round 3 records must remain completely unchanged after Round 2 restarts');

  // Verify existing RESUME_ROUND still works when paused
  stateObj = { id: 'global', status: 'ROUND_2_ACTIVE', isPaused: true, currentRoundNumber: 2, remainingDurationSeconds: 900 };
  const resumeRes = await compService.executeRoundControl({ action: 'RESUME_ROUND' }, 'admin_1');
  assert.ok(resumeRes.message.includes('resumed'));
  assert.equal(stateObj.isPaused, false);

  console.log('✓ Stateful Round 3 preservation & completed-round Option 1/Option 2 tests passed (RESUME_ROUND preserved)');
}

async function testProctoringUnlockConditions() {
  const sessions = [
    { id: 'sess_p1', teamId: 't1', participantId: 'p1', status: 'ACTIVE', lockStatus: 'LOCKED_PENDING_REVIEW', lockReason: 'Tab switch', lockedAt: new Date(), warningCount: 1 },
    { id: 'sess_p2', teamId: 't1', participantId: 'p2', status: 'ACTIVE', lockStatus: 'LOCKED_PENDING_REVIEW', lockReason: 'Other teammate lock', lockedAt: new Date(), warningCount: 1 },
  ];
  let teamStatus = 'ACTIVE';
  let roundDisq = null;
  let incidentReviewStatus = 'PENDING';
  let auditCreated = 0;

  const mockPrisma = {
    team: {
      findUnique: async () => ({ id: 't1', teamCode: 'T1', teamName: 'Alpha', status: teamStatus }),
      findMany: async () => [{ id: 't1', teamCode: 'T1', teamName: 'Alpha', status: teamStatus }],
    },
    teamSession: {
      findFirst: async ({ where }) => sessions.find((s) => (!where.participantId || s.participantId === where.participantId)),
      findMany: async () => sessions,
      updateMany: async ({ where, data }) => {
        let count = 0;
        for (const s of sessions) {
          if (s.teamId === where.teamId && (!where.participantId || s.participantId === where.participantId)) {
            Object.assign(s, data);
            count++;
          }
        }
        return { count };
      },
    },
    teamRoundProgress: {
      findFirst: async () => roundDisq,
      findMany: async () => (roundDisq ? [{ teamId: 't1' }] : []),
    },
    proctoringIncident: {
      count: async () => (incidentReviewStatus === 'PENDING' ? 1 : 0),
      updateMany: async ({ data }) => { incidentReviewStatus = data.reviewStatus; return { count: 1 }; },
      findMany: async ({ where }) =>
        where.isArchived === false
          ? []
          : [{ id: 'inc_1', teamId: 't1', participantId: 'p1', roundNumber: 2, eventType: 'TAB_SWITCH', lockStatusAtEvent: 'LOCKED_PENDING_REVIEW', reviewStatus: 'UNLOCKED', createdAt: new Date() }],
    },
    proctoringAuditLog: { create: async ({ data }) => { auditCreated++; return { id: `aud_${auditCreated}`, ...data, createdAt: new Date() }; } },
    activityLog: { create: async () => ({}) },
    participant: { findMany: async () => [{ id: 'p1', fullName: 'Alice', email: 'a@b.c' }] },
  };

  const proctoringService = new ProctoringService(mockPrisma);
  const admin = { id: 'adm_1', email: 'admin@test.edu', fullName: 'Admin', type: 'ADMIN' };

  // 1. Legitimate ACTIVE team participant p1 can be unlocked; teammate p2 remains locked
  const unlockRes = await proctoringService.performAdminAction(admin, { teamId: 't1', participantId: 'p1', action: 'UNLOCK' });
  assert.equal(unlockRes.lockStatus, 'ACTIVE');
  assert.equal(sessions[0].lockStatus, 'ACTIVE');
  assert.equal(sessions[1].lockStatus, 'LOCKED_PENDING_REVIEW', 'Unlocking p1 must never alter p2');

  // 2. Duplicate unlock is idempotent without audit spam
  const dupRes = await proctoringService.performAdminAction(admin, { teamId: 't1', participantId: 'p1', action: 'UNLOCK' });
  assert.equal(dupRes.lockStatus, 'ACTIVE');
  assert.equal(auditCreated, 1);

  // 3. WITHDRAWN team cannot be unlocked
  teamStatus = 'WITHDRAWN';
  await assert.rejects(
    () => proctoringService.performAdminAction(admin, { teamId: 't1', participantId: 'p2', action: 'UNLOCK' }),
    /team status is WITHDRAWN/,
  );

  // 4. Competition-level DISQUALIFIED team cannot be unlocked
  teamStatus = 'DISQUALIFIED';
  await assert.rejects(
    () => proctoringService.performAdminAction(admin, { teamId: 't1', participantId: 'p2', action: 'UNLOCK' }),
    /Cannot unlock a disqualified team/,
  );

  // 5. Round-level DISQUALIFIED team cannot be unlocked even if team.status is ACTIVE
  teamStatus = 'ACTIVE';
  roundDisq = { id: 'trp_disq' };
  await assert.rejects(
    () => proctoringService.performAdminAction(admin, { teamId: 't1', participantId: 'p2', action: 'UNLOCK' }),
    /Cannot unlock a disqualified team/,
  );

  // 6. Archive toggle checks
  assert.equal((await proctoringService.listAdminIncidents({ includeArchived: false })).length, 0);
  assert.equal((await proctoringService.listAdminIncidents({ includeArchived: true })).length, 1);

  console.log('✓ Anti-Cheat UNLOCK condition tests passed (ACTIVE, teammate isolation, WITHDRAWN, competition DISQUALIFIED, round DISQUALIFIED)');
}

(async () => {
  await testPdfAndHistoryModes();
  await testRound3PreservationOnRound2Restart();
  await testProctoringUnlockConditions();
  console.log('\nAll verification tests passed.');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
