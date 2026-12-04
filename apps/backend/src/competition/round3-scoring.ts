/**
 * Authoritative Round 3 Grading Configuration & Single Source of Truth
 *
 * Official Allocation (100 Marks Total):
 * - Case 1 (Participant Performance Analysis): 20 Marks (Q1: 10, Q2: 10)
 * - Case 2 (Data Cleaning and Submission Analysis): 25 Marks (Q3: 12, Q4: 13)
 * - Case 3 (Event Intelligence and Team Ranking): 55 Marks (Q5: 25, Q6: 30)
 */

export const ROUND3_RUBRIC_VERSION = '20-25-55' as const;

export const ROUND3_CASE_MAX_MARKS: Record<1 | 2 | 3, number> = {
  1: 20,
  2: 25,
  3: 55,
};

export const ROUND3_CASE_TITLES: Record<1 | 2 | 3, string> = {
  1: 'Participant Performance Analysis',
  2: 'Data Cleaning and Submission Analysis',
  3: 'Event Intelligence and Team Ranking',
};

export const ROUND3_QUESTION_MAX_MARKS: Record<number, number> = {
  1: 10,
  2: 10,
  3: 12,
  4: 13,
  5: 25,
  6: 30,
};

export const ROUND3_QUESTION_CASE_MAP: Record<number, 1 | 2 | 3> = {
  1: 1,
  2: 1,
  3: 2,
  4: 2,
  5: 3,
  6: 3,
};

export function clampScore(val: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.min(max, Math.max(0, val)) * 100) / 100;
}

export interface Round3SubmissionLike {
  questionId?: string | null;
  score?: any;
  submissionStatus?: string | null;
  isArchived?: boolean;
  isTestRun?: boolean;
  question?: {
    orderNumber?: number | null;
    caseNumber?: number | null;
    marks?: any;
  } | null;
}

export interface Round3AuthoritativeSummary {
  rubricVersion: string;
  needsReview: boolean;
  case1Score: number | null;
  case2Score: number | null;
  case3Score: number | null;
  totalScore: number;
  maxScore: 100;
  isDraft: boolean;
  questionScores: Record<string, number>;
}

/**
 * Single source of truth for computing a team's Round 3 score under the official 20-25-55 rubric.
 * Preserves historical 20-25-55 evaluations as authoritative, flags interim 30-30-40 or legacy-6
 * records for manual review without rescaling, and never double-counts question marks.
 */
export function computeRound3Summary(
  activeSubmissions: Round3SubmissionLike[],
  existingBreakdown?: Record<string, any> | null,
  persistedOfficialScore?: number | null,
): Round3AuthoritativeSummary {
  const breakdown = (existingBreakdown && typeof existingBreakdown === 'object' ? existingBreakdown : {}) as Record<string, any>;
  const validSubs = activeSubmissions.filter((s) => !s.isArchived && !s.isTestRun);

  // Build per-question scores from active submissions (latest/single active submission per question)
  const questionScores: Record<string, number> = {};
  const autoCaseTotals: Record<1 | 2 | 3, number> = { 1: 0, 2: 0, 3: 0 };
  const hasCaseSub: Record<1 | 2 | 3, boolean> = { 1: false, 2: false, 3: false };

  for (const sub of validSubs) {
    const orderNum = sub.question?.orderNumber ?? null;
    const caseNum = (sub.question?.caseNumber ?? (orderNum ? ROUND3_QUESTION_CASE_MAP[orderNum] : 1)) as 1 | 2 | 3;
    if (![1, 2, 3].includes(caseNum)) continue;
    hasCaseSub[caseNum] = true;

    const qMax = orderNum && ROUND3_QUESTION_MAX_MARKS[orderNum]
      ? ROUND3_QUESTION_MAX_MARKS[orderNum]
      : Number(sub.question?.marks || 0);
    const rawSubScore = sub.score !== null && sub.score !== undefined ? Number(sub.score) : 0;
    const clampedQ = clampScore(rawSubScore, qMax || ROUND3_CASE_MAX_MARKS[caseNum]);

    if (orderNum) {
      questionScores[`q${orderNum}`] = clampedQ;
    }
    autoCaseTotals[caseNum] = clampScore(autoCaseTotals[caseNum] + clampedQ, ROUND3_CASE_MAX_MARKS[caseNum]);
  }

  // Flag interim 30-30-40 evaluations for manual admin review without rescaling
  if (breakdown.rubricVersion === '30-30-40' || breakdown.rubricVersion === 'interim-30-30-40') {
    const c1 = breakdown.case1Score !== undefined ? Number(breakdown.case1Score) : null;
    const c2 = breakdown.case2Score !== undefined ? Number(breakdown.case2Score) : null;
    const c3 = breakdown.case3Score !== undefined ? Number(breakdown.case3Score) : null;
    const officialTotal = persistedOfficialScore !== null && persistedOfficialScore !== undefined
      ? Number(persistedOfficialScore)
      : Number(breakdown.totalScore ?? ((c1 ?? 0) + (c2 ?? 0) + (c3 ?? 0)));
    return {
      rubricVersion: 'interim-30-30-40',
      needsReview: true,
      case1Score: c1,
      case2Score: c2,
      case3Score: c3,
      totalScore: officialTotal,
      maxScore: 100,
      isDraft: Boolean(breakdown.isDraft),
      questionScores: breakdown.questionScores || questionScores,
    };
  }

  // Preserve valid historical 20-25-55 evaluations (created before rubricVersion field existed)
  const isHistorical202555 = Boolean(
    breakdown.rubricVersion !== ROUND3_RUBRIC_VERSION &&
    (breakdown.case1Criteria || breakdown.case2Criteria || breakdown.case3Criteria || breakdown.codeQualityCriteria || breakdown.caseScores),
  );
  if (isHistorical202555) {
    const c1 = breakdown.case1Score !== undefined ? Number(breakdown.case1Score) : null;
    const c2 = breakdown.case2Score !== undefined ? Number(breakdown.case2Score) : null;
    const c3 = breakdown.case3Score !== undefined ? Number(breakdown.case3Score) : null;
    const officialTotal = persistedOfficialScore !== null && persistedOfficialScore !== undefined
      ? Number(persistedOfficialScore)
      : Number(breakdown.totalScore ?? ((c1 ?? 0) + (c2 ?? 0) + (c3 ?? 0)));
    return {
      rubricVersion: ROUND3_RUBRIC_VERSION,
      needsReview: false,
      case1Score: c1,
      case2Score: c2,
      case3Score: c3,
      totalScore: officialTotal,
      maxScore: 100,
      isDraft: false,
      questionScores: breakdown.questionScores || questionScores,
    };
  }

  // Preserve legacy 6-mark automated records for admin review without rescaling
  const qValues = Object.values(breakdown.questionScores || {}).map((v) => Number(v));
  const isLegacy6 = Boolean(
    breakdown.rubricVersion === 'legacy-6' ||
    (breakdown.rubricVersion !== ROUND3_RUBRIC_VERSION &&
      qValues.length > 0 &&
      qValues.every((v) => v <= 1) &&
      Number(breakdown.totalScore ?? 0) <= 6 &&
      validSubs.every((s) => Number(s.score ?? 0) <= 1)),
  );
  if (isLegacy6) {
    const c1 = breakdown.case1Score !== undefined ? Number(breakdown.case1Score) : null;
    const c2 = breakdown.case2Score !== undefined ? Number(breakdown.case2Score) : null;
    const c3 = breakdown.case3Score !== undefined ? Number(breakdown.case3Score) : null;
    const officialTotal = persistedOfficialScore !== null && persistedOfficialScore !== undefined
      ? Number(persistedOfficialScore)
      : Number(breakdown.totalScore ?? ((c1 ?? 0) + (c2 ?? 0) + (c3 ?? 0)));
    return {
      rubricVersion: 'legacy-6',
      needsReview: true,
      case1Score: c1,
      case2Score: c2,
      case3Score: c3,
      totalScore: officialTotal,
      maxScore: 100,
      isDraft: false,
      questionScores: breakdown.questionScores || questionScores,
    };
  }

  const isNewRubric = breakdown.rubricVersion === ROUND3_RUBRIC_VERSION;
  const adminCases = isNewRubric && breakdown.adminCaseScores && typeof breakdown.adminCaseScores === 'object'
    ? (breakdown.adminCaseScores as Record<string, number | null | undefined>)
    : null;
  const isDraft = Boolean(isNewRubric && breakdown.isDraft);

  // If finalized under 20-25-55 by admin, admin case scores are authoritative; drafts NEVER alter official scores
  const useAdminScores = Boolean(adminCases && !isDraft);

  const resolveCaseScore = (c: 1 | 2 | 3): number | null => {
    if (useAdminScores && adminCases && adminCases[`case${c}`] !== undefined && adminCases[`case${c}`] !== null) {
      return clampScore(Number(adminCases[`case${c}`]), ROUND3_CASE_MAX_MARKS[c]);
    }
    if (hasCaseSub[c]) {
      return clampScore(autoCaseTotals[c], ROUND3_CASE_MAX_MARKS[c]);
    }
    return null;
  };

  const case1Score = resolveCaseScore(1);
  const case2Score = resolveCaseScore(2);
  const case3Score = resolveCaseScore(3);

  const totalScore = clampScore(
    (case1Score ?? 0) + (case2Score ?? 0) + (case3Score ?? 0),
    100,
  );

  return {
    rubricVersion: ROUND3_RUBRIC_VERSION,
    needsReview: false,
    case1Score,
    case2Score,
    case3Score,
    totalScore,
    maxScore: 100,
    isDraft,
    questionScores,
  };
}
