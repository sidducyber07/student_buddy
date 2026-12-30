import type {
  ChapterItem,
  Difficulty,
  DraftAnswerEntry,
  ExamAttemptRecord,
  ExamSectionSpec,
  MockExamConfig,
  PrepCardWorkspaceState,
  PreparednessResult,
  PreparednessWeights,
  QuestionEvaluation,
  QuestionItem,
  QuestionPaletteStatus,
  QuestionType,
  StudyRecommendation,
  TopicFrequencyInsight,
} from '../types/prepcard';

export const DEFAULT_PREPAREDNESS_WEIGHTS: PreparednessWeights = {
  syllabus: 35,
  assessment: 35,
  coverage: 15,
  consistency: 10,
  timeManagement: 5,
};

export function isObjectiveQuestionType(type: QuestionType): boolean {
  return type === 'mcq' || type === 'multi_select' || type === 'true_false' || type === 'fill_blank';
}

export function stripOptionPrefix(input: string): string {
  return input.replace(/^\s*(?:\(?[A-Ha-h][).:\]]|\d+[).:\]])\s+/, '').trim();
}

export function normalizeAnswerString(input: string): string {
  return input
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .replace(/[.,;:!?'"()]/g, '');
}

export function calculateMarksFromSections(sections: ExamSectionSpec[]): number {
  return sections.reduce((sum, s) => sum + Math.max(0, s.questionCount) * Math.max(0, s.marksPerQuestion), 0);
}

export function validateMockPaper(
  questions: QuestionItem[],
  expectedTotalMarks: number,
  expectedCount?: number
): { valid: boolean; actualTotalMarks: number; duplicateIndices: number[]; errors: string[]; warnings: string[] } {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (questions.length === 0) {
    errors.push('The generated paper contains no questions.');
    return { valid: false, actualTotalMarks: 0, duplicateIndices: [], errors, warnings };
  }

  const actualTotalMarks = Number(
    questions.reduce((acc, q) => acc + Number(q.marks || 0), 0).toFixed(2)
  );

  if (Math.abs(actualTotalMarks - expectedTotalMarks) > 0.01) {
    errors.push(
      `Total marks mismatch: paper sums to ${actualTotalMarks} marks, expected ${expectedTotalMarks} marks.`
    );
  }

  if (expectedCount !== undefined && questions.length !== expectedCount) {
    warnings.push(`Question count is ${questions.length}, requested ${expectedCount}.`);
  }

  const seen = new Map<string, number>();
  const duplicateIndices: number[] = [];
  questions.forEach((q, idx) => {
    const sig = normalizeAnswerString(q.text).slice(0, 140);
    if (sig && seen.has(sig)) {
      duplicateIndices.push(idx);
    } else if (sig) {
      seen.set(sig, idx);
    }
    if (!q.answerKey || q.answerKey.trim().length === 0) {
      warnings.push(`Question ${idx + 1} is missing an answer key.`);
    }
  });

  if (duplicateIndices.length > 0) {
    errors.push(`Detected ${duplicateIndices.length} duplicate question(s) in the paper.`);
  }

  return {
    valid: errors.length === 0,
    actualTotalMarks,
    duplicateIndices,
    errors,
    warnings,
  };
}

export function getQuestionPaletteStatus(entry?: DraftAnswerEntry): QuestionPaletteStatus {
  if (!entry || !entry.visited) return 'not_visited';
  const hasAnswer = entry.value.trim().length > 0;
  if (hasAnswer && entry.markedForReview) return 'answered_and_marked';
  if (entry.markedForReview) return 'marked_for_review';
  if (hasAnswer) return 'answered';
  return 'visited_unanswered';
}

export function gradeObjectiveQuestion(
  question: QuestionItem,
  studentAnswer: string,
  negativeMarking = 0
): QuestionEvaluation {
  const trimmed = studentAnswer.trim();
  const baseEval = {
    id: `eval_${question.id}`,
    questionId: question.id,
    questionText: question.text,
    chapterId: question.chapterId,
    topic: question.topic,
    questionType: question.questionType,
    difficulty: question.difficulty,
    studentAnswer: trimmed,
    referenceAnswer: question.answerKey,
    maxMarks: question.marks,
  };

  if (!trimmed) {
    return {
      ...baseEval,
      obtainedMarks: 0,
      isCorrect: false,
      reason: 'Unanswered question — 0 marks awarded.',
      missingConcepts: [],
      suggestions: [`Review ${question.topic} and attempt similar ${question.questionType.replace('_', ' ')} items.`],
      gradingSource: 'unanswered',
    };
  }

  let isCorrect = false;
  if (question.questionType === 'multi_select') {
    const expectedParts = question.answerKey
      .split(',')
      .map((s) => normalizeAnswerString(stripOptionPrefix(s)))
      .filter(Boolean)
      .sort();
    const studentParts = trimmed
      .split(',')
      .map((s) => normalizeAnswerString(stripOptionPrefix(s)))
      .filter(Boolean)
      .sort();
    isCorrect =
      expectedParts.length > 0 &&
      expectedParts.length === studentParts.length &&
      expectedParts.every((p, i) => p === studentParts[i]);
  } else {
    const normalizedStudent = normalizeAnswerString(stripOptionPrefix(trimmed));
    const normalizedKey = normalizeAnswerString(stripOptionPrefix(question.answerKey));
    isCorrect = normalizedStudent === normalizedKey;
    if (!isCorrect && question.options && question.options.length > 0 && /^[a-h]$/i.test(normalizedKey)) {
      const idx = normalizedKey.charCodeAt(0) - 97;
      const keyedOption = question.options[idx];
      if (keyedOption) {
        isCorrect = normalizedStudent === normalizeAnswerString(stripOptionPrefix(keyedOption));
      }
    }
  }

  const penalty = isCorrect ? 0 : Math.max(0, negativeMarking);
  const obtainedMarks = isCorrect ? question.marks : Number((-penalty).toFixed(2));

  return {
    ...baseEval,
    obtainedMarks,
    isCorrect,
    reason: isCorrect
      ? `Exact match with answer key (${question.marks}/${question.marks}).`
      : penalty > 0
        ? `Incorrect answer. Expected "${question.answerKey}". Negative marking of -${penalty} applied.`
        : `Incorrect answer. Expected "${question.answerKey}".`,
    missingConcepts: isCorrect ? [] : [question.topic],
    suggestions: isCorrect
      ? []
      : [question.explanation ? question.explanation : `Revise key rules and definitions under ${question.topic}.`],
    gradingSource: 'deterministic',
  };
}

export function aggregateAttemptTotals(
  evaluations: QuestionEvaluation[],
  totalMarks: number
): {
  obtainedMarks: number;
  percentage: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
} {
  let obtained = 0;
  let correctCount = 0;
  let incorrectCount = 0;
  let unansweredCount = 0;

  for (const ev of evaluations) {
    obtained += Number(ev.obtainedMarks || 0);
    if (ev.gradingSource === 'unanswered' || ev.studentAnswer.trim() === '') {
      unansweredCount += 1;
    } else if (ev.obtainedMarks >= ev.maxMarks * 0.6 && ev.obtainedMarks > 0) {
      correctCount += 1;
    } else {
      incorrectCount += 1;
    }
  }

  const obtainedMarks = Number(obtained.toFixed(2));
  const percentage =
    totalMarks > 0 ? Number(((obtainedMarks / totalMarks) * 100).toFixed(1)) : 0;

  return { obtainedMarks, percentage, correctCount, incorrectCount, unansweredCount };
}

export function normalizeWeights(weights: PreparednessWeights): PreparednessWeights {
  const sum =
    weights.syllabus +
    weights.assessment +
    weights.coverage +
    weights.consistency +
    weights.timeManagement;
  if (sum <= 0) return DEFAULT_PREPAREDNESS_WEIGHTS;
  return {
    syllabus: weights.syllabus / sum,
    assessment: weights.assessment / sum,
    coverage: weights.coverage / sum,
    consistency: weights.consistency / sum,
    timeManagement: weights.timeManagement / sum,
  };
}

export function calculatePreparedness(
  chapters: ChapterItem[],
  attempts: ExamAttemptRecord[],
  weights: PreparednessWeights = DEFAULT_PREPAREDNESS_WEIGHTS,
  subjectId?: string
): PreparednessResult {
  const scopedChapters = subjectId
    ? chapters.filter((c) => c.subjectId === subjectId)
    : chapters;
  const scopedAttempts = (subjectId
    ? attempts.filter((a) => a.subjectId === subjectId)
    : attempts
  ).filter((a) => a.status === 'evaluated');

  const allTopics = scopedChapters.flatMap((c) => c.topics);
  const completedTopics = allTopics.filter((t) => t.completed).length;
  const syllabusCompletionPercent =
    allTopics.length > 0 ? Math.round((completedTopics / allTopics.length) * 100) : 0;

  const questionsAttempted = scopedAttempts.reduce(
    (sum, a) => sum + Math.max(0, a.questionCount - a.unansweredCount),
    0
  );

  // Unique topics assessed
  const assessedTopics = new Set<string>();
  for (const attempt of scopedAttempts) {
    for (const ev of attempt.evaluations) {
      if (ev.topic) assessedTopics.add(ev.topic.trim().toLowerCase());
    }
  }
  const syllabusTopicSet = new Set(allTopics.map((t) => t.title.trim().toLowerCase()));
  let coveredSyllabusCount = 0;
  for (const title of syllabusTopicSet) {
    if (assessedTopics.has(title)) coveredSyllabusCount += 1;
  }
  const topicCoveragePercent =
    syllabusTopicSet.size > 0
      ? Math.round((coveredSyllabusCount / syllabusTopicSet.size) * 100)
      : Math.min(100, assessedTopics.size * 20);

  const avgScore =
    scopedAttempts.length > 0
      ? scopedAttempts.reduce((sum, a) => sum + Math.max(0, a.percentage), 0) / scopedAttempts.length
      : 0;

  // Hard guard: Do NOT fabricate a readiness score without enough assessment evidence.
  if (scopedAttempts.length < 2 || questionsAttempted < 6) {
    return {
      hasSufficientData: false,
      score: null,
      category: 'Insufficient Data',
      confidenceLevel: 'Insufficient',
      message: 'Insufficient assessment data to estimate preparedness reliably.',
      rationale:
        'Complete at least 2 evaluated mock examinations (minimum 6 attempted questions) so PrepCard can calculate an evidence-backed readiness score with consistency metrics.',
      components: {
        syllabusMastery: syllabusCompletionPercent,
        assessmentPerformance: Math.round(avgScore),
        topicCoverage: topicCoveragePercent,
        consistency: 0,
        timeManagement: 0,
      },
      metrics: {
        assessmentsCompleted: scopedAttempts.length,
        questionsAttempted,
        syllabusCompletionPercent,
        topicCoveragePercent,
        averageScorePercent: Math.round(avgScore),
      },
    };
  }

  // Consistency: inversely proportional to standard deviation of scores
  const mean = avgScore;
  const variance =
    scopedAttempts.reduce((sum, a) => sum + Math.pow(Math.max(0, a.percentage) - mean, 2), 0) /
    scopedAttempts.length;
  const stdDev = Math.sqrt(variance);
  const consistencyScore = Math.max(0, Math.min(100, Math.round(100 - stdDev * 1.8)));

  // Time management: sweet spot is using 55%–100% of allotted time with good completion rate
  const timeRatios = scopedAttempts.map((a) => {
    const allowedSec = Math.max(60, a.durationMinutes * 60);
    const ratio = a.timeSpentSeconds / allowedSec;
    const completionRatio = a.questionCount > 0 ? (a.questionCount - a.unansweredCount) / a.questionCount : 0;
    const pacingScore = ratio <= 1.0 ? (ratio >= 0.45 ? 100 : 75) : Math.max(30, 100 - (ratio - 1) * 80);
    return pacingScore * 0.5 + completionRatio * 100 * 0.5;
  });
  const timeManagementScore = Math.round(
    timeRatios.reduce((s, v) => s + v, 0) / timeRatios.length
  );

  const w = normalizeWeights(weights);
  const rawScore =
    syllabusCompletionPercent * w.syllabus +
    avgScore * w.assessment +
    topicCoveragePercent * w.coverage +
    consistencyScore * w.consistency +
    timeManagementScore * w.timeManagement;
  const finalScore = Math.max(0, Math.min(100, Math.round(rawScore)));

  let category: PreparednessResult['category'];
  if (finalScore >= 85) category = 'Strong examination readiness';
  else if (finalScore >= 72) category = 'Well prepared';
  else if (finalScore >= 58) category = 'Moderately prepared';
  else if (finalScore >= 42) category = 'Developing';
  else category = 'Needs significant preparation';

  let confidenceLevel: PreparednessResult['confidenceLevel'] = 'Low';
  if (scopedAttempts.length >= 5 && topicCoveragePercent >= 60 && questionsAttempted >= 30) {
    confidenceLevel = 'High';
  } else if (scopedAttempts.length >= 3 && (topicCoveragePercent >= 35 || questionsAttempted >= 15)) {
    confidenceLevel = 'Moderate';
  }

  return {
    hasSufficientData: true,
    score: finalScore,
    category,
    confidenceLevel,
    message: `${category} (${confidenceLevel} confidence across ${scopedAttempts.length} assessments).`,
    rationale: `Derived from syllabus mastery (${syllabusCompletionPercent}%), average mock score (${Math.round(avgScore)}%), topic coverage (${topicCoveragePercent}%), consistency (${consistencyScore}%), and pacing (${timeManagementScore}%).`,
    components: {
      syllabusMastery: syllabusCompletionPercent,
      assessmentPerformance: Math.round(avgScore),
      topicCoverage: topicCoveragePercent,
      consistency: consistencyScore,
      timeManagement: timeManagementScore,
    },
    metrics: {
      assessmentsCompleted: scopedAttempts.length,
      questionsAttempted,
      syllabusCompletionPercent,
      topicCoveragePercent,
      averageScorePercent: Math.round(avgScore),
    },
  };
}

export function analyzeTopicFrequency(questions: QuestionItem[]): TopicFrequencyInsight[] {
  const map = new Map<
    string,
    {
      topic: string;
      chapterId?: string;
      appearances: number;
      totalMarks: number;
      years: Set<number>;
      difficultySum: number;
      types: Set<QuestionType>;
    }
  >();

  const diffScore = (d: string) => (d === 'easy' ? 1 : d === 'hard' ? 3 : 2);

  for (const q of questions) {
    const key = q.topic.trim().toLowerCase();
    if (!key) continue;
    if (!map.has(key)) {
      map.set(key, {
        topic: q.topic.trim(),
        chapterId: q.chapterId,
        appearances: 0,
        totalMarks: 0,
        years: new Set(),
        difficultySum: 0,
        types: new Set(),
      });
    }
    const entry = map.get(key)!;
    entry.appearances += 1;
    entry.totalMarks += Number(q.marks || 0);
    if (q.year) entry.years.add(q.year);
    entry.difficultySum += diffScore(q.difficulty);
    entry.types.add(q.questionType);
  }

  return Array.from(map.values())
    .map((entry) => {
      const avgD = entry.difficultySum / Math.max(1, entry.appearances);
      const averageDifficulty = avgD < 1.6 ? 'easy' : avgD > 2.4 ? 'hard' : 'medium';
      return {
        topic: entry.topic,
        chapterId: entry.chapterId,
        appearances: entry.appearances,
        totalMarks: Number(entry.totalMarks.toFixed(1)),
        years: Array.from(entry.years).sort((a, b) => a - b),
        averageDifficulty,
        questionTypes: Array.from(entry.types),
      } as TopicFrequencyInsight;
    })
    .sort((a, b) => b.appearances - a.appearances || b.totalMarks - a.totalMarks);
}

export function generateStudyRecommendations(
  chapters: ChapterItem[],
  attempts: ExamAttemptRecord[],
  revisedTopicIds: string[] = []
): StudyRecommendation[] {
  const topicPerf = new Map<
    string,
    { topic: string; subjectId: string; chapterId?: string; obtained: number; max: number; count: number }
  >();

  for (const attempt of attempts.filter((a) => a.status === 'evaluated')) {
    for (const ev of attempt.evaluations) {
      const key = `${attempt.subjectId}::${ev.topic.trim().toLowerCase()}`;
      if (!topicPerf.has(key)) {
        topicPerf.set(key, {
          topic: ev.topic.trim(),
          subjectId: attempt.subjectId,
          chapterId: ev.chapterId,
          obtained: 0,
          max: 0,
          count: 0,
        });
      }
      const entry = topicPerf.get(key)!;
      entry.obtained += Math.max(0, ev.obtainedMarks);
      entry.max += Math.max(0, ev.maxMarks);
      entry.count += 1;
    }
  }

  const recs: StudyRecommendation[] = [];

  for (const entry of topicPerf.values()) {
    const pct = entry.max > 0 ? Math.round((entry.obtained / entry.max) * 100) : 0;
    if (pct < 70) {
      recs.push({
        id: `rec_perf_${entry.subjectId}_${normalizeAnswerString(entry.topic).slice(0, 24)}`,
        priority: pct < 48 ? 'high' : 'medium',
        subjectId: entry.subjectId,
        chapterId: entry.chapterId,
        topic: entry.topic,
        title: `Revise ${entry.topic}`,
        reason: `You scored ${pct}% in ${entry.topic} across ${entry.count} evaluated question(s). Revise core definitions and attempt a targeted practice set.`,
        suggestedQuestionCount: pct < 48 ? 10 : 6,
        averageScorePercent: pct,
        actionType: 'revise_and_practice',
      });
    }
  }

  // Recommend uncompleted syllabus chapters
  for (const ch of chapters) {
    const pending = ch.topics.filter((t) => !t.completed && !revisedTopicIds.includes(t.id));
    if (pending.length > 0) {
      recs.push({
        id: `rec_syl_${ch.id}`,
        priority: pending.length >= 2 ? 'medium' : 'low',
        subjectId: ch.subjectId,
        chapterId: ch.id,
        topic: pending[0].title,
        title: `Complete ${ch.title}`,
        reason: `${pending.length} topic(s) remain uncompleted in Unit ${ch.unitNumber}, starting with "${pending[0].title}".`,
        suggestedQuestionCount: 5,
        averageScorePercent: null,
        actionType: 'syllabus_completion',
      });
    }
  }

  return recs
    .sort((a, b) => {
      const rank = (p: string) => (p === 'high' ? 0 : p === 'medium' ? 1 : 2);
      return rank(a.priority) - rank(b.priority);
    })
    .slice(0, 6);
}

export function selectQuestionsForLocalMock(
  pool: QuestionItem[],
  config: MockExamConfig
): { questions: QuestionItem[]; warnings: string[] } {
  const warnings: string[] = [];
  const filtered = pool.filter((q) => {
    if (q.subjectId !== config.subjectId) return false;
    if (config.chapterIds.length > 0 && q.chapterId && !config.chapterIds.includes(q.chapterId)) {
      return false;
    }
    if (
      config.mode === 'previous_paper' &&
      config.previousPaperYears.length > 0 &&
      q.year &&
      !config.previousPaperYears.includes(q.year)
    ) {
      return false;
    }
    if (config.difficulty !== 'mixed' && q.difficulty !== config.difficulty) return false;
    return true;
  });

  const usablePool = filtered.length > 0 ? filtered : pool.filter((q) => q.subjectId === config.subjectId);
  if (filtered.length === 0 && usablePool.length > 0) {
    warnings.push('Exact filter combination had too few matching questions; broadened selection within this subject.');
  }

  const picked: QuestionItem[] = [];
  const usedIds = new Set<string>();
  let remainingMarks = config.targetMarks;

  // Match requested section specs first
  for (const sec of config.sections) {
    const candidates = usablePool.filter(
      (q) => !usedIds.has(q.id) && q.questionType === sec.questionType && q.marks === sec.marksPerQuestion
    );
    for (let i = 0; i < sec.questionCount && i < candidates.length; i++) {
      picked.push(candidates[i]);
      usedIds.add(candidates[i].id);
      remainingMarks -= candidates[i].marks;
    }
  }

  // Greedily fill remaining marks without exceeding target
  const rest = usablePool
    .filter((q) => !usedIds.has(q.id))
    .sort((a, b) => b.marks - a.marks);

  for (const q of rest) {
    if (remainingMarks <= 0.01) break;
    if (q.marks <= remainingMarks + 0.01) {
      picked.push(q);
      usedIds.add(q.id);
      remainingMarks -= q.marks;
    }
  }

  if (Math.abs(remainingMarks) > 0.01) {
    warnings.push(
      `Local question bank covers ${Number((config.targetMarks - remainingMarks).toFixed(1))} of ${config.targetMarks} requested marks. Switch to Gemini AI generation or add more verified questions to hit the exact total.`
    );
  }

  return { questions: picked, warnings };
}

export interface DerivedSyllabusTopicSummary {
  topic: string;
  count: number;
  totalMarks: number;
  avgMarks: number;
}

export interface DerivedSyllabusResult {
  topics: string[];
  topicSummary: DerivedSyllabusTopicSummary[];
  historicalExamples: Array<{
    text: string;
    topic: string;
    marks: number;
    year?: number;
  }>;
}

export function deriveSyllabusFromUploadedQuestions(
  questions: QuestionItem[]
): DerivedSyllabusResult {
  const topicMap = new Map<string, { topic: string; count: number; totalMarks: number }>();

  for (const q of questions) {
    const label = (q.topic || '').trim();
    const key = label.toLowerCase();
    if (!key) continue;
    if (!topicMap.has(key)) {
      topicMap.set(key, { topic: label, count: 0, totalMarks: 0 });
    }
    const entry = topicMap.get(key)!;
    entry.count += 1;
    entry.totalMarks += Math.max(0, Number(q.marks || 0));
  }

  const topicSummary = Array.from(topicMap.values())
    .map((entry) => ({
      topic: entry.topic,
      count: entry.count,
      totalMarks: Number(entry.totalMarks.toFixed(1)),
      avgMarks: Number((entry.totalMarks / Math.max(1, entry.count)).toFixed(1)),
    }))
    .sort((a, b) => b.count - a.count || b.totalMarks - a.totalMarks)
    .slice(0, 80);

  const seenText = new Set<string>();
  const historicalExamples: DerivedSyllabusResult['historicalExamples'] = [];
  for (const q of questions) {
    if (historicalExamples.length >= 12) break;
    const text = (q.text || '').trim();
    if (!text) continue;
    const sig = normalizeAnswerString(text).slice(0, 140);
    if (seenText.has(sig)) continue;
    seenText.add(sig);
    historicalExamples.push({
      text: text.slice(0, 1100),
      topic: (q.topic || 'General').trim().slice(0, 160),
      marks: Math.max(0.5, Number(q.marks || 1)),
      ...(typeof q.year === 'number' ? { year: q.year } : {}),
    });
  }

  return {
    topics: topicSummary.map((t) => t.topic),
    topicSummary,
    historicalExamples,
  };
}

export interface SelectUploadedOptions {
  subjectId?: string;
  paperIds?: string[];
  difficulty?: Difficulty | 'mixed';
  count: number;
  shuffle?: boolean;
  seed?: number;
}

function createDeterministicRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (1664525 * state + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

export function selectUploadedQuestionsForExam(
  questions: QuestionItem[],
  options: SelectUploadedOptions
): QuestionItem[] {
  const paperSet = options.paperIds && options.paperIds.length > 0 ? new Set(options.paperIds) : null;
  const seen = new Set<string>();
  const candidates: QuestionItem[] = [];

  for (const q of questions) {
    if (options.subjectId && q.subjectId !== options.subjectId) continue;
    if (paperSet && (!q.paperId || !paperSet.has(q.paperId))) continue;
    if (options.difficulty && options.difficulty !== 'mixed' && q.difficulty !== options.difficulty) continue;
    const sig = normalizeAnswerString(q.text).slice(0, 140);
    if (sig && seen.has(sig)) continue;
    if (sig) seen.add(sig);
    candidates.push(q);
  }

  if (options.shuffle && candidates.length > 1) {
    const rng = typeof options.seed === 'number' ? createDeterministicRng(options.seed) : Math.random;
    for (let i = candidates.length - 1; i > 0; i--) {
      const j = Math.floor(rng() * (i + 1));
      const tmp = candidates[i];
      candidates[i] = candidates[j];
      candidates[j] = tmp;
    }
  }

  const clampedCount = Math.max(0, Math.min(Math.floor(options.count || 0), candidates.length));
  return candidates.slice(0, clampedCount);
}

export function mergeOriginalAndGeneratedQuestions(
  originals: QuestionItem[],
  generated: QuestionItem[]
): {
  questions: QuestionItem[];
  originalCount: number;
  generatedCount: number;
  skippedDuplicates: number;
} {
  const seen = new Set<string>();
  const merged: QuestionItem[] = [];
  let originalCount = 0;
  let generatedCount = 0;
  let skippedDuplicates = 0;

  for (const q of originals) {
    const sig = normalizeAnswerString(q.text).slice(0, 140);
    if (sig && seen.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }
    if (sig) seen.add(sig);
    merged.push(q);
    originalCount += 1;
  }

  for (const q of generated) {
    const sig = normalizeAnswerString(q.text).slice(0, 140);
    if (sig && seen.has(sig)) {
      skippedDuplicates += 1;
      continue;
    }
    if (sig) seen.add(sig);
    merged.push(q);
    generatedCount += 1;
  }

  return {
    questions: merged,
    originalCount,
    generatedCount,
    skippedDuplicates,
  };
}

export function toIsoTimestamp(value: unknown, fallback?: string): string {
  if (typeof value === 'string' && value.trim()) {
    const parsed = Date.parse(value);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    const d = new Date(value);
    if (!Number.isNaN(d.getTime())) return d.toISOString();
  }
  if (value && typeof value === 'object') {
    const maybeTs = value as { toDate?: () => Date; seconds?: number };
    if (typeof maybeTs.toDate === 'function') {
      const d = maybeTs.toDate();
      if (d instanceof Date && !Number.isNaN(d.getTime())) return d.toISOString();
    }
    if (typeof maybeTs.seconds === 'number' && Number.isFinite(maybeTs.seconds)) {
      const d = new Date(maybeTs.seconds * 1000);
      if (!Number.isNaN(d.getTime())) return d.toISOString();
    }
  }
  return fallback || new Date().toISOString();
}

export function calculateNextStreak(
  lastStudyDate: string,
  currentStreak: number,
  today: string
): { streakDays: number; lastStudyDate: string } {
  const safeStreak = Math.max(0, Math.floor(Number(currentStreak) || 0));
  if (!lastStudyDate) return { streakDays: Math.max(1, safeStreak || 1), lastStudyDate: today };
  if (lastStudyDate === today) {
    return { streakDays: Math.max(1, safeStreak), lastStudyDate: today };
  }
  const prevMs = Date.parse(`${lastStudyDate.slice(0, 10)}T00:00:00Z`);
  const todayMs = Date.parse(`${today.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(prevMs) || Number.isNaN(todayMs)) {
    return { streakDays: 1, lastStudyDate: today };
  }
  const diffDays = Math.round((todayMs - prevMs) / 86_400_000);
  if (diffDays === 1) {
    return { streakDays: safeStreak + 1, lastStudyDate: today };
  }
  if (diffDays < 1) {
    return { streakDays: Math.max(1, safeStreak), lastStudyDate };
  }
  return { streakDays: 1, lastStudyDate: today };
}

export function validateWorkspaceImport(
  raw: unknown
): { ok: true; workspace: PrepCardWorkspaceState } | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { ok: false, error: 'Backup file must contain a JSON object.' };
  }
  const obj = raw as Record<string, unknown>;
  if (!obj.profile || typeof obj.profile !== 'object' || Array.isArray(obj.profile)) {
    return { ok: false, error: 'Missing valid "profile" object in backup.' };
  }
  const requiredArrays = ['subjects', 'chapters', 'papers', 'questions', 'attempts'] as const;
  for (const key of requiredArrays) {
    if (!Array.isArray(obj[key])) {
      return { ok: false, error: `Missing valid "${key}" array in backup.` };
    }
  }
  if (!obj.preferences || typeof obj.preferences !== 'object' || Array.isArray(obj.preferences)) {
    return { ok: false, error: 'Missing valid "preferences" object in backup.' };
  }

  const prefs = obj.preferences as Record<string, unknown>;
  const rawWeights = (prefs.weights && typeof prefs.weights === 'object' ? prefs.weights : {}) as Record<string, unknown>;

  const normalized: PrepCardWorkspaceState = {
    isDemoMode: Boolean(obj.isDemoMode),
    profile: obj.profile as PrepCardWorkspaceState['profile'],
    subjects: obj.subjects as PrepCardWorkspaceState['subjects'],
    chapters: obj.chapters as PrepCardWorkspaceState['chapters'],
    papers: obj.papers as PrepCardWorkspaceState['papers'],
    questions: obj.questions as PrepCardWorkspaceState['questions'],
    attempts: obj.attempts as PrepCardWorkspaceState['attempts'],
    preferences: {
      aiModel: prefs.aiModel === 'gemini-3.5-flash-lite' ? 'gemini-3.5-flash-lite' : 'gemini-helium',
      dailyGoalQuestions: Math.max(1, Math.min(200, Number(prefs.dailyGoalQuestions) || 15)),
      targetScorePercent: Math.max(30, Math.min(100, Number(prefs.targetScorePercent) || 80)),
      weights: {
        syllabus: Number(rawWeights.syllabus ?? DEFAULT_PREPAREDNESS_WEIGHTS.syllabus),
        assessment: Number(rawWeights.assessment ?? DEFAULT_PREPAREDNESS_WEIGHTS.assessment),
        coverage: Number(rawWeights.coverage ?? DEFAULT_PREPAREDNESS_WEIGHTS.coverage),
        consistency: Number(rawWeights.consistency ?? DEFAULT_PREPAREDNESS_WEIGHTS.consistency),
        timeManagement: Number(rawWeights.timeManagement ?? DEFAULT_PREPAREDNESS_WEIGHTS.timeManagement),
      },
    },
    streakDays: Math.max(0, Math.floor(Number(obj.streakDays) || 0)),
    lastStudyDate:
      typeof obj.lastStudyDate === 'string' && obj.lastStudyDate.trim()
        ? obj.lastStudyDate.slice(0, 10)
        : new Date().toISOString().slice(0, 10),
    revisedTopicIds: Array.isArray(obj.revisedTopicIds)
      ? obj.revisedTopicIds.filter((item): item is string => typeof item === 'string')
      : [],
  };

  return { ok: true, workspace: normalized };
}
