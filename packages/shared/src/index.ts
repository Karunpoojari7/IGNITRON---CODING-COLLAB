/**
 * IGNITRON 2K26 — CODE RELAY
 * Shared Definitions & Types
 */

export const APPLICATION_METADATA = {
  name: 'IGNITRON 2K26',
  subtitle: 'CODE RELAY',
  version: '1.0.0-phase04',
  author: 'IGNITRON Technical Committee',
} as const;

export const SESSION_CONFIG = {
  COOKIE_NAME: 'ignitron_session',
  HEARTBEAT_INTERVAL_MS: 30000, // 30 seconds
  SESSION_TIMEOUT_MINUTES: 15,
  MAX_PASSWORD_LENGTH: 128,
  MIN_PASSWORD_LENGTH: 8,
} as const;

export const OFFICIAL_ROUNDS_CONFIG = [
  {
    roundNumber: 1,
    name: 'MCQ Arena',
    description:
      'Fast-paced algorithmic multiple-choice questions assessing core computer science, discrete math, and runtime complexity fundamentals.',
    durationMinutes: 30,
    maximumMarks: 30,
  },
  {
    roundNumber: 2,
    name: 'Bug Hunt Arena',
    description:
      'Code debugging and error isolation challenges across flawed real-world multi-language codebases.',
    durationMinutes: 40,
    maximumMarks: 100,
  },
  {
    roundNumber: 3,
    name: 'Final Coding',
    description:
      'Complex multi-stage team code relay programming challenge against timed rigorous test suites.',
    durationMinutes: 60,
    maximumMarks: 100,
  },
] as const;

// ------------------------------------------------------------------------------
// COMMON API TYPES
// ------------------------------------------------------------------------------

export interface HealthResponse {
  status: 'ok' | 'degraded' | 'error';
  application: string;
  service: string;
  timestamp: string;
  uptimeSeconds?: number;
  environment?: string;
  version?: string;
  buildCommit?: string;
}

export interface ReadinessResponse {
  status: 'ready' | 'not_ready';
  application: string;
  service: string;
  timestamp: string;
  checks: {
    api: 'ok' | 'error';
    database: 'pending_phase_02' | 'connected' | 'disconnected';
  };
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: {
    statusCode: number;
    message: string;
    timestamp: string;
    path: string;
  };
}

// ------------------------------------------------------------------------------
// ENUMS & CONSTANTS
// ------------------------------------------------------------------------------

export type AdminRole = 'SUPER_ADMIN' | 'ORGANIZER' | 'JUDGE';

export type TeamStatus = 'ACTIVE' | 'DISQUALIFIED' | 'WITHDRAWN';

export type RoundStatus = 'UPCOMING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';

export type EligibilityStatus = 'PENDING' | 'ELIGIBLE' | 'INELIGIBLE';

export type ParticipationStatus =
  | 'NOT_STARTED'
  | 'IN_PROGRESS'
  | 'SUBMITTED'
  | 'DISQUALIFIED'
  | 'TIMED_OUT';

export type SubmissionStatus =
  | 'PENDING'
  | 'EVALUATING'
  | 'ACCEPTED'
  | 'WRONG_ANSWER'
  | 'TIME_LIMIT_EXCEEDED'
  | 'COMPILATION_ERROR'
  | 'RUNTIME_ERROR'
  | 'EVALUATED';

export type ActorType = 'SYSTEM' | 'ADMIN' | 'TEAM';

export type SessionStatus = 'ACTIVE' | 'ENDED' | 'EXPIRED' | 'REVOKED';

export type SessionTerminationReason =
  | 'USER_LOGOUT'
  | 'TIMEOUT'
  | 'ADMIN_REVOKED'
  | 'DISPLACED';

export type CompetitionStatus =
  | 'STANDBY'
  | 'ROUND_1_ACTIVE'
  | 'ROUND_1_EVALUATION'
  | 'ROUND_2_ACTIVE'
  | 'ROUND_2_EVALUATION'
  | 'ROUND_3_ACTIVE'
  | 'FINAL_EVALUATION'
  | 'COMPLETED';

// ------------------------------------------------------------------------------
// AUTHENTICATION & SESSIONS
// ------------------------------------------------------------------------------

export interface AdminJwtPayload {
  sub: string;
  email: string;
  fullName: string;
  role: AdminRole;
  type: 'ADMIN';
  iat?: number;
  exp?: number;
}

export interface TeamJwtPayload {
  sub: string; // Team ID
  teamCode: string;
  teamName: string;
  participantId: string;
  participantName: string;
  sessionId: string;
  type: 'TEAM';
  iat?: number;
  exp?: number;
}

export type JwtPayload = AdminJwtPayload | TeamJwtPayload;

export interface AuthAdminUser {
  id: string;
  type: 'ADMIN';
  email: string;
  fullName: string;
  role: AdminRole;
}

export interface AuthTeamUser {
  id: string;
  type: 'TEAM';
  teamCode: string;
  teamName: string;
  institution?: string | null;
  mustChangePassword: boolean;
  activeParticipant: {
    id: string;
    fullName: string;
    email: string;
    studentId?: string | null;
  };
  sessionId: string;
}

export type AuthUser = AuthAdminUser | AuthTeamUser;

export interface AdminLoginDto {
  email: string;
  password: string;
}

export interface TeamLoginDto {
  teamCode: string;
  password: string;
  participantId: string;
}

export interface ChangePasswordDto {
  currentPassword: string;
  newPassword: string;
}

export interface TeamParticipantOption {
  id: string;
  fullName: string;
  email?: string;
  studentId?: string | null;
}

export interface TeamLookupResponse {
  teamId: string;
  teamCode: string;
  teamName: string;
  participants: TeamParticipantOption[];
}

export interface TeamSessionInfo {
  id: string;
  teamId: string;
  participantId: string;
  participantName: string;
  status: SessionStatus;
  loginAt: string;
  lastActivityAt: string;
  ipAddress?: string | null;
  userAgent?: string | null;
}

// ------------------------------------------------------------------------------
// ADMIN & TEAM MANAGEMENT
// ------------------------------------------------------------------------------

export interface CreateParticipantInput {
  fullName: string;
  email: string;
  phone?: string;
  studentId?: string;
}

export interface CreateTeamDto {
  teamCode?: string; // Optional: auto-generated if omitted
  teamName: string;
  institution?: string;
  participants: [CreateParticipantInput, CreateParticipantInput];
}

export interface RegisterParticipantInput {
  fullName: string;
  email: string;
  phone?: string;
  studentId?: string;
}

export interface RegisterTeamDto {
  teamName: string;
  institution: string;
  password: string;
  participants: [RegisterParticipantInput, RegisterParticipantInput];
}

export interface RegisterTeamResponse {
  teamId: string;
  teamCode: string;
  teamName: string;
  institution: string;
  participants: {
    id: string;
    fullName: string;
    email: string;
    phone?: string | null;
    studentId?: string | null;
  }[];
}

export interface UpdateTeamDto {
  teamName?: string;
  institution?: string;
  isActive?: boolean;
  status?: TeamStatus;
  participants?: Array<{
    id?: string;
    fullName: string;
    email: string;
    phone?: string;
    studentId?: string;
  }>;
}

export interface ParticipantSummary {
  id: string;
  fullName: string;
  email: string;
  phone?: string | null;
  studentId?: string | null;
  isActive: boolean;
}

export interface TeamListItem {
  id: string;
  teamCode: string;
  teamName: string;
  institution?: string | null;
  isActive: boolean;
  isDemo?: boolean;
  status: TeamStatus;
  mustChangePassword: boolean;
  lastLoginAt?: string | null;
  createdAt: string;
  participants: ParticipantSummary[];
  activeSession?: {
    id: string;
    participantId: string;
    participantName: string;
    loginAt: string;
    lastActivityAt: string;
  } | null;
}

export interface TeamCredentials {
  teamId: string;
  teamCode: string;
  teamName: string;
  temporaryPassword: string;
  generatedAt: string;
}

export type BulkTeamActionType = 'ACTIVATE' | 'DEACTIVATE' | 'DELETE' | 'REVOKE_SESSIONS';

export interface BulkTeamActionDto {
  teamIds: string[];
  action: BulkTeamActionType;
}

export interface BulkTeamActionResult {
  success: boolean;
  action: BulkTeamActionType;
  affectedCount: number;
  message: string;
}

export interface RecentRegistrationItem {
  id: string;
  teamCode: string;
  teamName: string;
  institution?: string | null;
  createdAt: string;
  participants: Array<{ fullName: string; email: string }>;
}

export interface RecentLoginItem {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  participantName: string;
  loginAt: string;
  status: SessionStatus;
}

export interface DashboardStatsDto {
  totalTeams: number;
  activeTeams: number;
  inactiveTeams: number;
  totalParticipants: number;
  teamsWithActiveSessions: number;
  unparticipatedTeams: number;
  currentCompetitionStatus: CompetitionStatus;
  currentRoundNumber: number | null;
  recentRegistrations?: RecentRegistrationItem[];
  recentLogins?: RecentLoginItem[];
}

// ------------------------------------------------------------------------------
// CSV BULK IMPORT
// ------------------------------------------------------------------------------

export interface CsvColumnMapping {
  teamNameColumn: string;
  teamCodeColumn?: string;
  institutionColumn?: string;
  p1NameColumn: string;
  p1EmailColumn: string;
  p1PhoneColumn?: string;
  p1StudentIdColumn?: string;
  p2NameColumn: string;
  p2EmailColumn: string;
  p2PhoneColumn?: string;
  p2StudentIdColumn?: string;
}

export interface CsvRowValidation {
  rowIndex: number;
  rawRow: Record<string, string>;
  isValid: boolean;
  errors: string[];
  mappedData?: {
    teamCode: string;
    teamName: string;
    institution?: string;
    participant1: CreateParticipantInput;
    participant2: CreateParticipantInput;
  };
}

export interface CsvImportPreviewResponse {
  totalRows: number;
  validCount: number;
  invalidCount: number;
  duplicateCodesCount: number;
  duplicateEmailsCount: number;
  rows: CsvRowValidation[];
  headers: string[];
}

export interface CsvImportConfirmPayload {
  validRows: Array<{
    teamCode: string;
    teamName: string;
    institution?: string;
    participant1: CreateParticipantInput;
    participant2: CreateParticipantInput;
  }>;
}

export interface CsvImportConfirmResult {
  importedCount: number;
  generatedCredentials: TeamCredentials[];
  activityLogId: string;
}

// ------------------------------------------------------------------------------
// PHASE 04: GLOBAL COMPETITION CONTROL ENGINE & STATE MACHINE
// ------------------------------------------------------------------------------

export interface RoundSummaryDto {
  roundNumber: number;
  name: string;
  description: string;
  durationMinutes: number;
  maximumMarks: number;
  status: 'UPCOMING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';
  eligibleCount: number;
  participatingCount: number;
  completedCount: number;
  shortlistedCount: number;
  isShortlistFinalized: boolean;
}

export interface SynchronizedCountdownDto {
  active: boolean;
  roundNumber: number;
  startedAt: string;
  endsAt: string;
  remainingSeconds: number;
  durationSeconds: number;
}

export interface CompetitionStateDto {
  id: string;
  status: CompetitionStatus;
  currentRoundNumber: number | null;
  currentRoundName: string | null;
  isPaused: boolean;
  startedAt: string | null;
  deadlineAt: string | null;
  pausedAt: string | null;
  remainingDurationSeconds: number | null;
  totalDurationSeconds: number | null;
  serverTime: string;
  totalTeamsCount: number;
  eligibleTeamsCount: number;
  participatingTeamsCount: number;
  completedTeamsCount: number;
  validTransitions: string[];
  rounds?: RoundSummaryDto[];
  announcedRoundNumber?: number | null;
  announcedAt?: string | null;
  countdown?: SynchronizedCountdownDto | null;
}

export type RoundControlAction =
  | 'START_ROUND_1'
  | 'PAUSE_ROUND'
  | 'RESUME_ROUND'
  | 'END_ROUND'
  | 'ENTER_EVALUATION'
  | 'COMPLETE_EVALUATION'
  | 'START_ROUND_2'
  | 'START_ROUND_3'
  | 'COMPLETE_COMPETITION'
  | 'RESET_COMPETITION'
  | 'ANNOUNCE_ROUND'
  | 'START_COUNTDOWN'
  | 'CANCEL_COUNTDOWN'
  | 'RESTART_ROUND';

export interface RoundControlDto {
  action: RoundControlAction;
  notes?: string;
  resetType?: 'DEMO_ONLY' | 'FULL_RESET' | 'COMPLETE_RESET';
  archiveMode?: 'PRESERVE_HISTORY' | 'EXCLUDE_FROM_HISTORY';
  countdownDurationSeconds?: number;
  roundNumber?: number;
}

export interface UpdateRoundDurationDto {
  roundNumber: number;
  durationMinutes: number;
  confirmLiveAdjustment?: boolean;
}

export interface AnnounceUpcomingRoundDto {
  roundNumber: number;
}

export interface StartSynchronizedCountdownDto {
  roundNumber: number;
  durationSeconds?: number;
}

export interface ShortlistingTeamItem {
  teamId: string;
  teamCode: string;
  teamName: string;
  institution: string | null;
  isDemo: boolean;
  participants: Array<{ fullName: string; email: string }>;
  currentRoundEligibility: EligibilityStatus;
  nextRoundEligibility: EligibilityStatus;
  participationStatus: ParticipationStatus;
  score: number;
  rank?: number;
}

export interface ShortlistSubmissionDto {
  roundNumber: number; // e.g. 1 (qualifying for Round 2) or 2 (qualifying for Round 3)
  qualifiedTeamIds: string[];
  notes?: string;
}

export interface ShortlistSubmissionResult {
  roundNumber: number;
  totalProcessed: number;
  qualifiedCount: number;
  disqualifiedCount: number;
  activityLogId: string;
}

export interface TeamRoundHistoryItem {
  roundNumber: number;
  roundName: string;
  eligibilityStatus: EligibilityStatus;
  participationStatus: ParticipationStatus;
  score: number;
  startedAt: string | null;
  submittedAt: string | null;
  evaluatedAt: string | null;
}

export type ParticipantRoundStatus =
  | 'LOCKED'
  | 'AVAILABLE'
  | 'ACTIVE'
  | 'SUBMITTED'
  | 'COMPLETED'
  | 'NOT_QUALIFIED';

export interface CompetitionRoundCardItem {
  roundNumber: number;
  name: string;
  description: string;
  durationMinutes: number;
  maximumMarks: number;
  status: ParticipantRoundStatus | 'UPCOMING';
  teamEligibility: EligibilityStatus;
  participationStatus: ParticipationStatus;
  isCurrent: boolean;
  score?: number | null;
  isScorePublished?: boolean;
}

export interface TeamCompetitionStatusDto {
  teamId: string;
  teamCode: string;
  teamName: string;
  institution?: string | null;
  participants?: ParticipantSummary[];
  activeParticipant?: {
    id: string;
    fullName: string;
    email: string;
  } | null;
  competitionStatus: CompetitionStatus;
  currentRound: {
    roundNumber: number;
    name: string;
    description: string;
    durationMinutes: number;
    maximumMarks: number;
  } | null;
  eligibilityStatus: EligibilityStatus;
  participationStatus: ParticipationStatus;
  isEligible: boolean;
  deadlineAt: string | null;
  serverTime: string;
  isPaused: boolean;
  remainingDurationSeconds: number | null;
  roundHistory: TeamRoundHistoryItem[];
  roundCards?: CompetitionRoundCardItem[];
  qualificationAnnouncement?: TeamQualificationAnnouncement | null;
  winnerAnnouncement?: TeamWinnerAnnouncement | null;
}

export type ResultCelebrationType = 'QUALIFIED' | 'ELIMINATED' | 'GRAND_WINNER' | 'COMPLETED';

export interface TeamQualificationAnnouncement {
  id: string;
  type: 'QUALIFIED' | 'ELIMINATED';
  roundNumber: number;
  roundName: string;
  targetRoundNumber: number;
  targetRoundName: string;
  title: string;
  message: string;
  announcedAt: string;
}

export interface TeamWinnerAnnouncement {
  id: string;
  type: 'GRAND_WINNER' | 'COMPLETED';
  isWinner: boolean;
  winnerTeamName: string;
  winnerTeamCode: string;
  winnerScore: number;
  institution?: string | null;
  title: string;
  message: string;
  declaredAt: string;
}

export interface CompetitionActivityLogItem {
  id: string;
  actorType: ActorType;
  actorId: string | null;
  action: string;
  description: string;
  metadata?: any;
  createdAt: string;
}

// ------------------------------------------------------------------------------
// PHASE 05A: JUDGE0 CE & SECURE CODE EXECUTION
// ------------------------------------------------------------------------------

export const EXECUTION_LIMITS = {
  MAX_SOURCE_CODE_SIZE_BYTES: 64 * 1024, // 64 KB
  MAX_STDIN_SIZE_BYTES: 32 * 1024, // 32 KB
  DEFAULT_CPU_TIME_LIMIT_SECONDS: 2.0,
  MAX_CPU_TIME_LIMIT_SECONDS: 10.0,
  DEFAULT_WALL_TIME_LIMIT_SECONDS: 5.0,
  DEFAULT_MEMORY_LIMIT_KB: 128000, // 128 MB
  MAX_MEMORY_LIMIT_KB: 256000, // 256 MB
} as const;

export interface SupportedLanguageItem {
  id: number;
  key: 'c' | 'cpp' | 'java' | 'python' | 'javascript';
  name: string;
  version: string;
  extension: string;
  monacoLang: string;
}

export const OFFICIAL_JUDGE0_LANGUAGES: SupportedLanguageItem[] = [
  {
    id: 50,
    key: 'c',
    name: 'C (GCC 9.2.0)',
    version: '9.2.0',
    extension: 'c',
    monacoLang: 'c',
  },
  {
    id: 54,
    key: 'cpp',
    name: 'C++17 (GCC 9.2.0)',
    version: '9.2.0',
    extension: 'cpp',
    monacoLang: 'cpp',
  },
  {
    id: 62,
    key: 'java',
    name: 'Java (OpenJDK 13.0.1)',
    version: '13.0.1',
    extension: 'java',
    monacoLang: 'java',
  },
  {
    id: 71,
    key: 'python',
    name: 'Python 3 (3.8.1)',
    version: '3.8.1',
    extension: 'py',
    monacoLang: 'python',
  },
  {
    id: 63,
    key: 'javascript',
    name: 'JavaScript (Node.js 12.14.0)',
    version: '12.14.0',
    extension: 'js',
    monacoLang: 'javascript',
  },
];

export interface CodeExecutionRequestDto {
  languageKey?: 'c' | 'cpp' | 'java' | 'python' | 'javascript';
  languageId?: number;
  sourceCode: string;
  stdin?: string;
  isTestRun?: boolean;
}

export interface NormalizedExecutionStatus {
  id: number;
  description: string;
  isSuccess: boolean;
  isCompilationError: boolean;
  isRuntimeError: boolean;
  isTimeLimitExceeded: boolean;
  isMemoryLimitExceeded: boolean;
}

export interface CodeExecutionResultDto {
  submissionId?: string;
  token?: string;
  status: NormalizedExecutionStatus;
  stdout: string | null;
  stderr: string | null;
  compileOutput: string | null;
  executionTimeSeconds: number | null;
  memoryUsageKb: number | null;
  isTestRun: boolean;
  executedAt: string;
}

export interface Judge0SubmissionResponse {
  token: string;
  stdout: string | null;
  time: string | null;
  memory: number | null;
  stderr: string | null;
  token_id?: string;
  compile_output: string | null;
  message: string | null;
  status: {
    id: number;
    description: string;
  };
}

// ------------------------------------------------------------------------------
// SHARED TEAM WORKSPACE DRAFTS
// ------------------------------------------------------------------------------

export interface WorkspaceDraftDto {
  teamId: string;
  roundNumber: number;
  roundId: string;
  sourceCode: string;
  language: 'cpp' | 'java' | 'python' | 'javascript';
  version: number;
  lastEditedByParticipantId?: string | null;
  updatedAt: string;
  isStarterTemplate?: boolean;
}

export interface SaveWorkspaceDraftDto {
  sourceCode: string;
  language: 'cpp' | 'java' | 'python' | 'javascript';
  roundNumber?: number;
  expectedVersion?: number;
}

export const DEFAULT_STARTER_CODES: Record<string, string> = {
  cpp: `// IGNITRON 2K26 — Code Relay Contestant Workspace
// Challenge: C-301 Distributed Relay Cache Optimizer
#include <iostream>
#include <vector>
#include <algorithm>

using namespace std;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(NULL);

    int n, k;
    if (!(cin >> n >> k)) {
        cout << "RELAY_OPTIMIZED" << "\\n";
        return 0;
    }

    vector<long long> latencies(n);
    for (int i = 0; i < n; ++i) {
        cin >> latencies[i];
    }

    // Output optimal relay confirmation
    cout << "RELAY_OPTIMIZED (N=" << n << ", K=" << k << ")" << "\\n";

    return 0;
}`,
  python: `# IGNITRON 2K26 — Code Relay Contestant Workspace
# Challenge: C-301 Distributed Relay Cache Optimizer
import sys

def main():
    raw = sys.stdin.read().split()
    if not raw:
        print("RELAY_OPTIMIZED")
        return

    n, k = int(raw[0]), int(raw[1])
    latencies = [int(x) for x in raw[2:2+n]]

    # Output optimal relay confirmation
    print(f"RELAY_OPTIMIZED (N={n}, K={k})")

if __name__ == '__main__':
    main()`,
  java: `// IGNITRON 2K26 — Code Relay Contestant Workspace
// Challenge: C-301 Distributed Relay Cache Optimizer
import java.util.*;
import java.io.*;

public class Solution {
    public static void main(String[] args) throws IOException {
        BufferedReader br = new BufferedReader(new InputStreamReader(System.in));
        StringTokenizer st = new StringTokenizer(br.readLine() == null ? "" : br.readLine());
        if (!st.hasMoreTokens()) {
            System.out.println("RELAY_OPTIMIZED");
            return;
        }

        int n = Integer.parseInt(st.nextToken());
        int k = Integer.parseInt(st.nextToken());

        System.out.println("RELAY_OPTIMIZED (N=" + n + ", K=" + k + ")");
    }
}`,
  javascript: `// IGNITRON 2K26 — Code Relay Contestant Workspace
// Challenge: C-301 Distributed Relay Cache Optimizer
const fs = require('fs');

function main() {
    const input = fs.readFileSync(0, 'utf-8').trim().split(/\\s+/);
    if (!input || input.length < 2 || !input[0]) {
        console.log("RELAY_OPTIMIZED");
        return;
    }

    const n = parseInt(input[0], 10);
    const k = parseInt(input[1], 10);

    console.log(\`RELAY_OPTIMIZED (N=\${n}, K=\${k})\`);
}

main();`,
};

// ------------------------------------------------------------------------------
// ANNOUNCEMENTS
// ------------------------------------------------------------------------------

export type AnnouncementPriority = 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT';

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  priority: AnnouncementPriority;
  isPublished: boolean;
  publishedAt?: string | null;
  authorName?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreateAnnouncementDto {
  title: string;
  message: string;
  priority?: AnnouncementPriority;
  isPublished?: boolean;
}

export interface UpdateAnnouncementDto {
  title?: string;
  message?: string;
  priority?: AnnouncementPriority;
  isPublished?: boolean;
}

// ------------------------------------------------------------------------------
// LEADERBOARD
// ------------------------------------------------------------------------------

export interface LeaderboardEntryDto {
  rank: number;
  teamId?: string;
  teamCode?: string;
  teamName: string;
  institution?: string | null;
  score: number;
  roundScores?: Record<number, number>;
}

export interface LeaderboardResponseDto {
  roundNumber: number | null; // null = overall tournament
  isPublished: boolean;
  publishedAt?: string | null;
  entries: LeaderboardEntryDto[];
}

export interface PublishLeaderboardDto {
  roundNumber?: number; // optional, null/omitted = all rounds
  isPublished: boolean;
}

// ------------------------------------------------------------------------------
// QUESTIONS & COMPETITION WORKFLOWS
// ------------------------------------------------------------------------------

export type QuestionType = 'MCQ' | 'BUG_HUNT' | 'CODING_CASE';

export interface TestCaseDto {
  stdin: string;
  expectedOutput: string;
  explanation?: string;
  marks?: number;
}

export interface QuestionDto {
  id: string;
  roundId: string;
  roundNumber?: number;
  type: QuestionType;
  orderNumber: number;
  caseNumber?: number | null;
  title: string;
  description: string;
  starterCode?: string | null;
  language?: string | null;
  marks: number;
  options?: string[] | null;
  correctOption?: number | null; // Admin only
  explanation?: string | null; // Admin only
  sampleTestCases?: TestCaseDto[] | null;
  hiddenTestCases?: TestCaseDto[] | null; // Admin only
  plantedBugs?: BugHuntPlantedBug[] | null; // Admin & Round 2 evaluation
  rubric?: Record<string, any> | null;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SanitizedQuestionDto {
  id: string;
  roundNumber: number;
  type: QuestionType;
  orderNumber: number;
  caseNumber?: number | null;
  title: string;
  description: string;
  starterCode?: string | null;
  language?: string | null;
  marks: number;
  options?: string[] | null;
  sampleTestCases?: TestCaseDto[] | null;
  rubric?: Record<string, any> | null;
}

export interface CreateQuestionDto {
  roundNumber: number;
  type: QuestionType;
  orderNumber: number;
  caseNumber?: number | null;
  title: string;
  description: string;
  starterCode?: string | null;
  language?: string | null;
  marks?: number;
  options?: string[] | null;
  correctOption?: number | null;
  explanation?: string | null;
  sampleTestCases?: TestCaseDto[] | null;
  hiddenTestCases?: TestCaseDto[] | null;
  plantedBugs?: BugHuntPlantedBug[] | null;
  rubric?: Record<string, any> | null;
  isActive?: boolean;
}

export interface UpdateQuestionDto {
  roundNumber?: number;
  type?: QuestionType;
  orderNumber?: number;
  caseNumber?: number | null;
  title?: string;
  description?: string;
  starterCode?: string | null;
  language?: string | null;
  marks?: number;
  options?: string[] | null;
  correctOption?: number | null;
  explanation?: string | null;
  sampleTestCases?: TestCaseDto[] | null;
  hiddenTestCases?: TestCaseDto[] | null;
  plantedBugs?: BugHuntPlantedBug[] | null;
  rubric?: Record<string, any> | null;
  isActive?: boolean;
}

// ------------------------------------------------------------------------------
// MCQ ARENA (ROUND 1)
// ------------------------------------------------------------------------------

export interface TeamMcqAnswerDto {
  questionId: string;
  selectedOption: number | null;
  isFlagged: boolean;
  savedAt: string;
}

export interface SaveMcqAnswerDto {
  questionId: string;
  selectedOption: number | null;
  isFlagged?: boolean;
}

export interface McqArenaStateDto {
  roundNumber: 1;
  durationMinutes: number;
  remainingSeconds: number;
  deadlineAt?: string | null;
  isPaused: boolean;
  isSubmitted: boolean;
  questions: SanitizedQuestionDto[];
  answers: Record<string, { selectedOption: number | null; isFlagged: boolean }>;
}

export interface SubmitMcqAnswersDto {
  autoSubmit?: boolean;
}

export interface McqSubmissionResultDto {
  totalQuestions: number;
  answeredCount: number;
  correctCount: number;
  score: number;
  maximumMarks: number;
  submittedAt: string;
}

// ------------------------------------------------------------------------------
// BUG HUNT ARENA (ROUND 2)
// ------------------------------------------------------------------------------

export interface BugHuntPlantedBug {
  key: string;
  name?: string;
  description: string;
  lineNumber: number;
  expression: string;
  correctedExpression?: string;
  notes?: string;
  marks?: number;
  acceptableTokens: string[];
  repairValidationTestIndices?: number[];
  startOffset?: number;
  endOffset?: number;
  codeHash?: string;
  range?: {
    startLine?: number;
    startCol?: number;
    endLine?: number;
    endCol?: number;
  };
}

export interface BugHuntIdentifiedBugDto {
  bugKey: string;
  selectedText?: string | null;
  lineNumber?: number | null;
  startOffset?: number | null;
  endOffset?: number | null;
  language?: string | null;
  languageLocations?: Partial<Record<BugHuntLanguageCode, { lineNumber: number; expression: string }>>;
  identifiedAt: string;
  bugName?: string;
  description?: string;
}

export type BugHuntLanguageCode = 'c' | 'cpp' | 'javascript' | 'python' | 'java';

export interface BugHuntArenaStateDto {
  roundNumber: 2;
  questionId: string;
  title: string;
  description: string;
  faultyCode: string;
  language: string;
  lockedLanguage?: BugHuntLanguageCode | null;
  isLanguageLocked?: boolean;
  supportedLanguages?: BugHuntLanguageCode[];
  languageStarterCodes?: Partial<Record<BugHuntLanguageCode, string>>;
  languagePlantedBugs?: Partial<Record<BugHuntLanguageCode, Array<Pick<BugHuntPlantedBug, 'key' | 'name' | 'description' | 'lineNumber' | 'expression' | 'startOffset' | 'endOffset' | 'marks'>>>>;
  languageDrafts?: Partial<Record<BugHuntLanguageCode, string>>;
  totalRequired: number;
  identifiedCount: number;
  isInvestigationComplete: boolean;
  isRepairUnlocked: boolean;
  isSubmitted: boolean;
  score?: number | null;
  scoreBreakdown?: any;
  identifiedBugs: BugHuntIdentifiedBugDto[];
  sampleTestCases?: TestCaseDto[];
  verifiedBugKeys?: string[];
  repairsVerifiedCount?: number;
  hasPerBugVerification?: boolean;
  remainingSeconds: number;
  isPaused: boolean;
  deadlineAt?: string | null;
}

export interface ReportBugDto {
  questionId: string;
  selectedText: string;
  language?: string;
  lineNumber?: number;
  startOffset?: number;
  endOffset?: number;
}

export interface RunBugHuntTestDto {
  questionId: string;
  sourceCode: string;
  language?: string;
  sampleIndex?: number;
  customStdin?: string;
}

export interface BugHuntTestRunResultDto {
  status: 'ACCEPTED' | 'WRONG_ANSWER' | 'COMPILATION_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT_EXCEEDED';
  passed: boolean;
  sampleIndex?: number;
  stdin: string;
  expectedOutput: string | null;
  actualOutput: string | null;
  compileOutput: string | null;
  stderr: string | null;
  executionTimeSeconds: number | null;
  memoryUsageKb: number | null;
  message: string;
  executedAt: string;
  verifiedBugKeys?: string[];
  repairsVerifiedCount?: number;
  totalBugsCount?: number;
  sampleTestsPassedCount?: number;
  sampleTestsTotalCount?: number;
  hasPerBugVerification?: boolean;
}

export interface ReportBugResultDto {
  isCorrect: boolean;
  isDuplicate?: boolean;
  bugKey?: string;
  bugName?: string;
  message: string;
  identifiedCount: number;
  totalRequired: number;
  isInvestigationComplete: boolean;
  isRepairUnlocked?: boolean;
  identifiedBugs: BugHuntIdentifiedBugDto[];
}

// ------------------------------------------------------------------------------
// EVALUATION & MANUAL GRADING (ROUNDS 2 & 3)
// ------------------------------------------------------------------------------

export interface AdminSubmissionListItem {
  id: string;
  teamId: string;
  teamName: string;
  teamCode: string;
  institution?: string | null;
  roundNumber: number;
  questionId?: string | null;
  questionTitle?: string | null;
  caseNumber?: number | null;
  language: string;
  submissionStatus: SubmissionStatus | 'NO_SUBMISSION' | 'TIMEOUT_FINALIZED' | string;
  score?: number | null;
  submittedAt: string | null;
  evaluatedAt?: string | null;
  evaluatorName?: string | null;
  isAutoSubmit?: boolean;
  verdict?: string | null;
}

export interface AdminSubmissionDetailDto {
  id: string;
  teamId: string;
  teamName: string;
  teamCode: string;
  institution?: string | null;
  roundNumber: number;
  questionId?: string | null;
  questionTitle?: string | null;
  questionDescription?: string | null;
  starterCode?: string | null;
  caseNumber?: number | null;
  language: string;
  lockedLanguage?: string | null;
  submittedLanguage?: string | null;
  supportedLanguages?: string[];
  languageDrafts?: Record<string, string>;
  sourceCode: string;
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  submissionStatus: SubmissionStatus;
  score?: number | null;
  testCaseResults?: any;
  bugReports?: any;
  criteriaScores?: Record<string, number> | null;
  feedback?: string | null;
  submittedAt: string;
  evaluatedAt?: string | null;
  evaluatorName?: string | null;
}

export interface GradeSubmissionDto {
  totalScore: number;
  criteriaScores?: Record<string, number>;
  feedback?: string;
}

export interface Round3TeamSummaryDto {
  teamId: string;
  teamName: string;
  teamCode: string;
  institution?: string | null;
  case1Score: number | null;
  case1Max: 20;
  case2Score: number | null;
  case2Max: 25;
  case3Score: number | null;
  case3Max: 55;
  totalScore: number;
  maxScore: 100;
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'DRAFT' | 'EVALUATED';
  isDraft: boolean;
  rubricVersion: string;
  needsReview?: boolean;
  submittedCount: number;
  totalQuestions: number;
  archivedAttemptsCount: number;
  submittedAt?: string | null;
  evaluatedAt?: string | null;
  evaluatorName?: string | null;
}

export interface Round3TeamQuestionDetailDto {
  questionId: string;
  orderNumber: number;
  caseNumber: 1 | 2 | 3;
  title: string;
  maxMarks: number;
  submissionId?: string | null;
  sourceCode?: string | null;
  stdout?: string | null;
  submissionStatus?: SubmissionStatus | null;
  score: number | null;
  testCaseResults?: any;
  submittedAt?: string | null;
  evaluatedAt?: string | null;
}

export interface Round3TeamCaseDetailDto {
  caseNumber: 1 | 2 | 3;
  caseTitle: string;
  maxMarks: 20 | 25 | 55;
  score: number | null;
  questions: Round3TeamQuestionDetailDto[];
}

export interface Round3TeamDetailDto {
  teamId: string;
  teamName: string;
  teamCode: string;
  institution?: string | null;
  case1Score: number | null;
  case2Score: number | null;
  case3Score: number | null;
  totalScore: number;
  maxScore: 100;
  draftCase1Score?: number | null;
  draftCase2Score?: number | null;
  draftCase3Score?: number | null;
  isDraft: boolean;
  rubricVersion: string;
  needsReview?: boolean;
  status: 'NOT_SUBMITTED' | 'SUBMITTED' | 'DRAFT' | 'EVALUATED';
  feedback?: string | null;
  evaluatorName?: string | null;
  evaluatedAt?: string | null;
  submittedAt?: string | null;
  cases: Round3TeamCaseDetailDto[];
  archivedAttempts: Array<{
    attemptNumber: number;
    submissionId: string;
    questionTitle: string;
    caseNumber?: number | null;
    score?: number | null;
    submissionStatus: SubmissionStatus;
    submittedAt: string;
  }>;
}

export interface GradeRound3TeamDto {
  case1Score: number;
  case2Score: number;
  case3Score: number;
  feedback?: string;
  finalize?: boolean;
}

// ------------------------------------------------------------------------------
// ROUND 3: IGNITRON EVENT ANALYTICS ENGINE
// ------------------------------------------------------------------------------

export interface AnalyticsQuestionOptionDto {
  key: 'A' | 'B' | 'C' | 'D';
  label: string;
  code?: string;
  explanation?: string;
}

export interface AnalyticsTestCaseSummaryDto {
  caseIndex: number;
  name: string;
  stdin: string;
  expectedOutput: string;
  explanation?: string;
}

export interface AnalyticsQuestionDto {
  id: string;
  orderNumber: number; // 1 to 6
  caseNumber: 1 | 2 | 3;
  caseTitle: string;
  title: string;
  difficulty: 'EASY' | 'MEDIUM' | 'ADVANCED' | 'EXPERT';
  marks: number;
  format: 'SELECT_CODE' | 'WRITE_CODE';
  technology: string;
  concept: string;
  description: string;
  fixtureDescription?: string;
  fixtureTable?: Record<string, any>[];
  options?: AnalyticsQuestionOptionDto[];
  starterCode: string;
  sampleTestCases: AnalyticsTestCaseSummaryDto[];
  status: 'UNATTEMPTED' | 'DRAFT' | 'SAVED' | 'SUBMITTED';
  selectedOption?: 'A' | 'B' | 'C' | 'D' | null;
  savedCode?: string | null;
  score?: number | null;
  isSubmitted?: boolean;
}

export interface DatasetFileMetaDto {
  filename: string;
  title: string;
  description: string;
  recordCount: number;
  columns: string[];
  previewRows: Record<string, any>[];
}

export interface DatasetMetaDto {
  datasetName: string;
  version: string;
  description: string;
  files: DatasetFileMetaDto[];
}

export interface AnalyticsCaseDto {
  caseNumber: 1 | 2 | 3;
  caseTitle: string;
  caseDescription: string;
  totalMarks: number;
  questions: AnalyticsQuestionDto[];
}

export interface AnalyticsArenaStateDto {
  roundNumber: 3;
  roundName: string;
  roundStatus: string;
  remainingSeconds: number;
  isPaused: boolean;
  isSubmitted: boolean;
  totalScore?: number | null;
  scoreBreakdown?: any;
  cases: AnalyticsCaseDto[];
  dataset: DatasetMetaDto;
  activeParticipantId?: string;
  activeParticipantName?: string;
  activeParticipantRole?: string;
}

export interface SaveAnalyticsDraftDto {
  questionId: string;
  sourceCode: string;
}

export interface SelectAnalyticsOptionDto {
  questionId: string;
  selectedOption: 'A' | 'B' | 'C' | 'D';
}

export interface SubmitAnalyticsQuestionDto {
  questionId: string;
  selectedOption?: 'A' | 'B' | 'C' | 'D';
  sourceCode?: string;
}

export interface AnalyticsTestCaseResultDto {
  caseIndex: number;
  isHidden: boolean;
  passed: boolean;
  status: string;
  executionTime?: string | null;
  memory?: number | null;
  stdin?: string;
  expectedOutput?: string;
  actualOutput?: string;
  compileOutput?: string | null;
  stderr?: string | null;
}

export interface AnalyticsSubmissionResultDto {
  submissionId: string;
  questionId: string;
  orderNumber: number;
  caseNumber: number;
  status: 'ACCEPTED' | 'WRONG_ANSWER' | 'COMPILATION_ERROR' | 'RUNTIME_ERROR' | 'TIME_LIMIT_EXCEEDED';
  isCorrect: boolean;
  score?: number | null;
  maximumMarks?: number | null;
  passedCount: number;
  totalCount: number;
  message: string;
  stdout?: string | null;
  stderr?: string | null;
  compileOutput?: string | null;
  testCaseResults?: AnalyticsTestCaseResultDto[];
}

export interface CodeQualityRubricCriterionDto {
  id: string;
  name: string;
  maxMarks: number;
  description: string;
}

export interface CodeQualityRubricDto {
  totalMarks: number;
  criteria: CodeQualityRubricCriterionDto[];
}






// ------------------------------------------------------------------------------
// TELEMETRY & EXTENDED COMPETITION CONTRACTS
// ------------------------------------------------------------------------------

export interface TelemetryEvent {
  id: string;
  teamId: string;
  eventType: 'ROUND_ENTER' | 'CODE_RUN' | 'CODE_SUBMIT' | 'CODE_PASTE' | 'WINDOW_BLUR' | 'TAB_SWITCH';
  payload: Record<string, unknown>;
  timestamp: string;
}

export interface ArenaStateSync {
  currentRound: 1 | 2 | 3;
  status: 'STANDBY' | 'ROUND_1' | 'ROUND_2' | 'ROUND_3' | 'COMPLETED';
  remainingSeconds: number;
  serverTime: string;
}

export interface CollabParticipant {
  memberIndex: 1 | 2;
  studentName: string;
  usn: string;
  email: string;
  collegeName: string;
}

export interface ParticipantFocusEventDto {
  roundNumber: number;
  eventType: 'FOCUS_LOST' | 'TAB_SWITCH' | 'WINDOW_BLUR';
  details?: string;
}

export interface FocusEventResultDto {
  recorded: boolean;
  violationCount: number;
  threshold: number;
  revoked: boolean;
  lockStatus?: ProctoringLockStatus;
  message: string;
}

// ------------------------------------------------------------------------------
// ANTI-CHEAT & PROCTORING SYSTEM
// ------------------------------------------------------------------------------

export type ProctoringLockStatus = 'ACTIVE' | 'LOCKED_PENDING_REVIEW' | 'BLOCKED';

export type ProctoringEventType =
  | 'TAB_SWITCH'
  | 'PAGE_HIDDEN'
  | 'WINDOW_BLUR'
  | 'COPY_EVENT'
  | 'RETURNED_TO_TAB';

export type ProctoringConfidence = 'HIGH' | 'LOW' | 'INFO';

export type ProctoringReviewStatus =
  | 'PENDING'
  | 'WARNED'
  | 'UNLOCKED'
  | 'KEPT_LOCKED'
  | 'BLOCKED'
  | 'DISQUALIFIED';

export type ProctoringAdminActionType =
  | 'ISSUE_WARNING'
  | 'UNLOCK'
  | 'KEEP_LOCKED'
  | 'BLOCK_PARTICIPANT'
  | 'DISQUALIFY_TEAM';

export interface ProctoringPolicyDto {
  strictModeEnabled: boolean;
  maxWarningsBeforeLock: number;
  autoRevokeThreshold: number;
  monitorCopyEvents: boolean;
  updatedAt?: string;
}

export interface RecordProctoringEventDto {
  roundNumber: number;
  eventType: ProctoringEventType;
  idempotencyKey?: string;
  questionId?: string;
  arenaType?: string;
  details?: string;
}

export interface ProctoringIncidentDto {
  id: string;
  teamId: string;
  teamCode?: string;
  teamName?: string;
  participantId: string;
  participantName?: string;
  participantEmail?: string;
  sessionId?: string | null;
  sessionStatus?: string | null;
  roundNumber: number;
  questionId?: string | null;
  arenaType?: string | null;
  eventType: ProctoringEventType | string;
  confidence: ProctoringConfidence | string;
  lockStatusAtEvent: string;
  reviewStatus: ProctoringReviewStatus | string;
  details?: any;
  createdAt: string;
}

export interface ProctoringStatusDto {
  lockStatus: ProctoringLockStatus;
  isDisqualified: boolean;
  lockReason?: string | null;
  lockedAt?: string | null;
  warningCount: number;
  incidentCount: number;
  latestIncident?: ProctoringIncidentDto | null;
  policy: ProctoringPolicyDto;
}

export interface ProctoringRecordResultDto {
  recorded: boolean;
  duplicate?: boolean;
  ignored?: boolean;
  lockStatus: ProctoringLockStatus;
  warningCount: number;
  incidentCount: number;
  incident?: ProctoringIncidentDto;
  message: string;
}

export interface ProctoringAuditLogDto {
  id: string;
  adminId?: string | null;
  adminEmail?: string | null;
  adminName?: string | null;
  teamId: string;
  teamName?: string;
  participantId?: string | null;
  participantName?: string | null;
  action: ProctoringAdminActionType | string;
  reason?: string | null;
  previousState?: string | null;
  newState?: string | null;
  createdAt: string;
}

export interface AdminProctoringSummaryItemDto {
  participantId: string;
  participantName: string;
  participantEmail: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  sessionId?: string | null;
  sessionStatus?: string | null;
  lockStatus: ProctoringLockStatus;
  isDisqualified: boolean;
  lockReason?: string | null;
  lockedAt?: string | null;
  warningCount: number;
  incidentCount: number;
  latestIncident?: ProctoringIncidentDto | null;
  incidents: ProctoringIncidentDto[];
}

export interface AdminProctoringActionDto {
  teamId: string;
  participantId?: string;
  sessionId?: string;
  roundNumber?: number;
  action: ProctoringAdminActionType;
  reason?: string;
}
