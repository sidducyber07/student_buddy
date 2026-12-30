export type AppSection =
  | 'dashboard'
  | 'syllabus'
  | 'vault'
  | 'intelligence'
  | 'mock-generator'
  | 'exam'
  | 'question-bank'
  | 'reports'
  | 'downloads'
  | 'settings';

export type QuestionType =
  | 'mcq'
  | 'multi_select'
  | 'true_false'
  | 'fill_blank'
  | 'match'
  | 'short_answer'
  | 'long_answer'
  | 'numerical'
  | 'case_based'
  | 'application'
  | 'coding';

export type Difficulty = 'easy' | 'medium' | 'hard';

export type ProvenanceType =
  | 'official_source'
  | 'verified_extracted'
  | 'ai_generated'
  | 'ai_modified_historical';

export type VerificationStatus = 'verified' | 'needs_review' | 'unverified';

export type PaperSourceType = 'manual_upload' | 'configured_source' | 'demo_sample';

export type ExtractionStatus = 'pending' | 'processing' | 'completed' | 'needs_review' | 'failed';

export type MockMode = 'previous_paper' | 'syllabus' | 'hybrid' | 'targeted_practice';

export type MockBuildFlow = 'uploaded_only' | 'hybrid_from_uploads';

export type AIModelId = 'gemini-helium' | 'gemini-3.5-flash-lite';

export interface AcademicProfile {
  id: string;
  country: string;
  institution: string;
  course: string;
  academicLevel: string;
  examType: string;
  syllabusVersion: string;
  targetExamDate: string;
  defaultMaxMarks: number;
  defaultDurationMinutes: number;
  updatedAt: string;
}

export interface TopicItem {
  id: string;
  title: string;
  completed: boolean;
  revisedAt?: string;
}

export interface ChapterItem {
  id: string;
  subjectId: string;
  unitNumber: number;
  title: string;
  topics: TopicItem[];
}

export interface SubjectItem {
  id: string;
  name: string;
  code: string;
  examDate: string;
  maxMarks: number;
  durationMinutes: number;
}

export interface QuestionPaperItem {
  id: string;
  subjectId: string;
  title: string;
  year: number;
  examType: string;
  sourceType: PaperSourceType;
  sourceUrl?: string;
  retrievalDate?: string;
  fileName?: string;
  fileMimeType?: string;
  extractionStatus: ExtractionStatus;
  questionCount: number;
  maxMarks: number;
  uploadedAt: string;
  notes?: string;
}

export interface QuestionItem {
  id: string;
  subjectId: string;
  chapterId?: string;
  paperId?: string;
  topic: string;
  text: string;
  questionType: QuestionType;
  marks: number;
  difficulty: Difficulty;
  year?: number;
  options?: string[];
  answerKey: string;
  evaluationCriteria?: string;
  explanation?: string;
  provenance: ProvenanceType;
  confidence?: number;
  verificationStatus: VerificationStatus;
  bookmarked: boolean;
  sourceLocation?: string;
  section?: string;
  createdAt: string;
}

export interface ExamSectionSpec {
  id: string;
  title: string;
  questionType: QuestionType;
  questionCount: number;
  marksPerQuestion: number;
  optionalNote?: string;
}

export interface MockExamConfig {
  title: string;
  subjectId: string;
  chapterIds: string[];
  mode: MockMode;
  targetMarks: number;
  durationMinutes: number;
  difficulty: Difficulty | 'mixed';
  negativeMarking: number;
  previousPaperYears: number[];
  sections: ExamSectionSpec[];
  showAnswersInPractice: boolean;
  hideExplanationsDuringExam: boolean;
}

export interface ActiveExamPaper {
  id: string;
  title: string;
  subjectId: string;
  mode: MockMode;
  totalMarks: number;
  durationMinutes: number;
  negativeMarking: number;
  practiceMode: boolean;
  instructions: string[];
  questions: QuestionItem[];
  validationWarnings: string[];
  startedAt: string;
}

export type QuestionPaletteStatus =
  | 'not_visited'
  | 'visited_unanswered'
  | 'answered'
  | 'marked_for_review'
  | 'answered_and_marked';

export interface DraftAnswerEntry {
  value: string;
  visited: boolean;
  markedForReview: boolean;
  savedAt?: string;
}

export interface QuestionEvaluation {
  id: string;
  questionId: string;
  questionText: string;
  chapterId?: string;
  topic: string;
  questionType: QuestionType;
  difficulty: Difficulty;
  studentAnswer: string;
  referenceAnswer: string;
  maxMarks: number;
  obtainedMarks: number;
  isCorrect: boolean;
  reason: string;
  missingConcepts: string[];
  suggestions: string[];
  gradingSource: 'deterministic' | 'ai_estimated' | 'unanswered';
}

export interface ExamAttemptRecord {
  id: string;
  subjectId: string;
  title: string;
  mode: MockMode;
  status: 'in_progress' | 'submitted' | 'evaluated';
  totalMarks: number;
  obtainedMarks: number;
  percentage: number;
  durationMinutes: number;
  timeSpentSeconds: number;
  negativeMarking: number;
  questionCount: number;
  correctCount: number;
  incorrectCount: number;
  unansweredCount: number;
  createdAt: string;
  evaluations: QuestionEvaluation[];
}

export interface PreparednessWeights {
  syllabus: number;
  assessment: number;
  coverage: number;
  consistency: number;
  timeManagement: number;
}

export interface UserPreferences {
  aiModel: AIModelId;
  dailyGoalQuestions: number;
  targetScorePercent: number;
  weights: PreparednessWeights;
}

export interface PreparednessResult {
  hasSufficientData: boolean;
  score: number | null;
  category:
    | 'Insufficient Data'
    | 'Needs significant preparation'
    | 'Developing'
    | 'Moderately prepared'
    | 'Well prepared'
    | 'Strong examination readiness';
  confidenceLevel: 'Insufficient' | 'Low' | 'Moderate' | 'High';
  message: string;
  rationale: string;
  components: {
    syllabusMastery: number;
    assessmentPerformance: number;
    topicCoverage: number;
    consistency: number;
    timeManagement: number;
  };
  metrics: {
    assessmentsCompleted: number;
    questionsAttempted: number;
    syllabusCompletionPercent: number;
    topicCoveragePercent: number;
    averageScorePercent: number;
  };
}

export interface StudyRecommendation {
  id: string;
  priority: 'high' | 'medium' | 'low';
  subjectId: string;
  chapterId?: string;
  topic: string;
  title: string;
  reason: string;
  suggestedQuestionCount: number;
  averageScorePercent: number | null;
  actionType: 'revise_and_practice' | 'syllabus_completion' | 'consistency_mock';
}

export interface TopicFrequencyInsight {
  topic: string;
  chapterId?: string;
  appearances: number;
  totalMarks: number;
  years: number[];
  averageDifficulty: Difficulty;
  questionTypes: QuestionType[];
}

export interface PrepCardWorkspaceState {
  isDemoMode: boolean;
  profile: AcademicProfile;
  subjects: SubjectItem[];
  chapters: ChapterItem[];
  papers: QuestionPaperItem[];
  questions: QuestionItem[];
  attempts: ExamAttemptRecord[];
  preferences: UserPreferences;
  streakDays: number;
  lastStudyDate: string;
  revisedTopicIds: string[];
}
