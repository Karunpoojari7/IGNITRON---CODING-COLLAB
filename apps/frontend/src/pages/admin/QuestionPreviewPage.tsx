import React, { useState, useEffect } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Edit3,
  CheckCircle2,
  AlertCircle,
  Code,
  Bug,
  ShieldCheck,
  Eye,
  AlertTriangle,
  RefreshCw,
  BookOpen,
  Layers,
  Clock,
  FileCode2,
} from 'lucide-react';
import { AdminNav } from '../../components/AdminNav';
import { questionAndArenaService } from '../../services/question-and-arena.service';
import { QuestionDto } from '@ignitron/shared';

function parseRoundNumber(roundSlug?: string, fallback?: number): number {
  if (roundSlug) {
    const match = roundSlug.match(/(\d+)/);
    if (match) {
      const n = parseInt(match[1], 10);
      if (n >= 1 && n <= 3) return n;
    }
  }
  return fallback || 1;
}

export const QuestionPreviewPage: React.FC = () => {
  const { roundSlug, questionId } = useParams<{ roundSlug?: string; questionId: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [question, setQuestion] = useState<QuestionDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeLangTab, setActiveLangTab] = useState<string>('javascript');
  const [viewTab, setViewTab] = useState<'ALL' | 'PARTICIPANT' | 'ADMIN'>('ALL');

  const routeRound = parseRoundNumber(roundSlug, question?.roundNumber);
  const searchQuery = searchParams.get('q') || '';
  const backUrl = `/admin/questions?round=${question?.roundNumber || routeRound}${
    searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''
  }`;

  useEffect(() => {
    let active = true;
    const loadQuestion = async () => {
      if (!questionId) {
        setError('Missing question ID in route.');
        setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const data = await questionAndArenaService.getAdminQuestion(questionId);
        if (!active) return;
        setQuestion(data);
        const defaultLang =
          data.language === 'typescript' ? 'javascript' : data.language || 'javascript';
        setActiveLangTab(defaultLang);
      } catch (err: any) {
        if (!active) return;
        setError(
          err?.message ||
            'Unable to load question details. It may have been deleted or you lack admin authorization.',
        );
      } finally {
        if (active) setLoading(false);
      }
    };
    loadQuestion();
    return () => {
      active = false;
    };
  }, [questionId]);

  const roundNumber = question?.roundNumber || routeRound;
  const roundLabel =
    roundNumber === 1
      ? 'Round 1: MCQ Arena'
      : roundNumber === 2
      ? 'Round 2: Bug Hunt Arena'
      : 'Round 3: Final Coding Arena';

  const supportedLanguages: string[] = (() => {
    const langs = question?.rubric?.supportedLanguages;
    if (Array.isArray(langs) && langs.length > 0) return langs;
    if (question?.language) {
      return [question.language === 'typescript' ? 'javascript' : question.language];
    }
    return ['javascript'];
  })();

  const activeStarterCode =
    question?.rubric?.languageStarterCodes?.[activeLangTab] ?? question?.starterCode ?? '';
  const activeReferenceSolution =
    question?.rubric?.languageSolutions?.[activeLangTab] ?? '';
  const activePlantedBugs = (() => {
    const langMap = question?.rubric?.languagePlantedBugs;
    if (langMap && typeof langMap === 'object' && Object.keys(langMap).length > 0) {
      return Array.isArray(langMap[activeLangTab]) ? langMap[activeLangTab] : [];
    }
    return question?.plantedBugs || [];
  })();

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-14">
      <AdminNav />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Breadcrumb & Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => navigate(backUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Question Bank</span>
            </button>

            <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
              <Link to={backUrl} className="hover:text-emerald-700 transition">
                Official Question Bank
              </Link>
              <span>/</span>
              <span className="text-emerald-800 font-semibold">{roundLabel}</span>
              {question && (
                <>
                  <span>/</span>
                  <span className="font-mono text-slate-700">Preview #{question.orderNumber}</span>
                </>
              )}
            </div>
          </div>

          {question && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  navigate(
                    `/admin/questions/round-${roundNumber}/${question.id}/edit${
                      searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ''
                    }`,
                  )
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-xs transition cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit Question</span>
              </button>
            </div>
          )}
        </div>

        {/* Loading State */}
        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600" />
            <p className="text-xs text-slate-500 font-medium">
              Loading full question preview...
            </p>
          </div>
        )}

        {/* Error / Not Found / Unauthorized State */}
        {!loading && error && (
          <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4 max-w-xl mx-auto">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Question Unavailable</h2>
              <p className="text-xs text-slate-600">{error}</p>
            </div>
            <button
              type="button"
              onClick={() => navigate(backUrl)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Return to Question Bank</span>
            </button>
          </div>
        )}

        {/* Question Preview Content */}
        {!loading && !error && question && (
          <div className="space-y-6">
            {/* Header Summary Card */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase bg-emerald-100 text-emerald-800 border border-emerald-200">
                  {roundNumber === 1 ? (
                    <BookOpen className="w-3.5 h-3.5" />
                  ) : roundNumber === 2 ? (
                    <Layers className="w-3.5 h-3.5" />
                  ) : (
                    <Clock className="w-3.5 h-3.5" />
                  )}
                  <span>{roundLabel}</span>
                </span>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase bg-slate-100 text-slate-800 border border-slate-200">
                  #{question.orderNumber}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase border ${
                    question.isActive
                      ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                      : 'bg-amber-100 text-amber-800 border-amber-300'
                  }`}
                >
                  {question.isActive ? '● PUBLISHED' : '○ DRAFT'}
                </span>
                <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold bg-slate-100 text-slate-800">
                  {question.marks} Marks
                </span>
                {question.caseNumber && (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase bg-blue-100 text-blue-800 border border-blue-200">
                    Case {question.caseNumber}
                  </span>
                )}
                {question.language && question.type !== 'MCQ' && (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase bg-purple-100 text-purple-800 border border-purple-200">
                    Primary: {question.language}
                  </span>
                )}
                {question.rubric?.difficulty && (
                  <span className="px-2.5 py-1 rounded-lg text-[11px] font-mono font-bold uppercase bg-amber-50 text-amber-800 border border-amber-200">
                    {question.rubric.difficulty}
                  </span>
                )}
              </div>

              <h1 className="text-xl sm:text-2xl font-extrabold text-emerald-950 tracking-tight">
                {question.title}
              </h1>

              {/* View Filter Tabs for Round 2 & Round 3 */}
              {question.type !== 'MCQ' && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => setViewTab('ALL')}
                    className={`px-3.5 py-1.5 rounded-lg border transition cursor-pointer ${
                      viewTab === 'ALL'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    Complete Admin View
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewTab('PARTICIPANT')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border transition cursor-pointer ${
                      viewTab === 'PARTICIPANT'
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>Participant-Facing Content</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewTab('ADMIN')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border transition cursor-pointer ${
                      viewTab === 'ADMIN'
                        ? 'bg-rose-600 text-white border-rose-600'
                        : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Administrator-Only Confidential</span>
                  </button>
                </div>
              )}
            </div>

            {/* Problem Statement / Mission Briefing */}
            {(viewTab === 'ALL' || viewTab === 'PARTICIPANT') && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                  {roundNumber === 2
                    ? 'Operational Mission Briefing & Instructions'
                    : roundNumber === 3
                    ? 'Problem Statement, Constraints & Specifications'
                    : 'Question Statement'}
                </h2>
                <div className="text-sm text-slate-800 whitespace-pre-wrap leading-relaxed bg-slate-50 p-4 rounded-xl border border-slate-200 font-sans">
                  {question.description}
                </div>
              </div>
            )}

            {/* ROUND 1 — MCQ OPTIONS & ADMIN EXPLANATION */}
            {question.type === 'MCQ' && (
              <div className="space-y-6">
                <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                  <h2 className="text-xs font-bold text-slate-700 uppercase tracking-wider">
                    Answer Choices
                  </h2>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(question.options || []).map((opt, idx) => {
                      const isCorrect = idx === question.correctOption;
                      return (
                        <div
                          key={idx}
                          className={`p-3.5 rounded-xl border flex items-start gap-3 text-sm ${
                            isCorrect
                              ? 'bg-emerald-50 border-emerald-400 text-emerald-950 font-semibold'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          <span
                            className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold border shrink-0 ${
                              isCorrect
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-white text-slate-700 border-slate-300'
                            }`}
                          >
                            {String.fromCharCode(65 + idx)}
                          </span>
                          <span className="flex-1 whitespace-pre-wrap">{opt}</span>
                          {isCorrect && (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Admin-Only Correct Answer & Explanation */}
                <div className="bg-white rounded-2xl border border-rose-200 p-6 shadow-xs space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-800 uppercase tracking-wider">
                    <ShieldCheck className="w-4 h-4 text-rose-600" />
                    <span>Administrator-Only Answer Key &amp; Explanation</span>
                  </div>
                  <div className="text-xs text-slate-700 space-y-2">
                    <div>
                      <span className="font-bold text-slate-900">Correct Option: </span>
                      <span className="px-2 py-0.5 rounded bg-emerald-100 text-emerald-900 font-mono font-bold">
                        Option{' '}
                        {question.correctOption !== null && question.correctOption !== undefined
                          ? String.fromCharCode(65 + question.correctOption)
                          : 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="font-bold text-slate-900 block mb-1">Explanation:</span>
                      <p className="bg-slate-50 p-3 rounded-xl border border-slate-200 whitespace-pre-wrap leading-relaxed">
                        {question.explanation || 'No explanation provided.'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ROUND 2 & 3 — CODE, OPTIONS (IF ANY), AND SAMPLE TESTS */}
            {question.type !== 'MCQ' && (
              <>
                {/* Language Switcher for Multi-Language Starter / Solution Inspection */}
                {(question.starterCode || supportedLanguages.length > 0) && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <Code className="w-4 h-4 text-emerald-600" />
                        <span>
                          {roundNumber === 2
                            ? 'Language Implementations & Starter Code'
                            : 'Starter Code Template'}
                        </span>
                      </h2>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {supportedLanguages.map((lang) => (
                          <button
                            key={lang}
                            type="button"
                            onClick={() => setActiveLangTab(lang)}
                            className={`px-3 py-1 rounded-lg text-[11px] font-mono font-bold uppercase border transition cursor-pointer ${
                              activeLangTab === lang
                                ? 'bg-emerald-600 text-white border-emerald-600'
                                : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                            }`}
                          >
                            {lang}
                          </button>
                        ))}
                      </div>
                    </div>

                    {(viewTab === 'ALL' || viewTab === 'PARTICIPANT') && activeStarterCode && (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-mono text-slate-500">
                          <span>Faulty / Starter Code ({activeLangTab})</span>
                          <span>{activeStarterCode.split('\n').length} Lines</span>
                        </div>
                        <div className="text-xs font-mono bg-slate-950 text-slate-200 p-4 rounded-xl overflow-x-auto max-h-96 leading-relaxed border border-slate-800">
                          {activeStarterCode.split('\n').map((lineText: string, idx: number) => (
                            <div key={idx} className="flex items-start px-2 py-0.5 hover:bg-slate-900/60">
                              <span className="w-8 shrink-0 text-right pr-3 select-none text-slate-600">
                                {idx + 1}
                              </span>
                              <span className="flex-1 whitespace-pre">{lineText}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {(viewTab === 'ALL' || viewTab === 'ADMIN') && activeReferenceSolution && (
                      <div className="space-y-1.5 pt-3 border-t border-slate-100">
                        <div className="flex items-center justify-between text-[11px] font-mono text-rose-700 font-bold">
                          <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck className="w-3.5 h-3.5" />
                            <span>Administrator-Only Reference Solution ({activeLangTab})</span>
                          </span>
                          <span>{activeReferenceSolution.split('\n').length} Lines</span>
                        </div>
                        <div className="text-xs font-mono bg-emerald-950 text-emerald-100 p-4 rounded-xl overflow-x-auto max-h-96 leading-relaxed border border-emerald-800">
                          {activeReferenceSolution.split('\n').map((lineText: string, idx: number) => (
                            <div key={idx} className="flex items-start px-2 py-0.5 hover:bg-emerald-900/40">
                              <span className="w-8 shrink-0 text-right pr-3 select-none text-emerald-500">
                                {idx + 1}
                              </span>
                              <span className="flex-1 whitespace-pre">{lineText}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                )}

                {/* Round 3 Structured Options (when present) */}
                {roundNumber === 3 && Array.isArray(question.options) && question.options.length > 0 && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                    <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <FileCode2 className="w-4 h-4 text-emerald-600" />
                      <span>Configured Code / Analysis Options ({question.options.length})</span>
                    </h2>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {question.options.map((opt: any, idx: number) => {
                        const isObj = typeof opt === 'object' && opt !== null;
                        const label = isObj ? opt.label || opt.key : opt;
                        const code = isObj ? opt.code : null;
                        const explanation = isObj ? opt.explanation : null;
                        const isCorrect = idx === question.correctOption;

                        return (
                          <div
                            key={idx}
                            className={`p-3.5 rounded-xl border space-y-2 text-xs ${
                              isCorrect && (viewTab === 'ALL' || viewTab === 'ADMIN')
                                ? 'bg-emerald-50 border-emerald-400'
                                : 'bg-slate-50 border-slate-200'
                            }`}
                          >
                            <div className="flex items-center justify-between font-bold text-slate-900">
                              <span>
                                Option {String.fromCharCode(65 + idx)}: {label}
                              </span>
                              {isCorrect && (viewTab === 'ALL' || viewTab === 'ADMIN') && (
                                <span className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-mono">
                                  ADMIN KEY
                                </span>
                              )}
                            </div>
                            {code && (
                              <pre className="p-2.5 rounded-lg bg-slate-950 text-slate-200 font-mono text-[11px] overflow-x-auto whitespace-pre-wrap">
                                {code}
                              </pre>
                            )}
                            {explanation && (viewTab === 'ALL' || viewTab === 'ADMIN') && (
                              <p className="text-[11px] text-slate-600 italic">{explanation}</p>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Visible Sample Test Cases */}
                {(viewTab === 'ALL' || viewTab === 'PARTICIPANT') && (
                  <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                    <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>
                        Visible Sample Test Cases ({question.sampleTestCases?.length || 0})
                      </span>
                    </h2>
                    {question.sampleTestCases && question.sampleTestCases.length > 0 ? (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {question.sampleTestCases.map((tc, idx) => (
                          <div
                            key={idx}
                            className="p-3.5 rounded-xl border border-slate-200 bg-slate-50 space-y-2 text-xs font-mono"
                          >
                            <div className="font-bold text-slate-700">Sample #{idx + 1}</div>
                            <div>
                              <span className="text-[10px] uppercase text-slate-400 font-bold block">
                                Standard Input (stdin):
                              </span>
                              <pre className="p-2 bg-white rounded border border-slate-200 text-slate-800 whitespace-pre-wrap">
                                {tc.stdin || '(empty)'}
                              </pre>
                            </div>
                            <div>
                              <span className="text-[10px] uppercase text-emerald-600 font-bold block">
                                Expected Output:
                              </span>
                              <pre className="p-2 bg-white rounded border border-slate-200 text-emerald-800 whitespace-pre-wrap">
                                {tc.expectedOutput}
                              </pre>
                            </div>
                            {tc.explanation && (
                              <p className="text-[11px] text-slate-500 font-sans italic">
                                {tc.explanation}
                              </p>
                            )}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <p className="text-xs text-slate-500">No visible sample test cases configured.</p>
                    )}
                  </div>
                )}

                {/* Administrator-Only Section: Planted Bugs, Hidden Tests, Rubric & Notes */}
                {(viewTab === 'ALL' || viewTab === 'ADMIN') && (
                  <div className="space-y-6">
                    {/* Planted Bugs (Round 2) */}
                    {roundNumber === 2 && (
                      <div className="bg-white rounded-2xl border border-rose-200 p-6 shadow-xs space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h2 className="text-xs font-bold text-rose-900 uppercase tracking-wider flex items-center gap-1.5">
                            <Bug className="w-4 h-4 text-rose-600" />
                            <span>
                              Administrator-Only Planted Defect Checklist — {activeLangTab.toUpperCase()} ({activePlantedBugs.length})
                            </span>
                          </h2>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {supportedLanguages.map((lang) => (
                              <button
                                key={lang}
                                type="button"
                                onClick={() => setActiveLangTab(lang)}
                                className={`px-2.5 py-0.5 rounded text-[10px] font-mono font-bold uppercase border transition cursor-pointer ${
                                  activeLangTab === lang
                                    ? 'bg-rose-600 text-white border-rose-600'
                                    : 'bg-rose-50 text-rose-800 border-rose-200 hover:bg-rose-100'
                                }`}
                              >
                                {lang}
                              </button>
                            ))}
                          </div>
                        </div>
                        {activePlantedBugs.length > 0 ? (
                          <div className="space-y-2.5">
                            {activePlantedBugs.map((bug: any, idx: number) => (
                              <div
                                key={bug.key || idx}
                                className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-200 text-xs space-y-2"
                              >
                                <div className="flex items-center justify-between font-bold flex-wrap gap-2">
                                  <span className="font-mono text-rose-950">
                                    #{idx + 1} {bug.name || bug.key} ({activeLangTab.toUpperCase()} Line {bug.lineNumber}
                                    {bug.startOffset !== undefined && bug.endOffset !== undefined
                                      ? ` • Offsets ${bug.startOffset}..${bug.endOffset}`
                                      : ''}
                                    )
                                  </span>
                                  <span className="px-2 py-0.5 rounded bg-rose-200 text-rose-900 font-mono text-[10px]">
                                    {bug.marks ?? 5} Marks
                                  </span>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-2 font-mono text-[11px]">
                                  <div>
                                    <span className="text-[10px] uppercase text-rose-600 font-bold block">
                                      Faulty Expression ({activeLangTab.toUpperCase()}):
                                    </span>
                                    <pre className="p-2 bg-white rounded border border-rose-300 text-rose-900 whitespace-pre-wrap">
                                      {bug.expression}
                                    </pre>
                                  </div>
                                  <div>
                                    <span className="text-[10px] uppercase text-emerald-600 font-bold block">
                                      Reference Repair ({activeLangTab.toUpperCase()}):
                                    </span>
                                    <pre className="p-2 bg-white rounded border border-emerald-300 text-emerald-900 whitespace-pre-wrap">
                                      {bug.correctedExpression || '(not specified)'}
                                    </pre>
                                  </div>
                                </div>
                                <p className="text-slate-700">
                                  <strong>Root Cause:</strong> {bug.description}
                                </p>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-rose-700 bg-rose-50 p-3 rounded-xl border border-rose-200">
                            No planted bugs configured for <strong>{activeLangTab.toUpperCase()}</strong>.
                          </p>
                        )}
                      </div>
                    )}

                    {/* Hidden & Edge-Case Tests */}
                    <div className="bg-white rounded-2xl border border-amber-200 p-6 shadow-xs space-y-3">
                      <h2 className="text-xs font-bold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <span>
                          Administrator-Only Hidden &amp; Edge-Case Tests ({question.hiddenTestCases?.length || 0})
                        </span>
                      </h2>
                      {question.hiddenTestCases && question.hiddenTestCases.length > 0 ? (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          {question.hiddenTestCases.map((tc: any, idx) => (
                            <div
                              key={idx}
                              className="p-3.5 rounded-xl border border-amber-200 bg-amber-50/40 space-y-2 text-xs font-mono"
                            >
                              <div className="flex items-center justify-between font-bold text-amber-950">
                                <span>Hidden Test #{idx + 1}</span>
                                <span className="px-2 py-0.5 rounded text-[10px] bg-amber-200 text-amber-900">
                                  {tc.marks || 10} pts {tc.isEdgeCase ? '• Edge Case' : ''}
                                </span>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase text-slate-400 font-bold block">
                                  Hidden Input (stdin):
                                </span>
                                <pre className="p-2 bg-white rounded border border-amber-200 text-slate-800 whitespace-pre-wrap">
                                  {tc.stdin || '(empty)'}
                                </pre>
                              </div>
                              <div>
                                <span className="text-[10px] uppercase text-amber-700 font-bold block">
                                  Expected Output:
                                </span>
                                <pre className="p-2 bg-white rounded border border-amber-200 text-amber-900 whitespace-pre-wrap">
                                  {tc.expectedOutput}
                                </pre>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500">No hidden test cases configured.</p>
                      )}
                    </div>

                    {/* Internal Notes & Rubric */}
                    <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                      <h2 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                        <ShieldCheck className="w-4 h-4 text-slate-600" />
                        <span>Rubric &amp; Internal Solution Notes (Admin Only)</span>
                      </h2>
                      {question.explanation && (
                        <pre className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200 font-mono">
                          {question.explanation}
                        </pre>
                      )}
                      {question.rubric && (
                        <div className="text-xs text-slate-700 bg-slate-50 p-3.5 rounded-xl border border-slate-200 font-mono">
                          <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">
                            Evaluation Rubric Metadata:
                          </span>
                          <pre className="whitespace-pre-wrap overflow-x-auto text-[11px]">
                            {JSON.stringify(
                              Object.fromEntries(
                                Object.entries(question.rubric).filter(
                                  ([k]) =>
                                    k !== 'languageStarterCodes' &&
                                    k !== 'languageSolutions' &&
                                    k !== 'languagePlantedBugs',
                                ),
                              ),
                              null,
                              2,
                            )}
                          </pre>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        )}
      </main>
    </div>
  );
};
