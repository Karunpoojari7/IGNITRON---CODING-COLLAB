import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { questionAndArenaService } from '../../services/question-and-arena.service';
import { QuestionDto } from '@ignitron/shared';
import {
  HelpCircle,
  Plus,
  Trash2,
  Edit3,
  CheckCircle2,
  RefreshCw,
  BookOpen,
  Layers,
  Clock,
  Sparkles,
  AlertCircle,
  X,
  Code,
  Bug,
  Eye,
  Search,
} from 'lucide-react';

export const QuestionManagementPage: React.FC = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialRoundParam = Number(searchParams.get('round'));
  const activeRound =
    initialRoundParam === 2 || initialRoundParam === 3 ? initialRoundParam : 1;
  const searchTerm = searchParams.get('q') || '';

  const [questions, setQuestions] = useState<QuestionDto[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const setActiveRound = (round: number) => {
    const next = new URLSearchParams(searchParams);
    next.set('round', String(round));
    setSearchParams(next);
  };

  const setSearchTerm = (val: string) => {
    const next = new URLSearchParams(searchParams);
    if (val) {
      next.set('q', val);
    } else {
      next.delete('q');
    }
    setSearchParams(next, { replace: true });
  };

  const fetchQuestions = async () => {
    setLoading(true);
    try {
      const data = await questionAndArenaService.listAdminQuestions(activeRound, undefined, true);
      setQuestions(data);
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to load questions.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchQuestions();
  }, [activeRound]);

  const handleSeedQuestions = async () => {
    if (
      !confirm(
        'Populate the default official question bank for IGNITRON 2K26? (15 MCQs for Round 1, Bug Hunt problem for Round 2, and 3 Cases for Round 3).',
      )
    ) {
      return;
    }
    setActionLoading(true);
    setFeedback(null);
    try {
      const res = await questionAndArenaService.seedQuestions();
      setFeedback({ type: 'success', message: res.message });
      await fetchQuestions();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to seed question bank.' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleTogglePublish = async (q: QuestionDto) => {
    const nextStatus = !q.isActive;
    setActionLoading(true);
    setFeedback(null);
    try {
      await questionAndArenaService.togglePublish(q.id, nextStatus);
      setFeedback({
        type: 'success',
        message: `Question "${q.title}" ${
          nextStatus ? 'published to participants' : 'unpublished (draft)'
        }.`,
      });
      await fetchQuestions();
    } catch (err: any) {
      setFeedback({
        type: 'error',
        message: err?.message || 'Failed to update publication status.',
      });
    } finally {
      setActionLoading(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (
      !confirm(
        'Are you sure you want to delete this question? Questions with participant submissions cannot be deleted.',
      )
    ) {
      return;
    }
    setActionLoading(true);
    try {
      await questionAndArenaService.deleteQuestion(id);
      setFeedback({ type: 'success', message: 'Question deleted.' });
      await fetchQuestions();
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to delete question.' });
    } finally {
      setActionLoading(false);
    }
  };

  const filteredQuestions = useMemo(() => {
    if (!searchTerm.trim()) return questions;
    const qLower = searchTerm.toLowerCase();
    return questions.filter(
      (q) =>
        q.title.toLowerCase().includes(qLower) ||
        q.description.toLowerCase().includes(qLower) ||
        String(q.orderNumber).includes(qLower),
    );
  }, [questions, searchTerm]);

  const querySuffix = searchTerm ? `?q=${encodeURIComponent(searchTerm)}` : '';

  const goToCreate = () => {
    navigate(`/admin/questions/round-${activeRound}/new${querySuffix}`);
  };

  const goToPreview = (q: QuestionDto) => {
    const r = q.roundNumber || activeRound;
    navigate(`/admin/questions/round-${r}/${q.id}${querySuffix}`);
  };

  const goToEdit = (q: QuestionDto) => {
    const r = q.roundNumber || activeRound;
    navigate(`/admin/questions/round-${r}/${q.id}/edit${querySuffix}`);
  };

  return (
    <div className="min-h-screen bg-[#f8faf9] pb-16">
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6 pt-4">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-200 pb-5">
          <div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-emerald-950 flex items-center gap-3">
              <span>Question Management</span>
              <span className="px-2.5 py-0.5 rounded-full text-xs font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-300">
                Official Bank
              </span>
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 mt-1">
              Curate and configure problem statements, multiple-choice options, faulty codebases, and multi-case final coding challenges.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0 flex-nowrap">
            <button
              onClick={handleSeedQuestions}
              disabled={actionLoading}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-bold rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition shadow-xs disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-emerald-600" />
              <span>Seed Official Bank</span>
            </button>
            <button
              onClick={goToCreate}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 transition shadow-xs whitespace-nowrap cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{activeRound === 2 ? 'Add Mission' : 'Add Question'}</span>
            </button>
          </div>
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
            <button
              onClick={() => setFeedback(null)}
              className="text-slate-400 hover:text-slate-600 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Round Switcher Tabs */}
        <div className="flex border-b border-slate-200 gap-2 overflow-x-auto">
          <button
            onClick={() => setActiveRound(1)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeRound === 1
                ? 'border-emerald-600 text-emerald-900 bg-emerald-50/50 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <BookOpen className="w-4 h-4 text-emerald-600" />
            <span>Round 1: MCQ Arena (15 Questions × 2 Marks = 30)</span>
          </button>
          <button
            onClick={() => setActiveRound(2)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeRound === 2
                ? 'border-emerald-600 text-emerald-900 bg-emerald-50/50 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Layers className="w-4 h-4 text-emerald-600" />
            <span>Round 2: Bug Hunt Arena (100 Marks Rubric)</span>
          </button>
          <button
            onClick={() => setActiveRound(3)}
            className={`flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-bold border-b-2 transition whitespace-nowrap cursor-pointer ${
              activeRound === 3
                ? 'border-emerald-600 text-emerald-900 bg-emerald-50/50 rounded-t-lg'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            <Clock className="w-4 h-4 text-emerald-600" />
            <span>Round 3: Final Coding (100 Marks: 20 + 25 + 55)</span>
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={`Search Round ${activeRound} questions by title, prompt, or #...`}
              className="w-full pl-8 pr-8 py-2 bg-white border border-slate-200 rounded-xl text-xs focus:outline-none focus:border-emerald-500"
            />
            {searchTerm && (
              <button
                type="button"
                onClick={() => setSearchTerm('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
          <span className="text-xs text-slate-500 font-mono">
            Showing {filteredQuestions.length} of {questions.length} items
          </span>
        </div>

        {/* Round 2 Rubric Banner */}
        {activeRound === 2 && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <Bug className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                <strong>Round 2 Bug Hunt Rubric:</strong> Defect Identification (20 pts) + Test Correctness (50 pts) + Edge Cases (20 pts) + Code Quality &amp; Architecture (10 pts) = <strong>100 Total Marks</strong>.
              </span>
            </div>
            <span className="font-mono font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-md border border-emerald-200 shrink-0 self-start sm:self-auto">
              100 Max Points
            </span>
          </div>
        )}

        {/* Round 3 Scoring Rubric Information Banner */}
        {activeRound === 3 && (
          <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200/80 text-xs text-emerald-950 flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-700 shrink-0" />
              <span>
                <strong>Round 3 Tournament Rubric:</strong> Case 1: Participant Performance Analysis (20 pts) + Case 2: Data Cleaning and Submission Analysis (25 pts) + Case 3: Event Intelligence and Team Ranking (55 pts) = <strong>100 Total Marks</strong>.
              </span>
            </div>
            <span className="font-mono font-bold text-emerald-800 bg-white px-2 py-0.5 rounded-md border border-emerald-200 shrink-0 self-start sm:self-auto">
              100 Max Points
            </span>
          </div>
        )}

        {/* Content List */}
        {loading ? (
          <div className="py-16 text-center text-slate-400">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto mb-2 text-emerald-600" />
            <p className="text-xs">Loading competition questions...</p>
          </div>
        ) : filteredQuestions.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-4">
            <HelpCircle className="w-10 h-10 text-slate-300 mx-auto" />
            <div className="max-w-sm mx-auto">
              <h3 className="text-sm font-bold text-slate-800">
                {questions.length === 0
                  ? `No questions found for Round ${activeRound}`
                  : 'No matching questions'}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                {questions.length === 0
                  ? 'Click "Seed Official Bank" above to populate the official 15 MCQs, bug hunt codebase, and final coding challenges automatically.'
                  : 'Try clearing your search filter.'}
              </p>
            </div>
            {questions.length === 0 && (
              <button
                onClick={handleSeedQuestions}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Seed Official Bank Now</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              {filteredQuestions.map((q) => (
                <div
                  key={q.id}
                  className={`bg-white rounded-xl border p-5 shadow-xs transition ${
                    q.isActive
                      ? 'border-slate-200 hover:border-emerald-300'
                      : 'border-amber-200 bg-amber-50/20'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="space-y-1.5 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                          #{q.orderNumber}
                        </span>

                        {(activeRound === 2 || !q.isActive) && (
                          <span
                            className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase border ${
                              q.isActive
                                ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                : 'bg-amber-100 text-amber-800 border-amber-300'
                            }`}
                          >
                            {q.isActive ? '● PUBLISHED' : '○ DRAFT'}
                          </span>
                        )}

                        {activeRound === 2 && (
                          <>
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase ${
                                (q.rubric?.difficulty || 'MEDIUM') === 'EASY'
                                  ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                  : (q.rubric?.difficulty || 'MEDIUM') === 'HARD'
                                  ? 'bg-rose-50 text-rose-700 border border-rose-200'
                                  : 'bg-amber-50 text-amber-700 border border-amber-200'
                              }`}
                            >
                              {q.rubric?.difficulty || 'MEDIUM'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-purple-100 text-purple-800 border border-purple-200 uppercase">
                              {q.language || 'javascript'}
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-rose-50 text-rose-700 border border-rose-200 flex items-center gap-1">
                              <Bug className="w-3 h-3" />
                              {q.plantedBugs?.length || 0} Planted Bugs
                            </span>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-slate-100 text-slate-700">
                              {q.sampleTestCases?.length || 0} Sample /{' '}
                              {q.hiddenTestCases?.length || 0} Hidden Tests
                            </span>
                          </>
                        )}

                        {q.caseNumber && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200">
                            Case {q.caseNumber}{activeRound === 3 ? ` (Max ${q.caseNumber === 1 ? 20 : q.caseNumber === 2 ? 25 : 55} pts)` : ''}
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-slate-100 text-slate-700">
                          {activeRound === 3 && q.caseNumber
                            ? `${q.marks} pts in Case ${q.caseNumber}`
                            : `${q.marks} Marks`}
                        </span>
                        {activeRound === 3 && (
                          <>
                            <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                              {q.rubric?.format === 'SELECT_CODE' ? 'SELECT CODE' : 'WRITE CODE'}
                            </span>
                            {q.rubric?.technology && (
                              <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-bold bg-amber-100 text-amber-800 border border-amber-200">
                                {q.rubric.technology}
                              </span>
                            )}
                          </>
                        )}
                        {q.type !== 'MCQ' && activeRound !== 2 && q.language && (
                          <span className="px-2 py-0.5 rounded-md text-[10px] font-mono bg-purple-100 text-purple-800 uppercase">
                            {q.language}
                          </span>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-emerald-950">{q.title}</h3>
                      <p className="text-xs text-slate-600 line-clamp-2 leading-relaxed whitespace-pre-wrap">
                        {q.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                      {/* Full-page Preview / View for ALL rounds */}
                      <button
                        onClick={() => goToPreview(q)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:text-emerald-700 hover:border-emerald-300 text-xs font-semibold transition cursor-pointer"
                        title="Open full-page preview"
                      >
                        <Eye className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Preview</span>
                      </button>

                      {/* Round 2 Toggle Publish / Unpublish */}
                      {activeRound === 2 && (
                        <button
                          onClick={() => handleTogglePublish(q)}
                          disabled={actionLoading}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer ${
                            q.isActive
                              ? 'border-amber-300 text-amber-800 bg-amber-50 hover:bg-amber-100'
                              : 'border-emerald-300 text-emerald-800 bg-emerald-50 hover:bg-emerald-100'
                          }`}
                          title={q.isActive ? 'Unpublish mission' : 'Publish mission to participants'}
                        >
                          {q.isActive ? 'Unpublish' : 'Publish'}
                        </button>
                      )}

                      {/* Full-page Edit for ALL rounds */}
                      <button
                        onClick={() => goToEdit(q)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-slate-700 hover:text-emerald-700 hover:border-emerald-300 text-xs font-semibold transition cursor-pointer"
                        title="Open full-page editor"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>

                      <button
                        onClick={() => handleDelete(q.id)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:text-red-700 hover:border-red-300 transition cursor-pointer"
                        title="Delete question"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>

                  {/* MCQ Options Display */}
                  {q.type === 'MCQ' && q.options && (
                    <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      {q.options.map((opt, idx) => (
                        <div
                          key={idx}
                          className={`p-2 rounded-lg border flex items-center gap-2 ${
                            idx === q.correctOption
                              ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950 font-medium'
                              : 'bg-slate-50/60 border-slate-200 text-slate-700'
                          }`}
                        >
                          <span className="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border shrink-0 bg-white">
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="truncate">{opt}</span>
                          {idx === q.correctOption && (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 ml-auto shrink-0" />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Starter code snippet preview */}
                  {q.starterCode && (
                    <div className="mt-3 pt-3 border-t border-slate-100">
                      <div className="text-[11px] font-bold text-slate-500 mb-1 flex items-center gap-1.5">
                        <Code className="w-3.5 h-3.5" />
                        <span>
                          {activeRound === 2 ? 'Faulty Starter Code:' : 'Starter Code Template:'}
                        </span>
                      </div>
                      <pre className="text-[11px] font-mono bg-slate-900 text-slate-200 p-2.5 rounded-lg overflow-x-auto max-h-28">
                        {q.starterCode.slice(0, 300)}...
                      </pre>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
