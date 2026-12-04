import React, { useState, useEffect } from 'react';
import { questionAndArenaService } from '../../services/question-and-arena.service';
import {
  AdminSubmissionListItem,
  AdminSubmissionDetailDto,
  GradeSubmissionDto,
  Round3TeamSummaryDto,
  Round3TeamDetailDto,
} from '@ignitron/shared';
import {
  FileCheck2,
  RefreshCw,
  Search,
  Filter,
  CheckCircle2,
  AlertCircle,
  Clock,
  Eye,
  Check,
  X,
  Copy,
  ShieldCheck,
  Code2,
  Terminal,
  Bug,
  Download,
} from 'lucide-react';

export const SubmissionsPage: React.FC = () => {
  const [submissions, setSubmissions] = useState<AdminSubmissionListItem[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [roundFilter, setRoundFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

  // Grade & View Modal state
  const [gradingModalOpen, setGradingModalOpen] = useState<boolean>(false);
  const [viewOnlyMode, setViewOnlyMode] = useState<boolean>(false);
  const [leftTab, setLeftTab] = useState<'code' | 'tests' | 'defects'>('code');
  const [activeInspectionLang, setActiveInspectionLang] = useState<string>('c');
  const [selectedSubDetail, setSelectedSubDetail] = useState<AdminSubmissionDetailDto | null>(null);
  const [detailLoading, setDetailLoading] = useState<boolean>(false);
  const [gradeSubmitting, setGradeSubmitting] = useState<boolean>(false);

  // Rubric fields
  const [r2BugId, setR2BugId] = useState<number>(20);
  const [r2TestCorrectness, setR2TestCorrectness] = useState<number>(50);
  const [r2EdgeCases, setR2EdgeCases] = useState<number>(20);
  const [r2CodeQuality, setR2CodeQuality] = useState<number>(10);

  const [r3CaseScore, setR3CaseScore] = useState<number>(20);
  const [r3CodeQuality, setR3CodeQuality] = useState<number>(10);
  const [evalFeedback, setEvalFeedback] = useState<string>('');
  const [copiedCode, setCopiedCode] = useState<boolean>(false);
  const [exportingPdf, setExportingPdf] = useState<boolean>(false);

  // MCQ Review Modal state
  const [mcqModalOpen, setMcqModalOpen] = useState<boolean>(false);
  const [mcqReviewData, setMcqReviewData] = useState<any>(null);
  const [mcqLoading, setMcqLoading] = useState<boolean>(false);

  // Round 3 Team-Level Table & Evaluation Modal state (20 + 25 + 55 = 100)
  const [r3Teams, setR3Teams] = useState<Round3TeamSummaryDto[]>([]);
  const [r3ModalOpen, setR3ModalOpen] = useState<boolean>(false);
  const [r3Detail, setR3Detail] = useState<Round3TeamDetailDto | null>(null);
  const [r3DetailLoading, setR3DetailLoading] = useState<boolean>(false);
  const [r3LeftTab, setR3LeftTab] = useState<'cases' | 'archived'>('cases');
  const [r3Case1, setR3Case1] = useState<number>(0);
  const [r3Case2, setR3Case2] = useState<number>(0);
  const [r3Case3, setR3Case3] = useState<number>(0);
  const [r3Feedback, setR3Feedback] = useState<string>('');
  const [r3Saving, setR3Saving] = useState<boolean>(false);

  const fetchSubmissions = async () => {
    setLoading(true);
    try {
      if (roundFilter === '3') {
        const data = await questionAndArenaService.listRound3Teams({
          search: searchQuery || undefined,
          status: statusFilter !== 'all' ? statusFilter : undefined,
        });
        setR3Teams(data);
      } else {
        const rNum = roundFilter !== 'all' ? parseInt(roundFilter, 10) : undefined;
        const status = statusFilter !== 'all' ? statusFilter : undefined;
        const data = await questionAndArenaService.listSubmissions({
          roundNumber: rNum,
          status,
        });
        setSubmissions(data);
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to fetch submissions.' });
    } finally {
      setLoading(false);
    }
  };

  const handleOpenR3TeamDetail = async (teamId: string) => {
    setR3ModalOpen(true);
    setR3DetailLoading(true);
    setR3LeftTab('cases');
    try {
      const detail = await questionAndArenaService.getRound3TeamDetail(teamId);
      setR3Detail(detail);
      setR3Case1(detail.isDraft && detail.draftCase1Score != null ? detail.draftCase1Score : (detail.case1Score ?? 0));
      setR3Case2(detail.isDraft && detail.draftCase2Score != null ? detail.draftCase2Score : (detail.case2Score ?? 0));
      setR3Case3(detail.isDraft && detail.draftCase3Score != null ? detail.draftCase3Score : (detail.case3Score ?? 0));
      setR3Feedback(detail.feedback || '');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load Round 3 team details.' });
      setR3ModalOpen(false);
    } finally {
      setR3DetailLoading(false);
    }
  };

  const handleSaveR3Grade = async (finalize: boolean) => {
    if (!r3Detail) return;
    setR3Saving(true);
    try {
      const res = await questionAndArenaService.gradeRound3Team(r3Detail.teamId, {
        case1Score: Math.min(20, Math.max(0, Number(r3Case1) || 0)),
        case2Score: Math.min(25, Math.max(0, Number(r3Case2) || 0)),
        case3Score: Math.min(55, Math.max(0, Number(r3Case3) || 0)),
        feedback: r3Feedback.trim() || undefined,
        finalize,
      });
      setFeedback({
        type: 'success',
        message: `${finalize ? 'Finalized' : 'Saved draft'} Round 3 score for ${r3Detail.teamName}: ${res.totalScore}/100.`,
      });
      setR3ModalOpen(false);
      await fetchSubmissions();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save Round 3 evaluation.' });
    } finally {
      setR3Saving(false);
    }
  };

  useEffect(() => {
    fetchSubmissions();
  }, [roundFilter, statusFilter]);

  const handleExportPdf = async (teamId: string, teamCode?: string) => {
    setExportingPdf(true);
    setFeedback(null);
    try {
      await questionAndArenaService.exportTeamSubmissionPdf(teamId, teamCode);
      setFeedback({
        type: 'success',
        message: `Official submission PDF report downloaded for ${teamCode || teamId}.`,
      });
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to export submission PDF.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleOpenDetail = async (sub: AdminSubmissionListItem) => {
    setDetailLoading(true);
    setGradingModalOpen(true);
    setCopiedCode(false);
    try {
      const detail = await questionAndArenaService.getSubmissionDetail(sub.id);
      setSelectedSubDetail(detail);
      setActiveInspectionLang((detail.submittedLanguage || detail.language || 'c').toLowerCase());

      // Pre-fill rubric
      if (detail.criteriaScores) {
        if (detail.roundNumber === 2) {
          setR2BugId(detail.criteriaScores.bugIdentification ?? 20);
          setR2TestCorrectness(detail.criteriaScores.testCorrectness ?? 50);
          setR2EdgeCases(detail.criteriaScores.edgeCases ?? 20);
          setR2CodeQuality(detail.criteriaScores.codeQuality ?? 10);
        } else {
          setR3CaseScore(
            detail.criteriaScores.caseScore ??
              (detail.caseNumber === 3
                ? detail.score
                  ? detail.score - (detail.criteriaScores.codeQuality ?? 10)
                  : 45
                : detail.score ?? 20),
          );
          setR3CodeQuality(detail.criteriaScores.codeQuality ?? 10);
        }
      } else {
        // Defaults based on round
        if (detail.roundNumber === 2) {
          setR2BugId(20);
          setR2TestCorrectness(50);
          setR2EdgeCases(20);
          setR2CodeQuality(10);
        } else {
          const maxCase = detail.caseNumber === 1 ? 20 : detail.caseNumber === 2 ? 25 : 45;
          setR3CaseScore(maxCase);
          setR3CodeQuality(10);
        }
      }
      setEvalFeedback(detail.feedback || '');
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load submission details.' });
      setGradingModalOpen(false);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenViewModal = async (sub: AdminSubmissionListItem) => {
    setViewOnlyMode(true);
    setLeftTab('code');
    await handleOpenDetail(sub);
  };

  const handleOpenGradeModal = async (sub: AdminSubmissionListItem) => {
    setViewOnlyMode(false);
    setLeftTab('code');
    await handleOpenDetail(sub);
  };

  const handleSubmitGrade = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSubDetail) return;

    setGradeSubmitting(true);
    try {
      let total = 0;
      let criteriaScores: Record<string, number> = {};

      if (selectedSubDetail.roundNumber === 2) {
        total = Number(r2BugId) + Number(r2TestCorrectness) + Number(r2EdgeCases) + Number(r2CodeQuality);
        criteriaScores = {
          bugIdentification: Number(r2BugId),
          testCorrectness: Number(r2TestCorrectness),
          edgeCases: Number(r2EdgeCases),
          codeQuality: Number(r2CodeQuality),
        };
      } else {
        // Round 3
        if (selectedSubDetail.caseNumber === 3) {
          total = Number(r3CaseScore) + Number(r3CodeQuality);
          criteriaScores = {
            caseScore: Number(r3CaseScore),
            codeQuality: Number(r3CodeQuality),
          };
        } else {
          total = Number(r3CaseScore);
          criteriaScores = {
            caseScore: Number(r3CaseScore),
          };
        }
      }

      const dto: GradeSubmissionDto = {
        totalScore: Math.min(100, Math.max(0, total)),
        criteriaScores,
        feedback: evalFeedback.trim(),
      };

      await questionAndArenaService.gradeSubmission(selectedSubDetail.id, dto);
      setFeedback({ type: 'success', message: `Submission graded successfully! Score: ${dto.totalScore}` });
      setGradingModalOpen(false);
      await fetchSubmissions();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to grade submission.' });
    } finally {
      setGradeSubmitting(false);
    }
  };

  const handleOpenMcqReview = async (teamId: string) => {
    setMcqLoading(true);
    setMcqModalOpen(true);
    try {
      const data = await questionAndArenaService.getTeamMcqReview(teamId);
      setMcqReviewData(data);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load MCQ review.' });
      setMcqModalOpen(false);
    } finally {
      setMcqLoading(false);
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 2000);
  };

  const filteredSubmissions = submissions.filter((s) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      s.teamName.toLowerCase().includes(q) ||
      s.teamCode.toLowerCase().includes(q) ||
      (s.institution && s.institution.toLowerCase().includes(q))
    );
  });

  return (
    <div className="min-h-screen bg-[#f8faf9] pb-16">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-4">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-950 flex items-center gap-3">
              <span>Submissions & Evaluation</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                Grading Hub
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Inspect candidate source code, review automated Round 1 MCQ sheets, and perform manual rubric evaluations.
            </p>
          </div>

          <button
            onClick={fetchSubmissions}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition shadow-xs self-start md:self-auto cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Submissions</span>
          </button>
        </div>

        {/* Feedback alert */}
        {feedback && (
          <div
            className={`p-3.5 rounded-xl border flex items-center justify-between text-xs font-medium ${
              feedback.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-red-50 border-red-200 text-red-900'
            }`}
          >
            <div className="flex items-center gap-2">
              {feedback.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 text-red-600 shrink-0" />
              )}
              <span>{feedback.message}</span>
            </div>
            <button onClick={() => setFeedback(null)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Round Navigation Tabs & Filter Bar */}
        <div className="space-y-3">
          {/* Prominent Round Tabs */}
          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: 'all', label: 'All Rounds' },
              { id: '1', label: 'Round 1: MCQ Arena' },
              { id: '2', label: 'Round 2: Bug Hunt Arena' },
              { id: '3', label: 'Round 3: Final Coding' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setRoundFilter(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs font-bold transition flex items-center gap-2 cursor-pointer ${
                  roundFilter === tab.id
                    ? 'bg-emerald-600 text-white shadow-xs'
                    : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                }`}
              >
                <span>{tab.label}</span>
              </button>
            ))}
          </div>

          {/* Search & Status Filters */}
          <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col md:flex-row items-center gap-3">
            <div className="relative flex-1 w-full">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by team name, team code, or college..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-9 pr-4 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>

            <div className="flex items-center gap-2 w-full md:w-auto">
              <div className="flex items-center gap-1.5 text-xs text-slate-500 shrink-0">
                <Filter className="w-3.5 h-3.5" />
                <span>Status:</span>
              </div>

              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs bg-white text-slate-700 font-medium"
              >
                <option value="all">All Statuses</option>
                {roundFilter === '3' ? (
                  <>
                    <option value="EVALUATED">Evaluated</option>
                    <option value="DRAFT">Draft / Partial</option>
                    <option value="SUBMITTED">Submitted</option>
                    <option value="NOT_SUBMITTED">Not Submitted</option>
                  </>
                ) : (
                  <>
                    <option value="EVALUATED">Submitted & Evaluated</option>
                    <option value="PENDING">Pending Evaluation</option>
                    <option value="TIMEOUT_FINALIZED">Timeout Finalized</option>
                    <option value="NO_SUBMISSION">No Submission</option>
                  </>
                )}
              </select>
            </div>
          </div>
        </div>

        {/* Submissions Table */}
        {loading ? (
          <div className="py-20 text-center text-slate-400">
            <RefreshCw className="w-7 h-7 animate-spin mx-auto mb-2 text-emerald-600" />
            <p className="text-xs">Loading tournament submissions...</p>
          </div>
        ) : roundFilter === '3' ? (
          (() => {
            const qLower = searchQuery.trim().toLowerCase();
            const filteredR3 = r3Teams.filter((t) => {
              if (qLower && !t.teamName.toLowerCase().includes(qLower) && !t.teamCode.toLowerCase().includes(qLower) && !(t.institution || '').toLowerCase().includes(qLower)) {
                return false;
              }
              if (statusFilter !== 'all' && t.status !== statusFilter) {
                return false;
              }
              return true;
            });

            if (filteredR3.length === 0) {
              return (
                <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
                  <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
                  <h3 className="text-sm font-bold text-slate-800">No Round 3 teams found</h3>
                  <p className="text-xs text-slate-500 max-w-sm mx-auto">
                    Eligible Round 3 teams will appear here once shortlisted, aggregated as one row per team (Case 1 / 20 + Case 2 / 25 + Case 3 / 55 = 100).
                  </p>
                </div>
              );
            }

            return (
              <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
                <div className="px-4 py-2.5 bg-emerald-50/70 border-b border-emerald-200/70 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-950">
                  <span>
                    <strong>Round 3 Team-Level Evaluation:</strong> Case 1 (20) + Case 2 (25) + Case 3 (55) = <strong>100 Marks</strong> ({filteredR3.length} teams)
                  </span>
                  <span className="font-mono text-[11px] text-emerald-800">Rubric: 20-25-55</span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 font-bold">
                        <th className="py-3 px-4">Team</th>
                        <th className="py-3 px-4">Case 1 / 20</th>
                        <th className="py-3 px-4">Case 2 / 25</th>
                        <th className="py-3 px-4">Case 3 / 55</th>
                        <th className="py-3 px-4">Total / 100</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredR3.map((team) => (
                        <tr key={team.teamId} className="hover:bg-slate-50/80 transition">
                          <td className="py-3.5 px-4">
                            <div className="font-bold text-emerald-950">{team.teamName}</div>
                            <div className="text-[11px] font-mono text-slate-500">
                              {team.teamCode} {team.institution ? `• ${team.institution}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {team.case1Score !== null ? (
                              <span className="font-bold text-slate-900">{team.case1Score} / {team.case1Max ?? 20}</span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {team.case2Score !== null ? (
                              <span className="font-bold text-slate-900">{team.case2Score} / {team.case2Max ?? 25}</span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            {team.case3Score !== null ? (
                              <span className="font-bold text-slate-900">{team.case3Score} / {team.case3Max ?? 55}</span>
                            ) : (
                              <span className="text-slate-400">Pending</span>
                            )}
                          </td>
                          <td className="py-3.5 px-4 font-mono">
                            <span className="font-black text-emerald-900 text-sm">{team.totalScore}</span>
                            <span className="text-slate-400"> / 100</span>
                            {team.isDraft && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[9px] font-bold uppercase">
                                Draft
                              </span>
                            )}
                            {team.rubricVersion && team.rubricVersion !== '20-25-55' && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-purple-100 text-purple-800 text-[9px] font-bold uppercase">
                                {team.rubricVersion}
                              </span>
                            )}
                            {team.needsReview && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-rose-100 text-rose-800 text-[9px] font-bold uppercase">
                                Needs Review
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-4">
                            <span
                              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                                team.status === 'EVALUATED'
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-200'
                                  : team.status === 'DRAFT'
                                  ? 'bg-amber-100 text-amber-800 border-amber-200'
                                  : team.status === 'SUBMITTED'
                                  ? 'bg-sky-100 text-sky-800 border-sky-200'
                                  : 'bg-slate-100 text-slate-600 border-slate-200'
                              }`}
                            >
                              {team.status === 'EVALUATED'
                                ? 'Evaluated'
                                : team.status === 'DRAFT'
                                ? 'Draft'
                                : team.status === 'SUBMITTED'
                                ? 'Submitted'
                                : 'Not Submitted'}
                            </span>
                          </td>
                          <td className="py-3.5 px-4 text-right space-x-2 whitespace-nowrap">
                            <button
                              onClick={() => handleOpenR3TeamDetail(team.teamId)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>View Details</span>
                            </button>
                            <button
                              onClick={() => handleExportPdf(team.teamId, team.teamCode)}
                              disabled={exportingPdf}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-xs transition cursor-pointer disabled:opacity-50"
                              title="Export Team PDF Report"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })()
        ) : filteredSubmissions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <FileCheck2 className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-sm font-bold text-slate-800">No submissions found</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Contestant code submissions for Round 2 and Round 3 will appear here in real time for manual evaluation.
            </p>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/60 text-slate-600 font-bold">
                    <th className="py-3 px-4">Team</th>
                    <th className="py-3 px-4">Round / Problem</th>
                    <th className="py-3 px-4">Language</th>
                    <th className="py-3 px-4">Status</th>
                    <th className="py-3 px-4">Score</th>
                    <th className="py-3 px-4">Submitted At</th>
                    <th className="py-3 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredSubmissions.map((sub) => {
                    const isNoSub = sub.submissionStatus === 'NO_SUBMISSION';
                    const isTimeout = sub.submissionStatus === 'TIMEOUT_FINALIZED' || Boolean(sub.isAutoSubmit);
                    const isEvaluated = sub.submissionStatus === 'EVALUATED';
                    const isPending = sub.submissionStatus === 'PENDING';

                    return (
                      <tr key={sub.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3.5 px-4">
                          <div className="font-bold text-emerald-950">{sub.teamName}</div>
                          <div className="text-[11px] font-mono text-slate-500">
                            {sub.teamCode} {sub.institution ? `• ${sub.institution}` : ''}
                          </div>
                        </td>

                        <td className="py-3.5 px-4">
                          <div className="font-medium text-slate-800">
                            Round {sub.roundNumber}
                            {sub.caseNumber ? ` (Case ${sub.caseNumber})` : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate max-w-xs">
                            {sub.questionTitle || 'General Relay Submission'}
                          </div>
                        </td>

                        <td className="py-3.5 px-4 font-mono text-[11px] text-slate-600">
                          {isNoSub ? (
                            <span className="text-slate-400">—</span>
                          ) : (
                            <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 uppercase text-[10px]">
                              {sub.language}
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4">
                          {isEvaluated ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-200">
                              <Check className="w-3 h-3 text-emerald-600" />
                              <span>Evaluated{sub.verdict && sub.verdict !== 'EVALUATED' ? ` (${sub.verdict})` : ''}</span>
                            </span>
                          ) : isPending ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800 border border-amber-200">
                              <Clock className="w-3 h-3 text-amber-600" />
                              <span>Pending Evaluation</span>
                            </span>
                          ) : isTimeout ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800 border border-sky-200">
                              <Clock className="w-3 h-3 text-sky-600" />
                              <span>Timeout Finalized</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 text-slate-600 border border-slate-200">
                              <AlertCircle className="w-3 h-3 text-slate-400" />
                              <span>No Submission</span>
                            </span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 font-mono font-bold text-slate-900">
                          {sub.score !== null && sub.score !== undefined ? (
                            <span className="text-emerald-700">{sub.score} Marks</span>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-slate-500 text-[11px]">
                          {sub.submittedAt ? (
                            new Date(sub.submittedAt).toLocaleTimeString([], {
                              hour: '2-digit',
                              minute: '2-digit',
                              second: '2-digit',
                            })
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>

                        <td className="py-3.5 px-4 text-right">
                          {isNoSub ? (
                            <span className="text-[11px] text-slate-400 italic font-mono px-2 py-1">
                              No Submission
                            </span>
                          ) : sub.roundNumber === 1 ? (
                            <button
                              onClick={() => handleOpenMcqReview(sub.teamId)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-emerald-700 hover:bg-emerald-50 text-xs font-bold transition cursor-pointer"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>Review MCQs</span>
                            </button>
                          ) : (
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                onClick={() => handleOpenViewModal(sub)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 text-xs font-bold transition cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5 text-slate-500" />
                                <span>View</span>
                              </button>
                              <button
                                onClick={() => handleOpenGradeModal(sub)}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                              >
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>{sub.submissionStatus === 'EVALUATED' ? 'Re-Grade' : 'Grade'}</span>
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </main>

      {/* CODE EVALUATION & VIEW MODAL */}
      {gradingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-5xl w-full border border-slate-200 shadow-2xl overflow-hidden max-h-[92vh] flex flex-col">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-sm font-bold text-emerald-950 flex items-center gap-2">
                  <span>{viewOnlyMode ? 'Submission Inspection & Code Review' : 'Candidate Submission Evaluation'}</span>
                  {selectedSubDetail && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800">
                      Round {selectedSubDetail.roundNumber}
                      {selectedSubDetail.caseNumber ? ` • Case ${selectedSubDetail.caseNumber}` : ''}
                    </span>
                  )}
                  {viewOnlyMode && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-sky-100 text-sky-800">
                      View Mode
                    </span>
                  )}
                </h2>
                {selectedSubDetail && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Team: <strong className="text-slate-800">{selectedSubDetail.teamName}</strong> ({selectedSubDetail.teamCode})
                    {selectedSubDetail.institution ? ` • ${selectedSubDetail.institution}` : ''}
                    {selectedSubDetail.score !== null ? ` • Score: ${selectedSubDetail.score} Marks` : ''}
                  </p>
                )}
              </div>

              <div className="flex items-center gap-2">
                {selectedSubDetail && (
                  <button
                    onClick={() =>
                      handleExportPdf(selectedSubDetail.teamId, selectedSubDetail.teamCode)
                    }
                    disabled={exportingPdf}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold transition shadow-2xs cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{exportingPdf ? 'Generating PDF...' : 'Export PDF'}</span>
                  </button>
                )}
                <button onClick={() => setGradingModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Modal Body */}
            {detailLoading || !selectedSubDetail ? (
              <div className="py-20 text-center text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                <p className="text-xs">Loading submission source code and evaluation details...</p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 min-h-0">
                {/* Left Panel: Inspection & Code Viewer */}
                <div className="lg:col-span-7 flex flex-col bg-slate-900 text-slate-200 overflow-hidden min-h-[50vh] lg:min-h-0">
                  {/* Left Tabs */}
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setLeftTab('code')}
                        className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5 ${
                          leftTab === 'code' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Code2 className="w-3.5 h-3.5" />
                        <span>Source Code</span>
                      </button>

                      <button
                        onClick={() => setLeftTab('tests')}
                        className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5 ${
                          leftTab === 'tests' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        <Terminal className="w-3.5 h-3.5" />
                        <span>
                          Test Results{' '}
                          {Array.isArray(selectedSubDetail.testCaseResults)
                            ? `(${selectedSubDetail.testCaseResults.length})`
                            : ''}
                        </span>
                      </button>

                      {(selectedSubDetail.roundNumber === 2 || selectedSubDetail.bugReports?.length > 0) && (
                        <button
                          onClick={() => setLeftTab('defects')}
                          className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer flex items-center gap-1.5 ${
                            leftTab === 'defects' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'
                          }`}
                        >
                          <Bug className="w-3.5 h-3.5" />
                          <span>Isolated Defects ({selectedSubDetail.bugReports?.length || 0})</span>
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-2">
                      {selectedSubDetail.roundNumber === 2 && (
                        <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-purple-950/70 border border-purple-500/40 text-purple-200 uppercase">
                          Locked: {(selectedSubDetail.lockedLanguage || selectedSubDetail.language).toUpperCase()}
                        </span>
                      )}
                      <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-emerald-950/70 border border-emerald-500/40 text-emerald-300 uppercase">
                        Submitted: {(selectedSubDetail.submittedLanguage || selectedSubDetail.language).toUpperCase()}
                      </span>
                      {leftTab === 'code' && (
                        <button
                          onClick={() => {
                            const submittedLang = (selectedSubDetail.submittedLanguage || selectedSubDetail.language || '').toLowerCase();
                            const codeToCopy =
                              selectedSubDetail.roundNumber === 2
                                ? activeInspectionLang === submittedLang
                                  ? selectedSubDetail.sourceCode
                                  : selectedSubDetail.languageDrafts?.[activeInspectionLang] || ''
                                : selectedSubDetail.sourceCode;
                            if (codeToCopy) handleCopyCode(codeToCopy);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 transition text-[11px] cursor-pointer"
                        >
                          {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                          <span>{copiedCode ? 'Copied' : 'Copy'}</span>
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Left Content Area */}
                  <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs">
                    {leftTab === 'code' && (
                      <div className="space-y-3">
                        {selectedSubDetail.roundNumber === 2 && (
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-800">
                            <div className="flex items-center gap-1.5">
                              {(selectedSubDetail.supportedLanguages && selectedSubDetail.supportedLanguages.length > 0
                                ? selectedSubDetail.supportedLanguages
                                : ['c', 'cpp', 'java', 'python']
                              ).map((langKey) => {
                                const lowerLang = langKey.toLowerCase();
                                const submittedLang = (selectedSubDetail.submittedLanguage || selectedSubDetail.language || '').toLowerCase();
                                const isSubmittedTab = lowerLang === submittedLang;
                                const hasSavedCode = isSubmittedTab
                                  ? Boolean(selectedSubDetail.sourceCode?.trim())
                                  : Boolean(selectedSubDetail.languageDrafts?.[lowerLang]?.trim());
                                const label =
                                  lowerLang === 'c'
                                    ? 'C'
                                    : lowerLang === 'cpp'
                                    ? 'C++'
                                    : lowerLang === 'java'
                                    ? 'Java'
                                    : lowerLang === 'python'
                                    ? 'Python'
                                    : lowerLang.toUpperCase();
                                return (
                                  <button
                                    key={lowerLang}
                                    type="button"
                                    onClick={() => setActiveInspectionLang(lowerLang)}
                                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-1.5 ${
                                      activeInspectionLang === lowerLang
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                                    }`}
                                  >
                                    <span>{label}</span>
                                    {isSubmittedTab && (
                                      <span className="px-1 py-0.2 rounded bg-black/30 text-[9px] text-emerald-200 uppercase">
                                        Final
                                      </span>
                                    )}
                                    {!isSubmittedTab && hasSavedCode && (
                                      <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Saved draft available" />
                                    )}
                                  </button>
                                );
                              })}
                            </div>
                            <span className="text-[10px] text-slate-400 font-sans">
                              {activeInspectionLang === (selectedSubDetail.submittedLanguage || selectedSubDetail.language || '').toLowerCase()
                                ? 'Final Evaluated Submission'
                                : 'Saved Workspace Draft'}
                            </span>
                          </div>
                        )}

                        {(() => {
                          const submittedLang = (selectedSubDetail.submittedLanguage || selectedSubDetail.language || '').toLowerCase();
                          const displayedCode =
                            selectedSubDetail.roundNumber === 2
                              ? activeInspectionLang === submittedLang
                                ? selectedSubDetail.sourceCode
                                : selectedSubDetail.languageDrafts?.[activeInspectionLang] || ''
                              : selectedSubDetail.sourceCode;

                          return displayedCode && displayedCode.trim() !== '' ? (
                            <pre className="p-3 bg-slate-950/80 rounded-xl overflow-x-auto whitespace-pre leading-relaxed text-slate-100 border border-slate-800/80">
                              {displayedCode}
                            </pre>
                          ) : (
                            <div className="p-6 text-center rounded-xl bg-slate-950/60 border border-slate-800 text-slate-400 font-sans text-xs">
                              No code saved for this language.
                            </div>
                          );
                        })()}

                        {selectedSubDetail.compileOutput && (
                          <div className="p-3 bg-red-950/40 border border-red-900/60 rounded-xl text-red-200 space-y-1">
                            <div className="font-bold text-[11px] text-red-400 uppercase">Compiler Diagnostic:</div>
                            <pre className="whitespace-pre-wrap">{selectedSubDetail.compileOutput}</pre>
                          </div>
                        )}

                        {selectedSubDetail.stderr && (
                          <div className="p-3 bg-amber-950/40 border border-amber-900/60 rounded-xl text-amber-200 space-y-1">
                            <div className="font-bold text-[11px] text-amber-400 uppercase">Runtime Stderr:</div>
                            <pre className="whitespace-pre-wrap">{selectedSubDetail.stderr}</pre>
                          </div>
                        )}
                      </div>
                    )}

                    {leftTab === 'tests' && (
                      <div className="space-y-3">
                        {Array.isArray(selectedSubDetail.testCaseResults) && selectedSubDetail.testCaseResults.length > 0 ? (
                          selectedSubDetail.testCaseResults.map((tc: any, idx: number) => (
                            <div
                              key={idx}
                              className={`p-3 rounded-xl border ${
                                tc.passed
                                  ? 'bg-emerald-950/30 border-emerald-800/60 text-emerald-200'
                                  : 'bg-red-950/30 border-red-800/60 text-red-200'
                              } space-y-1.5`}
                            >
                              <div className="flex items-center justify-between font-bold">
                                <span>
                                  Test Case #{tc.caseIndex ?? idx + 1} {tc.isHidden ? '(Hidden Suite)' : '(Sample)'}
                                </span>
                                <span
                                  className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                                    tc.passed ? 'bg-emerald-900 text-emerald-300' : 'bg-red-900 text-red-300'
                                  }`}
                                >
                                  {tc.status || (tc.passed ? 'ACCEPTED' : 'WRONG_ANSWER')}
                                </span>
                              </div>

                              {tc.executionTime && (
                                <div className="text-[10px] text-slate-400">
                                  Runtime: {tc.executionTime}s • Memory: {tc.memory ? `${tc.memory} KB` : 'N/A'}
                                </div>
                              )}

                              {tc.expectedOutput && (
                                <div className="text-[11px]">
                                  <span className="text-slate-400">Expected: </span>
                                  <span className="text-slate-100">{tc.expectedOutput}</span>
                                </div>
                              )}

                              {tc.actualOutput && (
                                <div className="text-[11px]">
                                  <span className="text-slate-400">Actual: </span>
                                  <span className="text-slate-100">{tc.actualOutput}</span>
                                </div>
                              )}
                            </div>
                          ))
                        ) : (
                          <div className="p-8 text-center text-slate-400 font-sans text-xs">
                            No granular Judge0 test telemetry recorded for this submission.
                          </div>
                        )}
                      </div>
                    )}

                    {leftTab === 'defects' && (
                      <div className="space-y-3 font-sans">
                        <div className="text-xs text-slate-300 font-bold">
                          Round 2 Defect Isolation Roster ({selectedSubDetail.bugReports?.length || 0} Identified):
                        </div>

                        {selectedSubDetail.bugReports && selectedSubDetail.bugReports.length > 0 ? (
                          <div className="space-y-2">
                            {selectedSubDetail.bugReports.map((b: any, idx: number) => (
                              <div
                                key={idx}
                                className="p-3 rounded-xl bg-slate-950 border border-slate-800 text-xs space-y-1"
                              >
                                <div className="flex items-center justify-between">
                                  <span className="font-bold text-emerald-400 font-mono">
                                    Defect: {b.bugKey}
                                  </span>
                                  <span className="text-[10px] text-slate-400 font-mono">
                                    Line {b.lineNumber}
                                  </span>
                                </div>
                                <div className="p-2 bg-slate-900 rounded font-mono text-slate-300 text-[11px] truncate">
                                  "{b.selectedText}"
                                </div>
                                <div className="text-[10px] text-slate-500">
                                  Isolated at: {new Date(b.createdAt).toLocaleTimeString()}
                                </div>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="p-8 text-center text-slate-400 text-xs">
                            No defects were isolated by the team during the investigation stage.
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Panel: Rubric Scoring Form */}
                <div className="lg:col-span-5 p-5 space-y-4 bg-white overflow-y-auto">
                  <form onSubmit={handleSubmitGrade} className="space-y-4 text-xs">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-2">
                      <div>
                        <h3 className="font-bold text-slate-900 text-sm">
                          {viewOnlyMode ? 'Evaluation Breakdown' : 'Rubric Scoring & Assessment'}
                        </h3>
                        <p className="text-[11px] text-slate-500">
                          {viewOnlyMode
                            ? 'Official marks and assessment breakdown for this submission.'
                            : 'Adjust marks according to competition evaluation guidelines.'}
                        </p>
                      </div>

                      {viewOnlyMode && (
                        <button
                          type="button"
                          onClick={() => setViewOnlyMode(false)}
                          className="px-2.5 py-1 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100 transition cursor-pointer"
                        >
                          Edit Grade
                        </button>
                      )}
                    </div>

                    {selectedSubDetail.roundNumber === 2 ? (
                      /* Round 2 Rubric (100 Marks Total) */
                      <div className="space-y-3 p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40">
                        <div>
                          <div className="flex justify-between font-bold text-slate-700 mb-1">
                            <span>1. Bug Identification & Fix</span>
                            <span className="font-mono text-emerald-800">{r2BugId} / 20</span>
                          </div>
                          {!viewOnlyMode && (
                            <input
                              type="range"
                              min={0}
                              max={20}
                              value={r2BugId}
                              onChange={(e) => setR2BugId(Number(e.target.value))}
                              className="w-full accent-emerald-600"
                            />
                          )}
                        </div>

                        <div>
                          <div className="flex justify-between font-bold text-slate-700 mb-1">
                            <span>2. Test Correctness Suite</span>
                            <span className="font-mono text-emerald-800">{r2TestCorrectness} / 50</span>
                          </div>
                          {!viewOnlyMode && (
                            <input
                              type="range"
                              min={0}
                              max={50}
                              value={r2TestCorrectness}
                              onChange={(e) => setR2TestCorrectness(Number(e.target.value))}
                              className="w-full accent-emerald-600"
                            />
                          )}
                        </div>

                        <div>
                          <div className="flex justify-between font-bold text-slate-700 mb-1">
                            <span>3. Edge Cases & Boundary Logic</span>
                            <span className="font-mono text-emerald-800">{r2EdgeCases} / 20</span>
                          </div>
                          {!viewOnlyMode && (
                            <input
                              type="range"
                              min={0}
                              max={20}
                              value={r2EdgeCases}
                              onChange={(e) => setR2EdgeCases(Number(e.target.value))}
                              className="w-full accent-emerald-600"
                            />
                          )}
                        </div>

                        <div>
                          <div className="flex justify-between font-bold text-slate-700 mb-1">
                            <span>4. Code Cleanliness & Style</span>
                            <span className="font-mono text-emerald-800">{r2CodeQuality} / 10</span>
                          </div>
                          {!viewOnlyMode && (
                            <input
                              type="range"
                              min={0}
                              max={10}
                              value={r2CodeQuality}
                              onChange={(e) => setR2CodeQuality(Number(e.target.value))}
                              className="w-full accent-emerald-600"
                            />
                          )}
                        </div>

                        <div className="pt-2 border-t border-emerald-200 flex justify-between items-center text-sm font-extrabold text-emerald-950">
                          <span>Total Round 2 Marks:</span>
                          <span className="text-base font-mono bg-emerald-600 text-white px-2 py-0.5 rounded-lg">
                            {Number(r2BugId) + Number(r2TestCorrectness) + Number(r2EdgeCases) + Number(r2CodeQuality)} / 100
                          </span>
                        </div>
                      </div>
                    ) : (
                      /* Round 3 Rubric */
                      <div className="space-y-3 p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40">
                        <div>
                          <div className="flex justify-between font-bold text-slate-700 mb-1">
                            <span>
                              Algorithm & Correctness (Case {selectedSubDetail.caseNumber || 1})
                            </span>
                            <span className="font-mono text-emerald-800">
                              {r3CaseScore} / {selectedSubDetail.caseNumber === 1 ? 20 : selectedSubDetail.caseNumber === 2 ? 25 : 45}
                            </span>
                          </div>
                          {!viewOnlyMode && (
                            <input
                              type="range"
                              min={0}
                              max={selectedSubDetail.caseNumber === 1 ? 20 : selectedSubDetail.caseNumber === 2 ? 25 : 45}
                              value={r3CaseScore}
                              onChange={(e) => setR3CaseScore(Number(e.target.value))}
                              className="w-full accent-emerald-600"
                            />
                          )}
                        </div>

                        {selectedSubDetail.caseNumber === 3 && (
                          <div>
                            <div className="flex justify-between font-bold text-slate-700 mb-1">
                              <span>Relay Code Quality & Efficiency (Rubric)</span>
                              <span className="font-mono text-emerald-800">{r3CodeQuality} / 10</span>
                            </div>
                            {!viewOnlyMode && (
                              <input
                                type="range"
                                min={0}
                                max={10}
                                value={r3CodeQuality}
                                onChange={(e) => setR3CodeQuality(Number(e.target.value))}
                                className="w-full accent-emerald-600"
                              />
                            )}
                          </div>
                        )}

                        <div className="pt-2 border-t border-emerald-200 flex justify-between items-center text-sm font-extrabold text-emerald-950">
                          <span>
                            {selectedSubDetail.caseNumber === 3
                              ? 'Case 3 Combined Score:'
                              : `Case ${selectedSubDetail.caseNumber || 1} Total Marks:`}
                          </span>
                          <span className="text-base font-mono bg-emerald-600 text-white px-2 py-0.5 rounded-lg">
                            {selectedSubDetail.caseNumber === 3
                              ? `${r3CaseScore}/45 + ${r3CodeQuality}/10 = ${Number(r3CaseScore) + Number(r3CodeQuality)} / 55`
                              : `${r3CaseScore} / ${selectedSubDetail.caseNumber === 1 ? 20 : 25}`}
                          </span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="font-bold text-slate-700 block mb-1">Evaluator Feedback & Comments</label>
                      <textarea
                        rows={3}
                        value={evalFeedback}
                        onChange={(e) => setEvalFeedback(e.target.value)}
                        disabled={viewOnlyMode}
                        placeholder={viewOnlyMode ? 'No evaluator comments recorded.' : 'Constructive feedback, edge cases failed, or remarks...'}
                        className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50 disabled:text-slate-600"
                      />
                    </div>

                    <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setGradingModalOpen(false)}
                        className="px-4 py-2 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-bold cursor-pointer"
                      >
                        {viewOnlyMode ? 'Close' : 'Cancel'}
                      </button>

                      {!viewOnlyMode && (
                        <button
                          type="submit"
                          disabled={gradeSubmitting}
                          className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs disabled:opacity-50 inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <ShieldCheck className="w-4 h-4" />
                          <span>{gradeSubmitting ? 'Saving...' : 'Finalize Grade'}</span>
                        </button>
                      )}
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MCQ ANSWER SHEET REVIEW MODAL */}
      {mcqModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-3xl w-full border border-slate-200 shadow-2xl p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-base font-bold text-emerald-950 flex items-center gap-2">
                  <span>Round 1 MCQ Answer Sheet Review</span>
                </h2>
                {mcqReviewData?.team && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Team: <strong className="text-slate-800">{mcqReviewData.team.teamName}</strong> ({mcqReviewData.team.teamCode})
                  </p>
                )}
              </div>
              <button onClick={() => setMcqModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {mcqLoading || !mcqReviewData ? (
              <div className="py-16 text-center text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                <p className="text-xs">Loading MCQ answer sheet...</p>
              </div>
            ) : (
              <div className="space-y-4">
                {/* Score Summary Banner */}
                <div className="p-4 bg-emerald-50 rounded-xl border border-emerald-200 flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-emerald-900">Total Score:</div>
                    <div className="text-2xl font-black text-emerald-950 font-mono">
                      {mcqReviewData.score} / 30 Marks
                    </div>
                  </div>
                  <div className="text-right text-xs">
                    <div className="font-bold text-emerald-800">
                      {mcqReviewData.correctCount} / {mcqReviewData.totalQuestions} Correct
                    </div>
                    <div className="text-slate-500">
                      Accuracy: {((mcqReviewData.correctCount / (mcqReviewData.totalQuestions || 1)) * 100).toFixed(0)}%
                    </div>
                  </div>
                </div>

                {/* 15 Questions Breakdown */}
                <div className="space-y-3">
                  {mcqReviewData.questions.map((q: any) => (
                    <div
                      key={q.questionId}
                      className={`p-3.5 rounded-xl border text-xs space-y-2 ${
                        q.isCorrect
                          ? 'border-emerald-200 bg-emerald-50/30'
                          : q.selectedOption !== null
                          ? 'border-red-200 bg-red-50/30'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-slate-900">
                          Q{q.orderNumber}. {q.title}
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            q.isCorrect
                              ? 'bg-emerald-100 text-emerald-800'
                              : q.selectedOption !== null
                              ? 'bg-red-100 text-red-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {q.isCorrect ? '+2 Marks' : '0 Marks'}
                        </span>
                      </div>

                      <p className="text-slate-600 text-[11px] whitespace-pre-wrap">{q.description}</p>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                        {q.options?.map((opt: string, idx: number) => {
                          const isTeamChoice = q.selectedOption === idx;
                          const isCorrectChoice = q.correctOption === idx;

                          let bg = 'bg-white border-slate-200 text-slate-700';
                          if (isCorrectChoice) {
                            bg = 'bg-emerald-100/70 border-emerald-300 font-bold text-emerald-950';
                          } else if (isTeamChoice && !isCorrectChoice) {
                            bg = 'bg-red-100/70 border-red-300 font-bold text-red-950 line-through';
                          }

                          return (
                            <div key={idx} className={`p-1.5 rounded-lg border text-[11px] flex items-center gap-1.5 ${bg}`}>
                              <span className="w-4 h-4 rounded-full flex items-center justify-center text-[9px] font-bold border shrink-0 bg-white">
                                {String.fromCharCode(65 + idx)}
                              </span>
                              <span className="truncate">{opt}</span>
                              {isCorrectChoice && <Check className="w-3 h-3 text-emerald-700 ml-auto shrink-0" />}
                              {isTeamChoice && !isCorrectChoice && <X className="w-3 h-3 text-red-700 ml-auto shrink-0" />}
                            </div>
                          );
                        })}
                      </div>

                      {q.explanation && (
                        <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-200 italic">
                          Explanation: {q.explanation}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
      {/* ROUND 3 TEAM-LEVEL EVALUATION MODAL (20 + 25 + 55 = 100) */}
      {r3ModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-6xl w-full border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
            <div className="flex items-center justify-between px-6 py-4 bg-slate-50 border-b border-slate-200">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-100 text-emerald-800">
                    ROUND 3 • 20 + 25 + 55 = 100 MARKS
                  </span>
                  {r3Detail?.isDraft && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                      DRAFT SAVED
                    </span>
                  )}
                  {r3Detail?.needsReview && (
                    <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-rose-100 text-rose-800">
                      NEEDS REVIEW ({r3Detail.rubricVersion})
                    </span>
                  )}
                </div>
                <h2 className="text-base font-bold text-slate-900 mt-1">
                  {r3Detail ? `${r3Detail.teamName} (${r3Detail.teamCode})` : 'Loading Round 3 Team Evaluation...'}
                </h2>
              </div>
              <button onClick={() => setR3ModalOpen(false)} className="text-slate-400 hover:text-slate-600 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            {r3DetailLoading || !r3Detail ? (
              <div className="py-20 text-center text-slate-400">
                <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
                <p className="text-xs">Loading Round 3 team cases and question evidence...</p>
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 min-h-0">
                {/* Left Column: Case 1, Case 2, Case 3 & Question Evidence */}
                <div className="lg:col-span-7 flex flex-col bg-slate-900 text-slate-200 overflow-hidden">
                  <div className="flex items-center justify-between px-4 py-2.5 bg-slate-950 border-b border-slate-800 text-xs">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => setR3LeftTab('cases')}
                        className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                          r3LeftTab === 'cases' ? 'bg-slate-800 text-emerald-400 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Cases &amp; Questions (3 / 6)
                      </button>
                      <button
                        type="button"
                        onClick={() => setR3LeftTab('archived')}
                        className={`px-3 py-1 rounded-lg font-medium transition cursor-pointer ${
                          r3LeftTab === 'archived' ? 'bg-slate-800 text-amber-400 font-bold' : 'text-slate-400 hover:text-white'
                        }`}
                      >
                        Archived Attempts ({r3Detail.archivedAttempts.length})
                      </button>
                    </div>
                    <span className="font-mono text-[10px] text-slate-400">
                      Rubric: {r3Detail.rubricVersion}
                    </span>
                  </div>

                  <div className="flex-1 overflow-y-auto p-4 space-y-4 text-xs">
                    {r3LeftTab === 'cases' ? (
                      r3Detail.cases.map((c) => (
                        <div key={c.caseNumber} className="rounded-xl border border-slate-800 bg-slate-950/70 p-3.5 space-y-3">
                          <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                            <div>
                              <span className="text-[10px] font-mono uppercase text-emerald-400 font-bold">
                                CASE {c.caseNumber} — {c.maxMarks} MARKS
                              </span>
                              <div className="text-sm font-bold text-white">{c.caseTitle}</div>
                            </div>
                            <span className="font-mono font-bold text-emerald-300 bg-emerald-950/60 border border-emerald-700/50 px-2.5 py-1 rounded-lg">
                              {c.score !== null ? `${c.score} / ${c.maxMarks}` : `Pending / ${c.maxMarks}`}
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            {c.questions.map((q) => (
                              <div key={q.questionId} className="p-3 rounded-lg bg-slate-900 border border-slate-800 space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold text-slate-100">{q.title}</span>
                                  <span className="font-mono text-[11px] text-slate-300 shrink-0">
                                    {q.score !== null ? `${q.score} / ${q.maxMarks}` : `Not Submitted / ${q.maxMarks}`}
                                  </span>
                                </div>
                                {q.sourceCode ? (
                                  <pre className="p-2 bg-black/60 rounded font-mono text-[11px] text-emerald-200 overflow-x-auto whitespace-pre-wrap">
                                    {q.sourceCode}
                                  </pre>
                                ) : (
                                  <div className="text-[11px] text-slate-500 italic">No submission recorded for this question.</div>
                                )}
                                {q.stdout && (
                                  <div className="text-[11px] font-mono text-slate-300">
                                    <span className="text-slate-500">Output: </span>{q.stdout}
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        </div>
                      ))
                    ) : r3Detail.archivedAttempts.length === 0 ? (
                      <div className="py-12 text-center text-slate-500 text-xs">
                        No archived Round 3 attempts recorded for this team.
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {r3Detail.archivedAttempts.map((a) => (
                          <div key={a.submissionId} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-between">
                            <div>
                              <div className="font-bold text-slate-200">
                                Attempt #{a.attemptNumber} • Case {a.caseNumber ?? '?'} — {a.questionTitle}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                Submitted {new Date(a.submittedAt).toLocaleString()} • {a.submissionStatus}
                              </div>
                            </div>
                            <span className="font-mono font-bold text-amber-300">
                              {a.score !== null && a.score !== undefined ? `${a.score} pts` : 'N/A'}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Right Column: Case-Level Grading Form (20 + 25 + 55 = 100) */}
                <div className="lg:col-span-5 p-5 space-y-4 bg-white overflow-y-auto text-xs">
                  <div className="border-b border-slate-100 pb-2">
                    <h3 className="font-bold text-slate-900 text-sm">Round 3 Case-Level Evaluation</h3>
                    <p className="text-[11px] text-slate-500">
                      Authoritative case maximums: Case 1 (20) + Case 2 (25) + Case 3 (55) = 100 Marks.
                    </p>
                  </div>

                  <div className="space-y-3 p-3.5 rounded-xl border border-emerald-100 bg-emerald-50/40">
                    <div>
                      <div className="flex justify-between font-bold text-slate-800 mb-1">
                        <span>Case 1 — Participant Performance Analysis</span>
                        <span className="font-mono text-emerald-800">{r3Case1} / 20</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        step={0.5}
                        value={r3Case1}
                        onChange={(e) => setR3Case1(Math.min(20, Math.max(0, Number(e.target.value) || 0)))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-bold text-slate-800 mb-1">
                        <span>Case 2 — Data Cleaning &amp; Submission Analysis</span>
                        <span className="font-mono text-emerald-800">{r3Case2} / 25</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        step={0.5}
                        value={r3Case2}
                        onChange={(e) => setR3Case2(Math.min(25, Math.max(0, Number(e.target.value) || 0)))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                      />
                    </div>

                    <div>
                      <div className="flex justify-between font-bold text-slate-800 mb-1">
                        <span>Case 3 — Event Intelligence &amp; Team Ranking</span>
                        <span className="font-mono text-emerald-800">{r3Case3} / 55</span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={55}
                        step={0.5}
                        value={r3Case3}
                        onChange={(e) => setR3Case3(Math.min(55, Math.max(0, Number(e.target.value) || 0)))}
                        className="w-full px-3 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                      />
                    </div>

                    <div className="pt-2 border-t border-emerald-200/70 flex items-center justify-between font-black text-emerald-950 text-sm">
                      <span>TOTAL ROUND 3 SCORE:</span>
                      <span className="font-mono text-base">
                        {Math.min(100, Math.round((Number(r3Case1) + Number(r3Case2) + Number(r3Case3)) * 100) / 100)} / 100
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-800 mb-1">Evaluator Feedback</label>
                    <textarea
                      rows={3}
                      value={r3Feedback}
                      onChange={(e) => setR3Feedback(e.target.value)}
                      placeholder="Optional evaluation notes for this team..."
                      className="w-full p-2.5 border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
                    />
                  </div>

                  {r3Detail.evaluatorName && (
                    <div className="text-[11px] text-slate-500">
                      Last evaluated by <strong>{r3Detail.evaluatorName}</strong>
                      {r3Detail.evaluatedAt ? ` on ${new Date(r3Detail.evaluatedAt).toLocaleString()}` : ''}
                    </div>
                  )}

                  <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={() => handleSaveR3Grade(false)}
                      disabled={r3Saving}
                      className="px-3.5 py-2 rounded-xl border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      Save Draft
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSaveR3Grade(true)}
                      disabled={r3Saving}
                      className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
                    >
                      {r3Saving ? 'Saving...' : 'Finalize Evaluation'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
