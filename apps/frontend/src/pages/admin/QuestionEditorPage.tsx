import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useParams, useNavigate, useSearchParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Save,
  Eye,
  Plus,
  Trash2,
  Bug,
  CheckCircle2,
  AlertTriangle,
  AlertCircle,
  RefreshCw,
  X,
  ShieldCheck,
} from 'lucide-react';
import { AdminNav } from '../../components/AdminNav';
import { questionAndArenaService } from '../../services/question-and-arena.service';
import {
  QuestionDto,
  QuestionType,
  CreateQuestionDto,
  BugHuntPlantedBug,
  TestCaseDto,
} from '@ignitron/shared';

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

export const QuestionEditorPage: React.FC = () => {
  const { roundSlug, questionId } = useParams<{ roundSlug?: string; questionId?: string }>();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const isCreateMode = !questionId || questionId === 'new';
  const initialRound = parseRoundNumber(roundSlug, 1);
  const searchQuery = searchParams.get('q') || '';

  const [loading, setLoading] = useState(!isCreateMode);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; message: string } | null>(
    null,
  );

  const [editingQuestion, setEditingQuestion] = useState<QuestionDto | null>(null);

  // Form fields
  const [formRound, setFormRound] = useState<number>(initialRound);
  const [formType, setFormType] = useState<QuestionType>(
    initialRound === 1 ? 'MCQ' : initialRound === 2 ? 'BUG_HUNT' : 'CODING_CASE',
  );
  const [formOrder, setFormOrder] = useState<number>(1);
  const [formCaseNumber, setFormCaseNumber] = useState<number>(1);
  const [formTitle, setFormTitle] = useState<string>('');
  const [formDescription, setFormDescription] = useState<string>('');
  const [formMarks, setFormMarks] = useState<number>(
    initialRound === 1 ? 2 : initialRound === 2 ? 100 : 25,
  );
  const [formOptions, setFormOptions] = useState<string[]>(['Option A', 'Option B', 'Option C', 'Option D']);
  const [formCorrectOption, setFormCorrectOption] = useState<number>(0);
  const [formExplanation, setFormExplanation] = useState<string>('');
  const [formStarterCode, setFormStarterCode] = useState<string>('');
  const [formLanguage, setFormLanguage] = useState<string>(
    initialRound === 2 ? 'javascript' : 'python',
  );

  // Extended Round 2 & 3 fields
  const [formDifficulty, setFormDifficulty] = useState<string>('MEDIUM');
  const [formIsActive, setFormIsActive] = useState<boolean>(true);
  const [formPlantedBugs, setFormPlantedBugs] = useState<BugHuntPlantedBug[]>([]);
  const [formSampleTestCases, setFormSampleTestCases] = useState<TestCaseDto[]>(
    isCreateMode
      ? [{ stdin: '', expectedOutput: '', explanation: 'Standard sample test case' }]
      : [],
  );
  const [formHiddenTestCases, setFormHiddenTestCases] = useState<
    (TestCaseDto & { isEdgeCase?: boolean })[]
  >(
    isCreateMode
      ? [
          { stdin: '', expectedOutput: '', marks: 25, isEdgeCase: false },
          { stdin: '', expectedOutput: '', marks: 25, isEdgeCase: true },
        ]
      : [],
  );
  const [formSupportedLanguages, setFormSupportedLanguages] = useState<string[]>(['javascript']);
  const [formLanguageStarterCodes, setFormLanguageStarterCodes] = useState<Record<string, string>>(
    {},
  );
  const [formLanguageSolutions, setFormLanguageSolutions] = useState<Record<string, string>>({});
  const [formLanguagePlantedBugs, setFormLanguagePlantedBugs] = useState<
    Record<string, BugHuntPlantedBug[]>
  >({});
  const [activeStarterLangTab, setActiveStarterLangTab] = useState<string>('javascript');
  const [activeSolutionLangTab, setActiveSolutionLangTab] = useState<string>('javascript');

  // Snapshot for dirty-state detection
  const initialSnapshotRef = useRef<string>('');

  // Interactive Code Selection for Planted Bugs
  const starterCodeTextareaRef = useRef<HTMLTextAreaElement>(null);
  const [codeSelectionInfo, setCodeSelectionInfo] = useState<{
    text: string;
    line: number;
    startOffset: number;
    endOffset: number;
  } | null>(null);

  const currentSnapshot = useMemo(
    () =>
      JSON.stringify({
        formRound,
        formType,
        formOrder,
        formCaseNumber,
        formTitle,
        formDescription,
        formMarks,
        formOptions,
        formCorrectOption,
        formExplanation,
        formStarterCode,
        formLanguage,
        formDifficulty,
        formIsActive,
        formPlantedBugs,
        formSampleTestCases,
        formHiddenTestCases,
        formSupportedLanguages,
        formLanguageStarterCodes,
        formLanguageSolutions,
        formLanguagePlantedBugs,
      }),
    [
      formRound,
      formType,
      formOrder,
      formCaseNumber,
      formTitle,
      formDescription,
      formMarks,
      formOptions,
      formCorrectOption,
      formExplanation,
      formStarterCode,
      formLanguage,
      formDifficulty,
      formIsActive,
      formPlantedBugs,
      formSampleTestCases,
      formHiddenTestCases,
      formSupportedLanguages,
      formLanguageStarterCodes,
      formLanguageSolutions,
      formLanguagePlantedBugs,
    ],
  );

  const isDirty = Boolean(
    !loading && initialSnapshotRef.current && currentSnapshot !== initialSnapshotRef.current,
  );

  // Warn before browser tab close / reload when unsaved changes exist
  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!isDirty) return;
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [isDirty]);

  // Load question when editing, or initialize baseline snapshot when creating
  useEffect(() => {
    let active = true;

    const init = async () => {
      if (isCreateMode) {
        setLoading(false);
        setLoadError(null);
        // Fetch current list count to set sensible next order number
        try {
          const existing = await questionAndArenaService.listAdminQuestions(initialRound);
          if (!active) return;
          setFormOrder(existing.length + 1);
          if (initialRound === 3) {
            setFormCaseNumber(Math.min(3, existing.length + 1));
          }
        } catch {
          // Non-fatal
        }
        return;
      }

      setLoading(true);
      setLoadError(null);
      try {
        const q = await questionAndArenaService.getAdminQuestion(questionId!);
        if (!active) return;
        setEditingQuestion(q);
        const rNum = q.roundNumber || initialRound;
        const resolvedLang =
          q.language === 'typescript' ? 'javascript' : q.language || 'javascript';
        const rubricLangs =
          Array.isArray(q.rubric?.supportedLanguages) && q.rubric.supportedLanguages.length > 0
            ? q.rubric.supportedLanguages
            : [resolvedLang];
        const starterMap = {
          ...(q.rubric?.languageStarterCodes || {}),
          [resolvedLang]: q.rubric?.languageStarterCodes?.[resolvedLang] || q.starterCode || '',
        };
        const solutionMap = { ...(q.rubric?.languageSolutions || {}) };
        const rawLangBugs: Record<string, BugHuntPlantedBug[]> = q.rubric?.languagePlantedBugs
          ? JSON.parse(JSON.stringify(q.rubric.languagePlantedBugs))
          : {};
        if (
          (!rawLangBugs[resolvedLang] || rawLangBugs[resolvedLang].length === 0) &&
          Array.isArray(q.plantedBugs) &&
          q.plantedBugs.length > 0
        ) {
          rawLangBugs[resolvedLang] = JSON.parse(JSON.stringify(q.plantedBugs));
        }

        const opts =
          q.options && q.options.length
            ? q.options.map((o: any) =>
                typeof o === 'object' && o !== null ? JSON.stringify(o) : String(o),
              )
            : ['', '', '', ''];

        setFormRound(rNum);
        setFormType(q.type);
        setFormOrder(q.orderNumber);
        setFormCaseNumber(q.caseNumber || 1);
        setFormTitle(q.title);
        setFormDescription(q.description);
        setFormMarks(q.marks);
        setFormOptions(opts);
        setFormCorrectOption(q.correctOption ?? 0);
        setFormExplanation(q.explanation || '');
        setFormStarterCode(q.starterCode || '');
        setFormLanguage(resolvedLang);
        setFormDifficulty(q.rubric?.difficulty || 'MEDIUM');
        setFormIsActive(q.isActive ?? true);
        setFormPlantedBugs(q.plantedBugs ? JSON.parse(JSON.stringify(q.plantedBugs)) : []);
        setFormSampleTestCases(
          q.sampleTestCases ? JSON.parse(JSON.stringify(q.sampleTestCases)) : [],
        );
        setFormHiddenTestCases(
          q.hiddenTestCases ? JSON.parse(JSON.stringify(q.hiddenTestCases)) : [],
        );
        setFormSupportedLanguages(rubricLangs);
        setFormLanguageStarterCodes(starterMap);
        setFormLanguageSolutions(solutionMap);
        setFormLanguagePlantedBugs(rawLangBugs);
        setActiveStarterLangTab(resolvedLang);
        setActiveSolutionLangTab(resolvedLang);

        initialSnapshotRef.current = JSON.stringify({
          formRound: rNum,
          formType: q.type,
          formOrder: q.orderNumber,
          formCaseNumber: q.caseNumber || 1,
          formTitle: q.title,
          formDescription: q.description,
          formMarks: q.marks,
          formOptions: opts,
          formCorrectOption: q.correctOption ?? 0,
          formExplanation: q.explanation || '',
          formStarterCode: q.starterCode || '',
          formLanguage: resolvedLang,
          formDifficulty: q.rubric?.difficulty || 'MEDIUM',
          formIsActive: q.isActive ?? true,
          formPlantedBugs: q.plantedBugs || [],
          formSampleTestCases: q.sampleTestCases || [],
          formHiddenTestCases: q.hiddenTestCases || [],
          formSupportedLanguages: rubricLangs,
          formLanguageStarterCodes: starterMap,
          formLanguageSolutions: solutionMap,
          formLanguagePlantedBugs: rawLangBugs,
        });
      } catch (err: any) {
        if (!active) return;
        setLoadError(
          err?.message ||
            'Unable to load question for editing. It may have been deleted or you lack admin authorization.',
        );
      } finally {
        if (active) setLoading(false);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [questionId, isCreateMode, initialRound]);

  // Capture initial snapshot after create-mode defaults stabilize
  useEffect(() => {
    if (isCreateMode && !loading && !initialSnapshotRef.current) {
      initialSnapshotRef.current = currentSnapshot;
    }
  }, [isCreateMode, loading, currentSnapshot]);

  const backUrl = `/admin/questions?round=${formRound}${
    searchQuery ? `&q=${encodeURIComponent(searchQuery)}` : ''
  }`;

  const confirmLeaveIfDirty = (targetUrl: string) => {
    if (isDirty) {
      const ok = window.confirm(
        'You have unsaved changes. Are you sure you want to leave and discard them?',
      );
      if (!ok) return;
    }
    navigate(targetUrl);
  };

  // Interactive Bug Capture Helpers
  const handleStarterCodeSelect = () => {
    const el = starterCodeTextareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    if (start !== undefined && end !== undefined && start !== end) {
      const selected = el.value.substring(start, end).trim();
      if (selected) {
        const textBefore = el.value.substring(0, start);
        const line = textBefore.split('\n').length;
        setCodeSelectionInfo({
          text: selected,
          line,
          startOffset: start,
          endOffset: end,
        });
      }
    } else {
      setCodeSelectionInfo(null);
    }
  };

  const syncOffsetsInBugs = (bugs: BugHuntPlantedBug[], code: string): BugHuntPlantedBug[] =>
    bugs.map((bug) => {
      if (!bug.expression) {
        return { ...bug, startOffset: undefined, endOffset: undefined };
      }
      if (
        bug.startOffset !== undefined &&
        code.substring(bug.startOffset, bug.startOffset + bug.expression.length) === bug.expression
      ) {
        return bug;
      }
      const newIdx = code.indexOf(bug.expression);
      if (newIdx !== -1) {
        const newLine = code.substring(0, newIdx).split('\n').length;
        return {
          ...bug,
          lineNumber: newLine,
          startOffset: newIdx,
          endOffset: newIdx + bug.expression.length,
        };
      }
      return { ...bug, startOffset: undefined, endOffset: undefined };
    });

  const handleStarterCodeChange = (newCode: string, targetLang?: string) => {
    const lang = (targetLang || formLanguage).toLowerCase();
    if (lang === formLanguage.toLowerCase()) {
      setFormStarterCode(newCode);
    }
    if (formType === 'BUG_HUNT') {
      setFormLanguageStarterCodes((prev) => ({ ...prev, [lang]: newCode }));
      setFormLanguagePlantedBugs((prev) => {
        const currentLangBugs = prev[lang] || [];
        if (currentLangBugs.length === 0) return prev;
        const synced = syncOffsetsInBugs(currentLangBugs, newCode);
        if (lang === formLanguage.toLowerCase()) {
          setFormPlantedBugs(synced);
        }
        return { ...prev, [lang]: synced };
      });
    }
  };

  // Canonical list of logical bugs (union across primary & active language)
  const logicalBugList = useMemo(() => {
    const activeBugs = formLanguagePlantedBugs[activeStarterLangTab] || [];
    const primaryBugs = formLanguagePlantedBugs[formLanguage] || formPlantedBugs || [];
    const base = primaryBugs.length >= activeBugs.length ? primaryBugs : activeBugs;
    return base;
  }, [formLanguagePlantedBugs, activeStarterLangTab, formLanguage, formPlantedBugs]);

  const handleAddBugFromSelection = () => {
    if (!codeSelectionInfo) return;
    const nextIdx = logicalBugList.length;
    const newBugKey = `BUG_${nextIdx + 1}_${Date.now().toString().slice(-4)}`;
    const newBugTitle = `Defect #${nextIdx + 1}`;
    const newBugDesc = `Logical defect #${nextIdx + 1}`;

    setFormLanguagePlantedBugs((prev) => {
      const next = { ...prev };
      for (const lang of formSupportedLanguages) {
        const existingForLang = [...(next[lang] || [])];
        if (lang === activeStarterLangTab) {
          existingForLang.push({
            key: newBugKey,
            name: newBugTitle,
            description: newBugDesc,
            lineNumber: codeSelectionInfo.line,
            expression: codeSelectionInfo.text,
            startOffset: codeSelectionInfo.startOffset,
            endOffset: codeSelectionInfo.endOffset,
            correctedExpression: '',
            notes: '',
            marks: 5,
            acceptableTokens: [codeSelectionInfo.text.trim()],
          });
        } else {
          // Create empty placeholder for other languages — NEVER copy expressions across languages
          existingForLang.push({
            key: newBugKey,
            name: newBugTitle,
            description: newBugDesc,
            lineNumber: 1,
            expression: '',
            correctedExpression: '',
            notes: '',
            marks: 5,
            acceptableTokens: [],
          });
        }
        next[lang] = existingForLang;
      }
      setFormPlantedBugs(next[formLanguage] || []);
      return next;
    });
    setCodeSelectionInfo(null);
  };

  const handleCaptureIntoBug = (bugIndex: number) => {
    if (!codeSelectionInfo) return;
    const lang = activeStarterLangTab;
    setFormLanguagePlantedBugs((prev) => {
      const baseBug = logicalBugList[bugIndex];
      const list = [...(prev[lang] || [])];
      while (list.length <= bugIndex) {
        const ref = logicalBugList[list.length];
        list.push({
          key: ref?.key || `BUG_${list.length + 1}`,
          name: ref?.name || `Defect #${list.length + 1}`,
          description: ref?.description || '',
          lineNumber: 1,
          expression: '',
          correctedExpression: '',
          marks: ref?.marks ?? 5,
          acceptableTokens: [],
        });
      }
      list[bugIndex] = {
        ...list[bugIndex],
        key: baseBug?.key || list[bugIndex].key,
        name: baseBug?.name || list[bugIndex].name,
        description: baseBug?.description || list[bugIndex].description,
        marks: baseBug?.marks ?? list[bugIndex].marks ?? 5,
        lineNumber: codeSelectionInfo.line,
        expression: codeSelectionInfo.text,
        startOffset: codeSelectionInfo.startOffset,
        endOffset: codeSelectionInfo.endOffset,
        acceptableTokens: [codeSelectionInfo.text.trim()],
      };
      const updated = { ...prev, [lang]: list };
      if (lang === formLanguage) setFormPlantedBugs(list);
      return updated;
    });
    setCodeSelectionInfo(null);
  };

  const handleAddEmptyBug = () => {
    const nextIdx = logicalBugList.length;
    const newBugKey = `BUG_${nextIdx + 1}_${Date.now().toString().slice(-4)}`;
    const newBugTitle = `Defect #${nextIdx + 1}`;
    setFormLanguagePlantedBugs((prev) => {
      const next = { ...prev };
      for (const lang of formSupportedLanguages) {
        const existingForLang = [...(next[lang] || [])];
        existingForLang.push({
          key: newBugKey,
          name: newBugTitle,
          description: 'Faulty logic defect',
          lineNumber: 1,
          expression: '',
          correctedExpression: '',
          notes: '',
          marks: 5,
          acceptableTokens: [],
        });
        next[lang] = existingForLang;
      }
      setFormPlantedBugs(next[formLanguage] || []);
      return next;
    });
  };

  const handleRemoveBug = (index: number) => {
    setFormLanguagePlantedBugs((prev) => {
      const next: Record<string, BugHuntPlantedBug[]> = {};
      for (const lang of Object.keys(prev)) {
        next[lang] = (prev[lang] || []).filter((_, idx) => idx !== index);
      }
      setFormPlantedBugs(next[formLanguage] || []);
      return next;
    });
  };

  const handleUpdateBug = (
    index: number,
    field: keyof BugHuntPlantedBug,
    val: any,
    targetLang?: string,
  ) => {
    const isSharedField =
      field === 'key' || field === 'name' || field === 'marks' || field === 'description';
    const lang = targetLang || activeStarterLangTab;

    setFormLanguagePlantedBugs((prev) => {
      const next = { ...prev };
      const langsToUpdate = isSharedField ? formSupportedLanguages : [lang];

      for (const l of langsToUpdate) {
        const list = [...(next[l] || [])];
        while (list.length <= index) {
          const ref = logicalBugList[list.length];
          list.push({
            key: ref?.key || `BUG_${list.length + 1}`,
            name: ref?.name || `Defect #${list.length + 1}`,
            description: ref?.description || '',
            lineNumber: 1,
            expression: '',
            correctedExpression: '',
            marks: ref?.marks ?? 5,
            acceptableTokens: [],
          });
        }
        let updatedBug = { ...list[index], [field]: val };
        if (!isSharedField && field === 'expression') {
          const code = formLanguageStarterCodes[l] || (l === formLanguage ? formStarterCode : '');
          const synced = syncOffsetsInBugs([updatedBug], code);
          updatedBug = synced[0];
        }
        list[index] = updatedBug;
        next[l] = list;
      }

      setFormPlantedBugs(next[formLanguage] || []);
      return next;
    });
  };

  const handleAddSampleTest = () => {
    setFormSampleTestCases([
      ...formSampleTestCases,
      { stdin: '', expectedOutput: '', explanation: '' },
    ]);
  };

  const handleRemoveSampleTest = (index: number) => {
    setFormSampleTestCases(formSampleTestCases.filter((_, idx) => idx !== index));
  };

  const handleUpdateSampleTest = (index: number, field: keyof TestCaseDto, val: string) => {
    const updated = [...formSampleTestCases];
    updated[index] = { ...updated[index], [field]: val };
    setFormSampleTestCases(updated);
  };

  const handleAddHiddenTest = () => {
    setFormHiddenTestCases([
      ...formHiddenTestCases,
      { stdin: '', expectedOutput: '', marks: 10, isEdgeCase: false },
    ]);
  };

  const handleRemoveHiddenTest = (index: number) => {
    setFormHiddenTestCases(formHiddenTestCases.filter((_, idx) => idx !== index));
  };

  const handleUpdateHiddenTest = (index: number, field: string, val: any) => {
    const updated = [...formHiddenTestCases];
    updated[index] = { ...updated[index], [field]: val };
    setFormHiddenTestCases(updated);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);

    if (formType === 'BUG_HUNT') {
      const langsToValidate =
        formSupportedLanguages.length > 0 ? formSupportedLanguages : [formLanguage];
      const primaryCode = formLanguageStarterCodes[formLanguage] || formStarterCode;
      if (!primaryCode.trim()) {
        setFeedback({ type: 'error', message: 'Starter code is required for Round 2 Bug Hunt.' });
        setSaving(false);
        return;
      }
      if (logicalBugList.length === 0) {
        setFeedback({
          type: 'error',
          message: 'Please configure at least one planted bug for Round 2.',
        });
        setSaving(false);
        return;
      }

      for (const lang of langsToValidate) {
        const code = formLanguageStarterCodes[lang] || (lang === formLanguage ? formStarterCode : '');
        const bugs = formLanguagePlantedBugs[lang] || [];
        if (formIsActive && !code.trim()) {
          setFeedback({
            type: 'error',
            message: `Cannot publish: starter code is missing for enabled language "${lang.toUpperCase()}".`,
          });
          setSaving(false);
          return;
        }
        for (let i = 0; i < logicalBugList.length; i++) {
          const refBug = logicalBugList[i];
          const langBug = bugs[i];
          const expr = langBug?.expression || '';
          if (formIsActive && !expr.trim()) {
            setFeedback({
              type: 'error',
              message: `Cannot publish: bug "${refBug.name || refBug.key}" is missing a faulty expression for "${lang.toUpperCase()}".`,
            });
            setSaving(false);
            return;
          }
          if (expr.trim() && !code.includes(expr)) {
            setFeedback({
              type: 'error',
              message: `Validation error in "${lang.toUpperCase()}": bug "${
                refBug.name || refBug.key
              }" expression ("${expr}") does not exist in "${lang.toUpperCase()}" starter code.`,
            });
            setSaving(false);
            return;
          }
        }
      }
    }

    try {
      // Preserve structured Round 3 option objects if they were JSON-serialized
      const parsedOptions =
        formType === 'MCQ'
          ? formOptions.filter((o) => o.trim().length > 0)
          : editingQuestion?.options && editingQuestion.options.length > 0
          ? formOptions
              .filter((o) => o.trim().length > 0)
              .map((o) => {
                try {
                  return JSON.parse(o);
                } catch {
                  return o;
                }
              })
          : null;

      const payload: CreateQuestionDto = {
        roundNumber: formRound,
        type: formType,
        orderNumber: Number(formOrder),
        caseNumber: formRound === 3 ? Number(formCaseNumber) : null,
        title: formTitle.trim(),
        description: formDescription.trim(),
        marks: Number(formMarks),
        options: parsedOptions,
        correctOption:
          formType === 'MCQ' || (parsedOptions && parsedOptions.length > 0)
            ? Number(formCorrectOption)
            : null,
        explanation: formExplanation.trim() || null,
        starterCode: formType !== 'MCQ' ? formStarterCode : null,
        language: formType !== 'MCQ' ? formLanguage : null,
        isActive: formIsActive,
        rubric: {
          ...(editingQuestion?.rubric || {}),
          difficulty: formDifficulty,
          ...(formType === 'BUG_HUNT'
            ? {
                supportedLanguages:
                  formSupportedLanguages.length > 0 ? formSupportedLanguages : [formLanguage],
                languageStarterCodes: {
                  ...formLanguageStarterCodes,
                  [formLanguage]: formLanguageStarterCodes[formLanguage] ?? formStarterCode,
                },
                languagePlantedBugs: formLanguagePlantedBugs,
                languageSolutions: formLanguageSolutions,
              }
            : {}),
        },
        plantedBugs:
          formType === 'BUG_HUNT'
            ? formLanguagePlantedBugs[formLanguage] || formPlantedBugs
            : null,
        sampleTestCases: formType !== 'MCQ' ? formSampleTestCases : null,
        hiddenTestCases: formType !== 'MCQ' ? formHiddenTestCases : null,
      };

      if (editingQuestion) {
        const saved = await questionAndArenaService.updateQuestion(editingQuestion.id, payload);
        setEditingQuestion(saved);
        initialSnapshotRef.current = currentSnapshot;
        setFeedback({ type: 'success', message: 'Question changes saved successfully.' });
      } else {
        const created = await questionAndArenaService.createQuestion(payload);
        initialSnapshotRef.current = currentSnapshot;
        navigate(
          `/admin/questions/round-${formRound}/${created.id}/edit${
            searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ''
          }`,
          { replace: true },
        );
        setFeedback({ type: 'success', message: 'Question created successfully.' });
      }
    } catch (err: any) {
      setFeedback({ type: 'error', message: err?.message || 'Failed to save question.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-900 pb-14">
      <AdminNav />

      <main className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {/* Top Breadcrumb & Navigation Bar */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-2xs">
          <div className="flex items-center gap-3 flex-wrap">
            <button
              type="button"
              onClick={() => confirmLeaveIfDirty(backUrl)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700 transition cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Question Bank</span>
            </button>

            <div className="text-xs text-slate-500 flex items-center gap-1.5 font-medium">
              <button
                type="button"
                onClick={() => confirmLeaveIfDirty(backUrl)}
                className="hover:text-emerald-700 transition cursor-pointer"
              >
                Official Question Bank
              </button>
              <span>/</span>
              <span className="text-emerald-800 font-semibold">Round {formRound}</span>
              <span>/</span>
              <span className="font-mono text-slate-700">
                {isCreateMode ? 'New Question' : `Edit #${formOrder}`}
              </span>
              {isDirty && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 text-[10px] font-mono font-bold">
                  UNSAVED CHANGES
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            {editingQuestion && (
              <button
                type="button"
                onClick={() =>
                  confirmLeaveIfDirty(
                    `/admin/questions/round-${formRound}/${editingQuestion.id}${
                      searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ''
                    }`,
                  )
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 transition cursor-pointer"
              >
                <Eye className="w-3.5 h-3.5 text-emerald-600" />
                <span>Preview</span>
              </button>
            )}
          </div>
        </div>

        {/* Loading State */}
        {loading && (
          <div className="bg-white rounded-2xl border border-slate-200 p-16 text-center space-y-3">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-emerald-600" />
            <p className="text-xs text-slate-500 font-medium">
              Loading question configuration...
            </p>
          </div>
        )}

        {/* Load Error State */}
        {!loading && loadError && (
          <div className="bg-white rounded-2xl border border-red-200 p-8 text-center space-y-4 max-w-xl mx-auto">
            <AlertCircle className="w-10 h-10 text-red-500 mx-auto" />
            <div className="space-y-1">
              <h2 className="text-base font-bold text-slate-900">Unable to Open Editor</h2>
              <p className="text-xs text-slate-600">{loadError}</p>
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

        {/* Editor Form */}
        {!loading && !loadError && (
          <form onSubmit={handleSave} className="space-y-6 text-xs">
            {/* Save / Validation Feedback */}
            {feedback && (
              <div
                className={`p-4 rounded-xl border flex items-center justify-between text-xs font-medium ${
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
                  {feedback.type === 'success' && editingQuestion && (
                    <Link
                      to={`/admin/questions/round-${formRound}/${editingQuestion.id}${
                        searchQuery ? `?q=${encodeURIComponent(searchQuery)}` : ''
                      }`}
                      className="ml-2 underline font-bold text-emerald-800"
                    >
                      View Full Preview →
                    </Link>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setFeedback(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* SECTION A: Metadata & Mission / Question Configuration */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-emerald-500/30 text-emerald-950 font-bold uppercase tracking-wider text-xs">
                <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                  A
                </span>
                <span>
                  {formType === 'BUG_HUNT'
                    ? 'Section A: Mission Configuration'
                    : 'Question Configuration & Metadata'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="font-bold text-slate-700 block mb-1">Target Round</label>
                  <select
                    value={formRound}
                    onChange={(e) => {
                      const r = Number(e.target.value);
                      setFormRound(r);
                      setFormType(r === 1 ? 'MCQ' : r === 2 ? 'BUG_HUNT' : 'CODING_CASE');
                    }}
                    disabled={!isCreateMode}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs disabled:bg-slate-50"
                  >
                    <option value={1}>Round 1 (MCQ)</option>
                    <option value={2}>Round 2 (Bug Hunt)</option>
                    <option value={3}>Round 3 (Final)</option>
                  </select>
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Order #</label>
                  <input
                    type="number"
                    value={formOrder}
                    onChange={(e) => setFormOrder(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    min={1}
                    required
                  />
                </div>

                <div>
                  <label className="font-bold text-slate-700 block mb-1">Total Marks</label>
                  <input
                    type="number"
                    value={formMarks}
                    onChange={(e) => setFormMarks(Number(e.target.value))}
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    step="0.5"
                    min={1}
                    required
                  />
                </div>

                {formType === 'BUG_HUNT' ? (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Difficulty</label>
                    <select
                      value={formDifficulty}
                      onChange={(e) => setFormDifficulty(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      <option value="EASY">EASY</option>
                      <option value="MEDIUM">MEDIUM</option>
                      <option value="HARD">HARD</option>
                    </select>
                  </div>
                ) : formRound === 3 ? (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Case Number</label>
                    <select
                      value={formCaseNumber}
                      onChange={(e) => setFormCaseNumber(Number(e.target.value))}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    >
                      <option value={1}>Case 1 (Participant Performance Analysis - 20)</option>
                      <option value={2}>Case 2 (Data Cleaning and Submission Analysis - 25)</option>
                      <option value={3}>Case 3 (Event Intelligence and Team Ranking - 55)</option>
                    </select>
                  </div>
                ) : (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">Published Status</label>
                    <label className="flex items-center gap-2 px-3 py-2 border border-slate-200 rounded-lg cursor-pointer">
                      <input
                        type="checkbox"
                        checked={formIsActive}
                        onChange={(e) => setFormIsActive(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded"
                      />
                      <span className="font-semibold text-slate-700">
                        {formIsActive ? 'Published' : 'Draft'}
                      </span>
                    </label>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className={formType === 'MCQ' ? 'sm:col-span-3' : 'sm:col-span-2'}>
                  <label className="font-bold text-slate-700 block mb-1">
                    {formType === 'BUG_HUNT' ? 'Mission Title' : 'Question Title'}
                  </label>
                  <input
                    type="text"
                    value={formTitle}
                    onChange={(e) => setFormTitle(e.target.value)}
                    placeholder="Enter question or mission title..."
                    className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                    required
                  />
                </div>

                {formType !== 'MCQ' && (
                  <div>
                    <label className="font-bold text-slate-700 block mb-1">
                      Primary Language
                    </label>
                    <select
                      value={formLanguage}
                      onChange={(e) => setFormLanguage(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold"
                    >
                      <option value="python">Python 3 (ID: 71)</option>
                      <option value="cpp">C++17 (ID: 54)</option>
                      <option value="java">Java 17 (ID: 62)</option>
                      <option value="c">C GCC (ID: 50)</option>
                      <option value="javascript">JavaScript (ID: 63)</option>
                    </select>
                  </div>
                )}
              </div>

              {formType === 'BUG_HUNT' && (
                <div className="space-y-3">
                  <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-emerald-950 block">Published Status</span>
                      <span className="text-[11px] text-emerald-800">
                        When checked, participants entering Round 2 will load and attempt this mission.
                      </span>
                    </div>
                    <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-emerald-900">
                      <input
                        type="checkbox"
                        checked={formIsActive}
                        onChange={(e) => setFormIsActive(e.target.checked)}
                        className="w-4 h-4 text-emerald-600 rounded border-slate-300"
                      />
                      <span>Publish Immediately</span>
                    </label>
                  </div>

                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 space-y-2">
                    <span className="font-bold text-slate-800 block">
                      Enabled Participant Languages
                    </span>
                    <div className="flex flex-wrap items-center gap-3">
                      {[
                        { key: 'javascript', label: 'JavaScript' },
                        { key: 'python', label: 'Python 3' },
                        { key: 'cpp', label: 'C++17' },
                        { key: 'c', label: 'C (GCC)' },
                        { key: 'java', label: 'Java 17' },
                      ].map((lang) => {
                        const checked = formSupportedLanguages.includes(lang.key);
                        return (
                          <label
                            key={lang.key}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-white border border-slate-200 cursor-pointer font-semibold text-xs"
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) => {
                                if (e.target.checked) {
                                  setFormSupportedLanguages([...formSupportedLanguages, lang.key]);
                                  setActiveStarterLangTab(lang.key);
                                } else {
                                  const next = formSupportedLanguages.filter((l) => l !== lang.key);
                                  setFormSupportedLanguages(
                                    next.length > 0 ? next : [formLanguage],
                                  );
                                }
                              }}
                              className="w-3.5 h-3.5 text-emerald-600 rounded"
                            />
                            <span>{lang.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  {formType === 'BUG_HUNT'
                    ? 'Mission Description & Operational Objectives (Participant-Facing)'
                    : 'Problem Statement / Prompt (Participant-Facing)'}
                </label>
                <textarea
                  rows={5}
                  value={formDescription}
                  onChange={(e) => setFormDescription(e.target.value)}
                  placeholder="Detailed problem statement or operational objectives (supports Markdown)..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs font-mono"
                  required
                />
              </div>
            </div>

            {/* ROUND 1 — MCQ OPTIONS */}
            {formType === 'MCQ' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                <div className="font-bold text-slate-800 text-sm">
                  Multiple Choice Options (Select Admin Answer Key)
                </div>
                <div className="space-y-2.5">
                  {formOptions.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2.5">
                      <input
                        type="radio"
                        name="correctOptionRadio"
                        checked={formCorrectOption === idx}
                        onChange={() => setFormCorrectOption(idx)}
                        className="text-emerald-600 focus:ring-emerald-500"
                        title="Mark as correct answer"
                      />
                      <span className="font-bold text-slate-600 w-6">
                        {String.fromCharCode(65 + idx)}:
                      </span>
                      <input
                        type="text"
                        value={opt}
                        onChange={(e) => {
                          const newOpts = [...formOptions];
                          newOpts[idx] = e.target.value;
                          setFormOptions(newOpts);
                        }}
                        placeholder={`Option ${String.fromCharCode(65 + idx)} text`}
                        className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-xs"
                        required
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SECTION B: STARTER CODE EDITOR (Rounds 2 & 3) */}
            {formType !== 'MCQ' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2 pb-2 border-b border-emerald-500/30">
                  <div className="flex items-center gap-2 text-emerald-950 font-bold uppercase tracking-wider text-xs">
                    <span className="w-5 h-5 rounded-full bg-emerald-600 text-white flex items-center justify-center text-[10px]">
                      B
                    </span>
                    <span>
                      {formType === 'BUG_HUNT'
                        ? 'Section B: Authoritative Faulty Starter Code'
                        : 'Starter Code Template'}
                    </span>
                  </div>

                  {formType === 'BUG_HUNT' && codeSelectionInfo && (
                    <button
                      type="button"
                      onClick={handleAddBugFromSelection}
                      className="inline-flex items-center gap-1.5 px-3 py-1 bg-rose-600 hover:bg-rose-700 text-white font-bold rounded-lg text-[11px] shadow-xs transition cursor-pointer"
                    >
                      <Bug className="w-3.5 h-3.5" />
                      <span>Add Selection as Bug (Line {codeSelectionInfo.line})</span>
                    </button>
                  )}
                </div>

                {formType === 'BUG_HUNT' && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {formSupportedLanguages.map((langKey) => (
                      <button
                        key={langKey}
                        type="button"
                        onClick={() => setActiveStarterLangTab(langKey)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-mono font-bold uppercase border transition cursor-pointer ${
                          activeStarterLangTab === langKey
                            ? 'bg-emerald-600 text-white border-emerald-600'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {langKey}
                      </button>
                    ))}
                  </div>
                )}

                <textarea
                  ref={starterCodeTextareaRef}
                  rows={formType === 'BUG_HUNT' ? 14 : 8}
                  value={
                    formType === 'BUG_HUNT'
                      ? activeStarterLangTab === formLanguage
                        ? formStarterCode
                        : formLanguageStarterCodes[activeStarterLangTab] ?? ''
                      : formStarterCode
                  }
                  onChange={(e) => {
                    const val = e.target.value;
                    if (formType === 'BUG_HUNT') {
                      handleStarterCodeChange(val, activeStarterLangTab);
                    } else {
                      handleStarterCodeChange(val);
                    }
                  }}
                  onSelect={handleStarterCodeSelect}
                  placeholder={`// Paste starter code for ${activeStarterLangTab}...`}
                  className="w-full px-3 py-2.5 border border-slate-300 rounded-xl text-xs font-mono bg-slate-950 text-slate-200 leading-relaxed"
                  required={formType !== 'BUG_HUNT' || activeStarterLangTab === formLanguage}
                />

                {formType === 'BUG_HUNT' && codeSelectionInfo && (
                  <div className="p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-[11px] flex flex-wrap items-center justify-between gap-2">
                    <span>
                      Selected in <strong>{activeStarterLangTab.toUpperCase()}</strong> at{' '}
                      <strong>Line {codeSelectionInfo.line}</strong>:{' '}
                      <span className="font-mono font-bold">&quot;{codeSelectionInfo.text}&quot;</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {logicalBugList.map((lb, idx) => (
                        <button
                          key={lb.key || idx}
                          type="button"
                          onClick={() => handleCaptureIntoBug(idx)}
                          className="px-2 py-0.5 rounded bg-white border border-rose-300 text-rose-800 hover:bg-rose-100 font-bold cursor-pointer"
                          title={`Set as ${activeStarterLangTab.toUpperCase()} expression for ${lb.name || lb.key}`}
                        >
                          Map to #{idx + 1}
                        </button>
                      ))}
                      <button
                        type="button"
                        onClick={handleAddBugFromSelection}
                        className="text-rose-700 hover:underline font-bold cursor-pointer ml-1"
                      >
                        + New Bug →
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SECTION C: PLANTED BUGS (Round 2 — Synchronized Multi-Language) */}
            {formType === 'BUG_HUNT' && (
              <div className="bg-white rounded-2xl border border-rose-200 p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-rose-200">
                  <div className="flex items-center gap-2 text-rose-950 font-bold uppercase tracking-wider text-xs">
                    <span className="w-5 h-5 rounded-full bg-rose-600 text-white flex items-center justify-center text-[10px]">
                      C
                    </span>
                    <span>
                      Section C: Planted Bug Configuration — {activeStarterLangTab.toUpperCase()} ({logicalBugList.length} Logical Bugs)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddEmptyBug}
                    className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold rounded-lg border border-rose-300 bg-rose-50 text-rose-800 hover:bg-rose-100 transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Logical Bug</span>
                  </button>
                </div>

                {/* Synchronized Language Tabs in Section C */}
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 p-2.5 rounded-xl border border-slate-200">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Configuring language implementation (synced with Section B):
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {formSupportedLanguages.map((langKey) => (
                      <button
                        key={langKey}
                        type="button"
                        onClick={() => setActiveStarterLangTab(langKey)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-mono font-bold uppercase border transition cursor-pointer ${
                          activeStarterLangTab === langKey
                            ? 'bg-rose-600 text-white border-rose-600'
                            : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {langKey}
                      </button>
                    ))}
                  </div>
                </div>

                {logicalBugList.length === 0 ? (
                  <div className="p-4 rounded-xl border border-dashed border-slate-300 text-center text-slate-500">
                    No planted bugs configured yet. Highlight text in Section B above or click &quot;Add Logical Bug&quot;.
                  </div>
                ) : (
                  <div className="space-y-4">
                    {logicalBugList.map((baseBug, bIdx) => {
                      const activeLangBugs = formLanguagePlantedBugs[activeStarterLangTab] || [];
                      const langBug = activeLangBugs[bIdx] || {
                        key: baseBug.key,
                        name: baseBug.name,
                        description: baseBug.description,
                        marks: baseBug.marks ?? 5,
                        lineNumber: 1,
                        expression: '',
                        correctedExpression: '',
                        acceptableTokens: [],
                      };

                      const activeCode =
                        formLanguageStarterCodes[activeStarterLangTab] ||
                        (activeStarterLangTab === formLanguage ? formStarterCode : '');
                      const activeExpr = langBug.expression || '';
                      const activeStatus: 'VALID' | 'INVALID' | 'INCOMPLETE' =
                        !activeCode.trim() || !activeExpr.trim()
                          ? 'INCOMPLETE'
                          : activeCode.includes(activeExpr)
                          ? 'VALID'
                          : 'INVALID';

                      const validLangCount = formSupportedLanguages.filter((l) => {
                        const c =
                          formLanguageStarterCodes[l] || (l === formLanguage ? formStarterCode : '');
                        const lb = (formLanguagePlantedBugs[l] || [])[bIdx];
                        const e = lb?.expression || '';
                        return Boolean(c.trim() && e.trim() && c.includes(e));
                      }).length;

                      return (
                        <div
                          key={baseBug.key || bIdx}
                          className={`p-4 rounded-xl border space-y-3 ${
                            activeStatus === 'VALID'
                              ? 'bg-slate-50 border-slate-200'
                              : activeStatus === 'INVALID'
                              ? 'bg-rose-50/70 border-rose-300'
                              : 'bg-amber-50/40 border-amber-200'
                          }`}
                        >
                          {/* Logical Bug Shared Header */}
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-mono font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">
                                #{bIdx + 1}
                              </span>
                              <input
                                type="text"
                                value={baseBug.name || `Defect #${bIdx + 1}`}
                                onChange={(e) => handleUpdateBug(bIdx, 'name', e.target.value)}
                                className="font-bold text-slate-800 bg-transparent border-b border-transparent hover:border-slate-300 focus:border-emerald-500 px-1 py-0.5"
                              />
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-slate-200 text-slate-800">
                                {validLangCount} / {formSupportedLanguages.length} Languages Valid
                              </span>
                              {activeStatus === 'VALID' && (
                                <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                                  {activeStarterLangTab.toUpperCase()}: Valid
                                </span>
                              )}
                              {activeStatus === 'INVALID' && (
                                <span className="text-[10px] font-bold text-rose-700 bg-rose-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                                  <AlertTriangle className="w-3 h-3" />
                                  {activeStarterLangTab.toUpperCase()}: Expression missing in starter code
                                </span>
                              )}
                              {activeStatus === 'INCOMPLETE' && (
                                <span className="text-[10px] font-bold text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full">
                                  {activeStarterLangTab.toUpperCase()}: Incomplete
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveBug(bIdx)}
                              className="text-slate-400 hover:text-rose-600 p-1 cursor-pointer"
                              title="Remove logical bug across all languages"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          {/* Per-language coverage pills */}
                          <div className="flex flex-wrap items-center gap-1.5">
                            {formSupportedLanguages.map((l) => {
                              const c =
                                formLanguageStarterCodes[l] ||
                                (l === formLanguage ? formStarterCode : '');
                              const lb = (formLanguagePlantedBugs[l] || [])[bIdx];
                              const e = lb?.expression || '';
                              const st =
                                !c.trim() || !e.trim()
                                  ? 'INCOMPLETE'
                                  : c.includes(e)
                                  ? 'VALID'
                                  : 'INVALID';
                              return (
                                <button
                                  key={l}
                                  type="button"
                                  onClick={() => setActiveStarterLangTab(l)}
                                  className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold uppercase border cursor-pointer ${
                                    st === 'VALID'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : st === 'INVALID'
                                      ? 'bg-rose-50 text-rose-700 border-rose-200'
                                      : 'bg-amber-50 text-amber-700 border-amber-200'
                                  } ${activeStarterLangTab === l ? 'ring-2 ring-slate-400' : ''}`}
                                >
                                  {l} {st === 'VALID' ? '✓' : st === 'INVALID' ? '✗' : '○'}
                                </button>
                              );
                            })}
                          </div>

                          {/* Shared Logical Bug Identity */}
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Logical Bug ID (Shared)
                              </label>
                              <input
                                type="text"
                                value={baseBug.key}
                                onChange={(e) => handleUpdateBug(bIdx, 'key', e.target.value)}
                                className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Marks (Shared)
                              </label>
                              <input
                                type="number"
                                value={baseBug.marks ?? 5}
                                onChange={(e) =>
                                  handleUpdateBug(bIdx, 'marks', Number(e.target.value))
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                                min={1}
                                required
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                Root Cause Explanation (Shared)
                              </label>
                              <input
                                type="text"
                                value={baseBug.description}
                                onChange={(e) =>
                                  handleUpdateBug(bIdx, 'description', e.target.value)
                                }
                                className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs"
                                required
                              />
                            </div>
                          </div>

                          {/* Language-Specific Implementation Panel */}
                          <div className="p-3 rounded-lg bg-white border border-slate-200 space-y-2">
                            <div className="text-[10px] font-mono font-bold uppercase text-rose-700">
                              {activeStarterLangTab.toUpperCase()} Source Implementation
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Line ({activeStarterLangTab.toUpperCase()})
                                </label>
                                <input
                                  type="number"
                                  value={langBug.lineNumber || 1}
                                  onChange={(e) =>
                                    handleUpdateBug(
                                      bIdx,
                                      'lineNumber',
                                      Number(e.target.value),
                                      activeStarterLangTab,
                                    )
                                  }
                                  className="w-full px-2 py-1 bg-slate-50 border border-slate-200 rounded text-xs font-mono"
                                  min={1}
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Offsets (Auto)
                                </label>
                                <span className="block px-2 py-1 bg-slate-100 border border-slate-200 rounded text-[11px] font-mono text-slate-700 truncate">
                                  {langBug.startOffset !== undefined &&
                                  langBug.endOffset !== undefined
                                    ? `${langBug.startOffset}..${langBug.endOffset}`
                                    : 'Unmapped'}
                                </span>
                              </div>
                              <div className="sm:col-span-2">
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Faulty Expression ({activeStarterLangTab.toUpperCase()})
                                </label>
                                <input
                                  type="text"
                                  value={langBug.expression || ''}
                                  onChange={(e) =>
                                    handleUpdateBug(
                                      bIdx,
                                      'expression',
                                      e.target.value,
                                      activeStarterLangTab,
                                    )
                                  }
                                  placeholder={`Exact faulty expression in ${activeStarterLangTab} code...`}
                                  className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Corrected Expression ({activeStarterLangTab.toUpperCase()}, Admin Only)
                                </label>
                                <input
                                  type="text"
                                  value={langBug.correctedExpression || ''}
                                  onChange={(e) =>
                                    handleUpdateBug(
                                      bIdx,
                                      'correctedExpression',
                                      e.target.value,
                                      activeStarterLangTab,
                                    )
                                  }
                                  placeholder={`Expected repair in ${activeStarterLangTab}...`}
                                  className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                                  Acceptable Tokens ({activeStarterLangTab.toUpperCase()})
                                </label>
                                <input
                                  type="text"
                                  value={(langBug.acceptableTokens || []).join(', ')}
                                  onChange={(e) =>
                                    handleUpdateBug(
                                      bIdx,
                                      'acceptableTokens',
                                      e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                      activeStarterLangTab,
                                    )
                                  }
                                  placeholder="Comma-separated tokens..."
                                  className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* SECTION D & E: VISIBLE SAMPLE & HIDDEN TEST CASES (Rounds 2 & 3) */}
            {formType !== 'MCQ' && (
              <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-6">
                {/* Visible Sample Tests */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between pb-2 border-b border-emerald-500/30">
                    <div className="flex items-center gap-2 text-emerald-950 font-bold uppercase tracking-wider text-xs">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>
                        {formType === 'BUG_HUNT'
                          ? `Section D: Visible Sample Tests (${formSampleTestCases.length})`
                          : `Visible Sample Test Cases (${formSampleTestCases.length})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddSampleTest}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Sample Test</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {formSampleTestCases.map((tc, tcIdx) => (
                      <div
                        key={tcIdx}
                        className="p-3 rounded-xl border border-slate-200 bg-slate-50/50 grid grid-cols-1 sm:grid-cols-3 gap-2"
                      >
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Standard Input (stdin)
                          </label>
                          <textarea
                            rows={2}
                            value={tc.stdin}
                            onChange={(e) => handleUpdateSampleTest(tcIdx, 'stdin', e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Expected Output
                          </label>
                          <textarea
                            rows={2}
                            value={tc.expectedOutput}
                            onChange={(e) =>
                              handleUpdateSampleTest(tcIdx, 'expectedOutput', e.target.value)
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                            required
                          />
                        </div>
                        <div className="flex flex-col justify-between">
                          <div>
                            <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                              Explanation
                            </label>
                            <input
                              type="text"
                              value={tc.explanation || ''}
                              onChange={(e) =>
                                handleUpdateSampleTest(tcIdx, 'explanation', e.target.value)
                              }
                              className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs"
                            />
                          </div>
                          <button
                            type="button"
                            onClick={() => handleRemoveSampleTest(tcIdx)}
                            className="self-end text-xs text-rose-600 hover:underline font-bold mt-1 cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Hidden & Edge-Case Tests */}
                <div className="space-y-3 pt-4 border-t border-slate-200">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-500/30">
                    <div className="flex items-center gap-2 text-amber-950 font-bold uppercase tracking-wider text-xs">
                      <AlertTriangle className="w-4 h-4 text-amber-600" />
                      <span>
                        {formType === 'BUG_HUNT'
                          ? `Section E: Hidden & Edge-Case Tests (Admin Only — ${formHiddenTestCases.length})`
                          : `Hidden & Edge-Case Tests (Admin Only — ${formHiddenTestCases.length})`}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddHiddenTest}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-bold rounded-lg border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>Add Hidden Test</span>
                    </button>
                  </div>

                  <div className="space-y-2">
                    {formHiddenTestCases.map((tc, tcIdx) => (
                      <div
                        key={tcIdx}
                        className="p-3 rounded-xl border border-amber-200 bg-amber-50/20 grid grid-cols-1 sm:grid-cols-4 gap-2"
                      >
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Hidden Input (stdin)
                          </label>
                          <textarea
                            rows={2}
                            value={tc.stdin}
                            onChange={(e) => handleUpdateHiddenTest(tcIdx, 'stdin', e.target.value)}
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Expected Output
                          </label>
                          <textarea
                            rows={2}
                            value={tc.expectedOutput}
                            onChange={(e) =>
                              handleUpdateHiddenTest(tcIdx, 'expectedOutput', e.target.value)
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                            required
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-600 mb-0.5">
                            Points / Weight
                          </label>
                          <input
                            type="number"
                            value={tc.marks || 10}
                            onChange={(e) =>
                              handleUpdateHiddenTest(tcIdx, 'marks', Number(e.target.value))
                            }
                            className="w-full px-2 py-1 bg-white border border-slate-200 rounded text-xs font-mono"
                          />
                          <label className="flex items-center gap-1.5 mt-1.5 cursor-pointer text-[10px] font-bold text-amber-900">
                            <input
                              type="checkbox"
                              checked={!!tc.isEdgeCase}
                              onChange={(e) =>
                                handleUpdateHiddenTest(tcIdx, 'isEdgeCase', e.target.checked)
                              }
                              className="w-3.5 h-3.5 text-amber-600 rounded"
                            />
                            <span>Edge-Case Test</span>
                          </label>
                        </div>
                        <div className="flex flex-col justify-end">
                          <button
                            type="button"
                            onClick={() => handleRemoveHiddenTest(tcIdx)}
                            className="self-end text-xs text-rose-600 hover:underline font-bold cursor-pointer"
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {/* SECTION F: ADMIN-ONLY NOTES & REFERENCE SOLUTIONS */}
            <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-xs space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-slate-200 text-slate-900 font-bold uppercase tracking-wider text-xs">
                <ShieldCheck className="w-4 h-4 text-rose-600" />
                <span>
                  {formType === 'BUG_HUNT'
                    ? 'Section F: Internal Solution & Admin Notes (Confidential)'
                    : 'Administrator-Only Explanation & Internal Solution Notes'}
                </span>
              </div>

              {formType === 'BUG_HUNT' && (
                <div className="space-y-2">
                  <label className="font-bold text-slate-700 block">
                    Reference Solutions by Language (Admin Only)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {formSupportedLanguages.map((langKey) => (
                      <button
                        key={langKey}
                        type="button"
                        onClick={() => setActiveSolutionLangTab(langKey)}
                        className={`px-3 py-1 rounded-lg text-[11px] font-mono font-bold uppercase border transition cursor-pointer ${
                          activeSolutionLangTab === langKey
                            ? 'bg-slate-800 text-white border-slate-800'
                            : 'bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100'
                        }`}
                      >
                        {langKey}
                      </button>
                    ))}
                  </div>
                  <textarea
                    rows={8}
                    value={formLanguageSolutions[activeSolutionLangTab] ?? ''}
                    onChange={(e) =>
                      setFormLanguageSolutions((prev) => ({
                        ...prev,
                        [activeSolutionLangTab]: e.target.value,
                      }))
                    }
                    placeholder={`// Optional complete reference solution for ${activeSolutionLangTab} (admin only)...`}
                    className="w-full px-3 py-2 border border-slate-200 rounded-xl text-xs font-mono bg-slate-900 text-emerald-200"
                  />
                </div>
              )}

              <div>
                <label className="font-bold text-slate-700 block mb-1">
                  Admin Notes / Explanation
                </label>
                <textarea
                  rows={3}
                  value={formExplanation}
                  onChange={(e) => setFormExplanation(e.target.value)}
                  placeholder="Notes for organizers, answer explanations, benchmark solutions..."
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
                />
              </div>
            </div>

            {/* Bottom Action Bar */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 bg-white border border-slate-200 rounded-2xl p-4 shadow-xs">
              <button
                type="button"
                onClick={() => confirmLeaveIfDirty(backUrl)}
                className="w-full sm:w-auto px-4 py-2.5 border border-slate-200 rounded-xl text-slate-600 hover:bg-slate-50 font-bold cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>
                  {saving
                    ? 'Saving...'
                    : editingQuestion
                    ? 'Save Changes'
                    : 'Create Question'}
                </span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
};
