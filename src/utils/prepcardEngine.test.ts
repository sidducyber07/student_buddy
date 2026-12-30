import test from 'node:test';
import assert from 'node:assert/strict';
import {
  aggregateAttemptTotals,
  analyzeTopicFrequency,
  calculateMarksFromSections,
  calculateNextStreak,
  calculatePreparedness,
  deriveSyllabusFromUploadedQuestions,
  generateStudyRecommendations,
  getQuestionPaletteStatus,
  gradeObjectiveQuestion,
  mergeOriginalAndGeneratedQuestions,
  selectUploadedQuestionsForExam,
  stripOptionPrefix,
  toIsoTimestamp,
  validateMockPaper,
  validateWorkspaceImport,
} from './prepcardEngine';
import type { ChapterItem, ExamAttemptRecord, QuestionItem } from '../types/prepcard';

const sampleQuestion: QuestionItem = {
  id: 'q1',
  subjectId: 'phy',
  chapterId: 'ch1',
  topic: 'Electrostatics',
  text: 'What is the SI unit of electric potential?',
  questionType: 'mcq',
  marks: 2,
  difficulty: 'easy',
  year: 2024,
  options: ['Newton', 'Volt', 'Coulomb', 'Ohm'],
  answerKey: 'Volt',
  explanation: 'Electric potential is work per unit charge (J/C = Volt).',
  provenance: 'verified_extracted',
  verificationStatus: 'verified',
  bookmarked: false,
  createdAt: '2025-01-01T00:00:00Z',
};

test('calculateMarksFromSections sums count * marks accurately', () => {
  const total = calculateMarksFromSections([
    { id: 's1', title: 'Part A', questionType: 'mcq', questionCount: 5, marksPerQuestion: 1 },
    { id: 's2', title: 'Part B', questionType: 'short_answer', questionCount: 3, marksPerQuestion: 5 },
  ]);
  assert.equal(total, 20);
});

test('validateMockPaper catches marks mismatch and duplicates', () => {
  const res = validateMockPaper([sampleQuestion, { ...sampleQuestion, id: 'q2' }], 10);
  assert.equal(res.valid, false);
  assert.equal(res.actualTotalMarks, 4);
  assert.deepEqual(res.duplicateIndices, [1]);
  assert.ok(res.errors.length >= 2);
});

test('validateMockPaper passes valid unique paper matching target marks', () => {
  const res = validateMockPaper(
    [
      sampleQuestion,
      { ...sampleQuestion, id: 'q2', text: 'Define Gauss law in electrostatics.', marks: 3 },
    ],
    5
  );
  assert.equal(res.valid, true);
  assert.equal(res.actualTotalMarks, 5);
  assert.equal(res.errors.length, 0);
});

test('gradeObjectiveQuestion awards full marks, negative marks, and unanswered properly', () => {
  const ok = gradeObjectiveQuestion(sampleQuestion, 'volt', 0.5);
  assert.equal(ok.obtainedMarks, 2);
  assert.equal(ok.isCorrect, true);
  assert.equal(ok.gradingSource, 'deterministic');

  const wrong = gradeObjectiveQuestion(sampleQuestion, 'Newton', 0.5);
  assert.equal(wrong.obtainedMarks, -0.5);
  assert.equal(wrong.isCorrect, false);

  const blank = gradeObjectiveQuestion(sampleQuestion, '   ', 0.5);
  assert.equal(blank.obtainedMarks, 0);
  assert.equal(blank.gradingSource, 'unanswered');
});

test('gradeObjectiveQuestion handles multi_select order-independently', () => {
  const multi: QuestionItem = {
    ...sampleQuestion,
    questionType: 'multi_select',
    answerKey: 'A, C',
  };
  assert.equal(gradeObjectiveQuestion(multi, 'c, a').isCorrect, true);
  assert.equal(gradeObjectiveQuestion(multi, 'A, B').isCorrect, false);
});

test('stripOptionPrefix removes leading labels and gradeObjectiveQuestion matches prefixed MCQ answers', () => {
  assert.equal(stripOptionPrefix('A) Tesla'), 'Tesla');
  assert.equal(stripOptionPrefix('b. Weber'), 'Weber');
  assert.equal(stripOptionPrefix('(C) Henry'), 'Henry');
  assert.equal(stripOptionPrefix('Weber (Wb)'), 'Weber (Wb)');

  const prefixedMcq: QuestionItem = {
    ...sampleQuestion,
    options: ['A) Tesla', 'B) Weber', 'C) Henry', 'D) Farad'],
    answerKey: 'Weber',
  };
  assert.equal(gradeObjectiveQuestion(prefixedMcq, 'B) Weber').isCorrect, true);
  assert.equal(gradeObjectiveQuestion(prefixedMcq, 'B) Weber').obtainedMarks, 2);

  const letterKeyedMcq: QuestionItem = {
    ...sampleQuestion,
    options: ['Tesla', 'Weber', 'Henry', 'Farad'],
    answerKey: 'B',
  };
  assert.equal(gradeObjectiveQuestion(letterKeyedMcq, 'Weber').isCorrect, true);
});

test('getQuestionPaletteStatus returns all 5 exam statuses accurately', () => {
  assert.equal(getQuestionPaletteStatus(undefined), 'not_visited');
  assert.equal(getQuestionPaletteStatus({ value: '', visited: true, markedForReview: false }), 'visited_unanswered');
  assert.equal(getQuestionPaletteStatus({ value: 'Volt', visited: true, markedForReview: false }), 'answered');
  assert.equal(getQuestionPaletteStatus({ value: '', visited: true, markedForReview: true }), 'marked_for_review');
  assert.equal(getQuestionPaletteStatus({ value: 'Volt', visited: true, markedForReview: true }), 'answered_and_marked');
});

test('calculatePreparedness enforces insufficient data guard below threshold', () => {
  const chapters: ChapterItem[] = [
    {
      id: 'ch1',
      subjectId: 'phy',
      unitNumber: 1,
      title: 'Electrostatics',
      topics: [{ id: 't1', title: 'Electrostatics', completed: true }],
    },
  ];
  const oneAttempt: ExamAttemptRecord[] = [
    {
      id: 'a1',
      subjectId: 'phy',
      title: 'Quick Quiz',
      mode: 'syllabus',
      status: 'evaluated',
      totalMarks: 10,
      obtainedMarks: 8,
      percentage: 80,
      durationMinutes: 15,
      timeSpentSeconds: 600,
      negativeMarking: 0,
      questionCount: 4,
      correctCount: 3,
      incorrectCount: 1,
      unansweredCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      evaluations: [],
    },
  ];
  const insufficient = calculatePreparedness(chapters, oneAttempt);
  assert.equal(insufficient.hasSufficientData, false);
  assert.equal(insufficient.score, null);
  assert.equal(insufficient.message, 'Insufficient assessment data to estimate preparedness reliably.');
});

test('calculatePreparedness computes weighted score and confidence with sufficient attempts', () => {
  const chapters: ChapterItem[] = [
    {
      id: 'ch1',
      subjectId: 'phy',
      unitNumber: 1,
      title: 'Unit 1',
      topics: [
        { id: 't1', title: 'Electrostatics', completed: true },
        { id: 't2', title: 'Optics', completed: true },
      ],
    },
  ];
  const attempts: ExamAttemptRecord[] = [
    {
      id: 'a1',
      subjectId: 'phy',
      title: 'Mock 1',
      mode: 'hybrid',
      status: 'evaluated',
      totalMarks: 20,
      obtainedMarks: 16,
      percentage: 80,
      durationMinutes: 30,
      timeSpentSeconds: 1500,
      negativeMarking: 0,
      questionCount: 5,
      correctCount: 4,
      incorrectCount: 1,
      unansweredCount: 0,
      createdAt: '2026-01-01T00:00:00Z',
      evaluations: [
        {
          id: 'e1',
          questionId: 'q1',
          questionText: 'Q1',
          topic: 'Electrostatics',
          questionType: 'mcq',
          difficulty: 'easy',
          studentAnswer: 'A',
          referenceAnswer: 'A',
          maxMarks: 4,
          obtainedMarks: 4,
          isCorrect: true,
          reason: 'ok',
          missingConcepts: [],
          suggestions: [],
          gradingSource: 'deterministic',
        },
      ],
    },
    {
      id: 'a2',
      subjectId: 'phy',
      title: 'Mock 2',
      mode: 'hybrid',
      status: 'evaluated',
      totalMarks: 20,
      obtainedMarks: 17,
      percentage: 85,
      durationMinutes: 30,
      timeSpentSeconds: 1600,
      negativeMarking: 0,
      questionCount: 5,
      correctCount: 4,
      incorrectCount: 1,
      unansweredCount: 0,
      createdAt: '2026-01-02T00:00:00Z',
      evaluations: [
        {
          id: 'e2',
          questionId: 'q2',
          questionText: 'Q2',
          topic: 'Optics',
          questionType: 'mcq',
          difficulty: 'medium',
          studentAnswer: 'B',
          referenceAnswer: 'B',
          maxMarks: 4,
          obtainedMarks: 4,
          isCorrect: true,
          reason: 'ok',
          missingConcepts: [],
          suggestions: [],
          gradingSource: 'deterministic',
        },
      ],
    },
  ];
  const res = calculatePreparedness(chapters, attempts);
  assert.equal(res.hasSufficientData, true);
  assert.ok(res.score !== null && res.score >= 80 && res.score <= 98);
  assert.equal(res.components.topicCoverage, 100);
});

test('analyzeTopicFrequency and generateStudyRecommendations produce actionable evidence', () => {
  const insights = analyzeTopicFrequency([
    sampleQuestion,
    { ...sampleQuestion, id: 'q2', year: 2023, marks: 5, difficulty: 'hard' },
  ]);
  assert.equal(insights[0].topic, 'Electrostatics');
  assert.equal(insights[0].appearances, 2);
  assert.equal(insights[0].totalMarks, 7);
  assert.deepEqual(insights[0].years, [2023, 2024]);

  const recs = generateStudyRecommendations(
    [
      {
        id: 'ch1',
        subjectId: 'phy',
        unitNumber: 1,
        title: 'Electrostatics',
        topics: [{ id: 't1', title: 'Electric Potential', completed: false }],
      },
    ],
    [
      {
        id: 'a1',
        subjectId: 'phy',
        title: 'Test 1',
        mode: 'syllabus',
        status: 'evaluated',
        totalMarks: 10,
        obtainedMarks: 4,
        percentage: 40,
        durationMinutes: 20,
        timeSpentSeconds: 900,
        negativeMarking: 0,
        questionCount: 2,
        correctCount: 0,
        incorrectCount: 2,
        unansweredCount: 0,
        createdAt: '2026-01-01T00:00:00Z',
        evaluations: [
          {
            id: 'e1',
            questionId: 'q1',
            questionText: 'Q1',
            topic: 'Electrostatics',
            questionType: 'short_answer',
            difficulty: 'medium',
            studentAnswer: 'partial',
            referenceAnswer: 'full',
            maxMarks: 10,
            obtainedMarks: 4,
            isCorrect: false,
            reason: 'Missing formula',
            missingConcepts: ['Gauss law'],
            suggestions: ['Review Gauss law'],
            gradingSource: 'ai_estimated',
          },
        ],
      },
    ]
  );
  assert.equal(recs[0].priority, 'high');
  assert.ok(recs[0].reason.includes('40%'));
  assert.deepEqual(
    aggregateAttemptTotals(
      [
        {
          id: 'e1',
          questionId: 'q1',
          questionText: 'Q1',
          topic: 'T',
          questionType: 'mcq',
          difficulty: 'easy',
          studentAnswer: 'A',
          referenceAnswer: 'A',
          maxMarks: 5,
          obtainedMarks: 5,
          isCorrect: true,
          reason: 'ok',
          missingConcepts: [],
          suggestions: [],
          gradingSource: 'deterministic',
        },
      ],
      5
    ),
    { obtainedMarks: 5, percentage: 100, correctCount: 1, incorrectCount: 0, unansweredCount: 0 }
  );
});

test('deriveSyllabusFromUploadedQuestions deduplicates topics, computes marks summary, and builds examples', () => {
  const uploaded: QuestionItem[] = [
    { ...sampleQuestion, id: 'u1', topic: 'Electrostatics', text: 'State Coulomb law.', marks: 2, year: 2023 },
    { ...sampleQuestion, id: 'u2', topic: 'electrostatics', text: 'Derive field due to dipole.', marks: 6, year: 2024 },
    { ...sampleQuestion, id: 'u3', topic: 'Optics', text: 'Explain Snell law.', marks: 3, year: 2024 },
    { ...sampleQuestion, id: 'u4', topic: 'Optics', text: 'Explain Snell law.', marks: 3, year: 2022 }, // duplicate text
  ];
  const derived = deriveSyllabusFromUploadedQuestions(uploaded);
  assert.deepEqual(derived.topics, ['Electrostatics', 'Optics']);
  assert.deepEqual(derived.topicSummary[0], {
    topic: 'Electrostatics',
    count: 2,
    totalMarks: 8,
    avgMarks: 4,
  });
  assert.equal(derived.historicalExamples.length, 3);
  assert.equal(derived.historicalExamples[0].year, 2023);
});

test('selectUploadedQuestionsForExam strictly filters uploaded set without fabricating items', () => {
  const pool: QuestionItem[] = [
    { ...sampleQuestion, id: 'p1', subjectId: 'phy', paperId: 'paper_a', difficulty: 'easy', text: 'Q A1' },
    { ...sampleQuestion, id: 'p2', subjectId: 'phy', paperId: 'paper_a', difficulty: 'hard', text: 'Q A2' },
    { ...sampleQuestion, id: 'p3', subjectId: 'phy', paperId: 'paper_b', difficulty: 'easy', text: 'Q B1' },
    { ...sampleQuestion, id: 'p4', subjectId: 'phy', paperId: 'paper_a', difficulty: 'easy', text: 'Q A1' }, // dup
    { ...sampleQuestion, id: 'p5', subjectId: 'chem', paperId: 'paper_c', difficulty: 'easy', text: 'Q C1' },
  ];

  const picked = selectUploadedQuestionsForExam(pool, {
    subjectId: 'phy',
    paperIds: ['paper_a'],
    difficulty: 'mixed',
    count: 5,
    shuffle: false,
  });
  assert.deepEqual(picked.map((q) => q.id), ['p1', 'p2']);

  const shuffled = selectUploadedQuestionsForExam(pool, {
    subjectId: 'phy',
    difficulty: 'easy',
    count: 2,
    shuffle: true,
    seed: 42,
  });
  assert.equal(shuffled.length, 2);
  assert.ok(shuffled.every((q) => q.subjectId === 'phy' && q.difficulty === 'easy'));
});

test('mergeOriginalAndGeneratedQuestions keeps originals first, preserves provenance, and skips duplicates', () => {
  const originals: QuestionItem[] = [
    { ...sampleQuestion, id: 'orig_1', text: 'Define electric flux.', provenance: 'verified_extracted' },
  ];
  const generated: QuestionItem[] = [
    { ...sampleQuestion, id: 'gen_dup', text: 'define electric flux', provenance: 'ai_generated' },
    { ...sampleQuestion, id: 'gen_new', text: 'Calculate capacitance of parallel plates.', provenance: 'ai_generated' },
  ];
  const merged = mergeOriginalAndGeneratedQuestions(originals, generated);
  assert.equal(merged.originalCount, 1);
  assert.equal(merged.generatedCount, 1);
  assert.equal(merged.skippedDuplicates, 1);
  assert.deepEqual(
    merged.questions.map((q) => ({ id: q.id, provenance: q.provenance })),
    [
      { id: 'orig_1', provenance: 'verified_extracted' },
      { id: 'gen_new', provenance: 'ai_generated' },
    ]
  );
});

test('toIsoTimestamp preserves Firestore Timestamp objects, seconds, ISO strings, and fallbacks', () => {
  const iso = '2026-03-15T10:30:00.000Z';
  assert.equal(toIsoTimestamp({ toDate: () => new Date(iso) }), iso);
  assert.equal(toIsoTimestamp({ seconds: Date.parse(iso) / 1000 }), iso);
  assert.equal(toIsoTimestamp(iso), iso);
  assert.equal(toIsoTimestamp(null, iso), iso);
});

test('calculateNextStreak handles same day, consecutive day, and gaps properly', () => {
  assert.deepEqual(calculateNextStreak('2026-12-30', 4, '2026-12-30'), {
    streakDays: 4,
    lastStudyDate: '2026-12-30',
  });
  assert.deepEqual(calculateNextStreak('2026-12-29', 4, '2026-12-30'), {
    streakDays: 5,
    lastStudyDate: '2026-12-30',
  });
  assert.deepEqual(calculateNextStreak('2026-12-20', 4, '2026-12-30'), {
    streakDays: 1,
    lastStudyDate: '2026-12-30',
  });
});

test('validateWorkspaceImport accepts valid backup and rejects malformed payloads', () => {
  const bad = validateWorkspaceImport({ subjects: [] });
  assert.equal(bad.ok, false);

  const valid = validateWorkspaceImport({
    isDemoMode: false,
    profile: { id: 'p1', country: 'IN' },
    subjects: [],
    chapters: [],
    papers: [],
    questions: [],
    attempts: [],
    preferences: {
      aiModel: 'gemini-3.5-flash-lite',
      dailyGoalQuestions: 25,
      targetScorePercent: 90,
      weights: { syllabus: 40, assessment: 30, coverage: 15, consistency: 10, timeManagement: 5 },
    },
    streakDays: 3,
    lastStudyDate: '2026-12-29',
    revisedTopicIds: ['t1'],
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.workspace.preferences.aiModel, 'gemini-3.5-flash-lite');
    assert.equal(valid.workspace.preferences.targetScorePercent, 90);
    assert.equal(valid.workspace.streakDays, 3);
  }
});

