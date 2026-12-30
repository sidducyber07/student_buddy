import { GoogleGenAI } from '@google/genai';
import { z } from 'zod';

const ALLOWED_MODELS = new Set(['gemini-helium', 'gemini-3.5-flash-lite']);

function getModel(requested?: string): string {
  if (requested && ALLOWED_MODELS.has(requested)) return requested;
  return 'gemini-helium';
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

async function withRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      const retryable = msg.includes('429') || msg.includes('503') || msg.includes('500') || msg.toLowerCase().includes('timeout');
      if (!retryable || attempt === maxRetries) break;
      await new Promise((r) => setTimeout(r, 700 * Math.pow(2, attempt)));
    }
  }
  throw lastError;
}

export async function testGeminiConnection(model?: string): Promise<{ ok: boolean; model: string; message: string; latencyMs: number }> {
  const ai = getClient();
  const activeModel = getModel(model);
  const start = Date.now();
  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: activeModel,
      input: 'Reply with exactly the word READY.',
      generation_config: { thinking_level: 'minimal' },
      store: false,
    })
  );
  const text = (interaction.output_text ?? '').trim();
  if (!text) {
    throw new Error('Received an empty response from Gemini API.');
  }
  return {
    ok: true,
    model: activeModel,
    message: `Connected cleanly to ${activeModel} (${text.slice(0, 24)}).`,
    latencyMs: Date.now() - start,
  };
}

const ExtractedPaperSchema = z.object({
  detectedTitle: z.string(),
  detectedSubject: z.string().optional().default(''),
  detectedYear: z.number().int().min(1950).max(2100).optional(),
  detectedExamType: z.string().optional().default('Examination'),
  detectedMaxMarks: z.number().optional().default(0),
  questions: z.array(
    z.object({
      section: z.string().optional().default('General'),
      questionNumber: z.string().optional().default(''),
      text: z.string().min(1),
      marks: z.number().min(0.5).max(100),
      questionType: z.enum([
        'mcq',
        'multi_select',
        'true_false',
        'fill_blank',
        'match',
        'short_answer',
        'long_answer',
        'numerical',
        'case_based',
        'application',
        'coding',
      ]),
      options: z.array(z.string()).optional().default([]),
      topic: z.string().min(1),
      difficulty: z.enum(['easy', 'medium', 'hard']),
      answerKey: z.string().optional().default(''),
      explanation: z.string().optional().default(''),
      confidence: z.number().min(0).max(1),
      sourceLocation: z.string().optional().default(''),
    })
  ),
});

export async function extractPaperWithGemini(params: {
  fileBase64?: string;
  mimeType: string;
  rawText?: string;
  subjectName: string;
  syllabusTopics: string[];
  model?: string;
}) {
  const ai = getClient();
  const activeModel = getModel(params.model);

  const promptText = `Analyze this examination question paper for the subject "${params.subjectName}".
Available syllabus topics to map questions against (only assign when reasonably confident):
${params.syllabusTopics.length ? params.syllabusTopics.join('; ') : 'None provided yet — infer concise academic topic names.'}

Preserve the ORIGINAL question text accurately without rewriting or silently modifying it.
Extract every question, section, marks, question type, options (if MCQ — omit leading labels like "A)" or "B." so each option holds only its answer text), topic estimate, difficulty estimate, source page/location, and confidence (0.0 to 1.0).
If a question is scanned/unclear or partially legible, lower the confidence score below 0.75 so a student/reviewer verifies it.`;

  const contentBlocks: Array<Record<string, unknown>> = [];
  if (params.fileBase64 && params.mimeType === 'application/pdf') {
    contentBlocks.push({
      type: 'document',
      mime_type: 'application/pdf',
      data: params.fileBase64,
    });
  } else if (params.fileBase64 && params.mimeType.startsWith('image/')) {
    contentBlocks.push({
      type: 'image',
      mime_type: params.mimeType,
      data: params.fileBase64,
    });
  }
  contentBlocks.push({
    type: 'text',
    text: params.rawText ? `${promptText}\n\nDocument text:\n${params.rawText.slice(0, 60000)}` : promptText,
  });

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: activeModel,
      input: contentBlocks as unknown as string,
      system_instruction:
        'You are an exact academic examination paper digitization engine. Never invent questions not present in the document. Preserve wording verbatim.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            detectedTitle: { type: 'string' },
            detectedSubject: { type: 'string' },
            detectedYear: { type: 'integer' },
            detectedExamType: { type: 'string' },
            detectedMaxMarks: { type: 'number' },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  section: { type: 'string' },
                  questionNumber: { type: 'string' },
                  text: { type: 'string' },
                  marks: { type: 'number' },
                  questionType: {
                    type: 'string',
                    enum: [
                      'mcq',
                      'multi_select',
                      'true_false',
                      'fill_blank',
                      'match',
                      'short_answer',
                      'long_answer',
                      'numerical',
                      'case_based',
                      'application',
                      'coding',
                    ],
                  },
                  options: { type: 'array', items: { type: 'string' } },
                  topic: { type: 'string' },
                  difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                  answerKey: { type: 'string' },
                  explanation: { type: 'string' },
                  confidence: { type: 'number' },
                  sourceLocation: { type: 'string' },
                },
                required: ['text', 'marks', 'questionType', 'topic', 'difficulty', 'confidence'],
              },
            },
          },
          required: ['detectedTitle', 'questions'],
        },
      },
      store: false,
    })
  );

  const rawJson = (interaction.output_text ?? '').trim();
  if (!rawJson) throw new Error('Gemini returned an empty extraction result.');
  const parsed = ExtractedPaperSchema.parse(JSON.parse(rawJson));
  const stripLabel = (s: string) => s.replace(/^\s*(?:\(?[A-Ha-h][).:\]]|\d+[).:\]])\s+/, '').trim();
  return {
    ...parsed,
    questions: parsed.questions.map((q) => ({
      ...q,
      options: q.options ? q.options.map(stripLabel) : undefined,
      answerKey: q.answerKey ? stripLabel(q.answerKey) : undefined,
    })),
  };
}

const ExtractedSyllabusSchema = z.object({
  chapters: z.array(
    z.object({
      unitNumber: z.number().int().min(1).max(100),
      title: z.string().min(1),
      topics: z.array(z.string().min(1)).max(35),
    })
  ),
});

export async function extractSyllabusWithGemini(params: {
  fileBase64?: string;
  mimeType: string;
  rawText?: string;
  subjectName: string;
  model?: string;
}) {
  const ai = getClient();
  const activeModel = getModel(params.model);

  const blocks: Array<Record<string, unknown>> = [];
  if (params.fileBase64 && params.mimeType === 'application/pdf') {
    blocks.push({ type: 'document', mime_type: 'application/pdf', data: params.fileBase64 });
  } else if (params.fileBase64 && params.mimeType.startsWith('image/')) {
    blocks.push({ type: 'image', mime_type: params.mimeType, data: params.fileBase64 });
  }
  blocks.push({
    type: 'text',
    text: `Extract the structured syllabus units/chapters and individual topics for "${params.subjectName}". Do not fabricate units outside the provided document.${
      params.rawText ? `\n\nSyllabus content:\n${params.rawText.slice(0, 60000)}` : ''
    }`,
  });

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: activeModel,
      input: blocks as unknown as string,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            chapters: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  unitNumber: { type: 'integer' },
                  title: { type: 'string' },
                  topics: { type: 'array', items: { type: 'string' } },
                },
                required: ['unitNumber', 'title', 'topics'],
              },
            },
          },
          required: ['chapters'],
        },
      },
      store: false,
    })
  );

  const rawJson = (interaction.output_text ?? '').trim();
  if (!rawJson) throw new Error('Gemini returned an empty syllabus extraction.');
  return ExtractedSyllabusSchema.parse(JSON.parse(rawJson));
}

const GeneratedMockSchema = z.object({
  title: z.string().min(1),
  instructions: z.array(z.string()).min(1),
  questions: z.array(
    z.object({
      section: z.string().default('Section A'),
      text: z.string().min(1),
      questionType: z.enum([
        'mcq',
        'multi_select',
        'true_false',
        'fill_blank',
        'match',
        'short_answer',
        'long_answer',
        'numerical',
        'case_based',
        'application',
        'coding',
      ]),
      marks: z.number().min(0.5).max(100),
      difficulty: z.enum(['easy', 'medium', 'hard']),
      topic: z.string().min(1),
      options: z.array(z.string()).optional().default([]),
      answerKey: z.string().min(1),
      evaluationCriteria: z.string().optional().default(''),
      explanation: z.string().optional().default(''),
      provenance: z.enum(['ai_generated', 'ai_modified_historical']),
    })
  ),
});

export async function generateMockExamWithGemini(params: {
  title: string;
  subjectName: string;
  academicContext: string;
  mode: string;
  targetMarks: number;
  durationMinutes: number;
  difficulty: string;
  topics: string[];
  sections: Array<{ title: string; questionType: string; questionCount: number; marksPerQuestion: number }>;
  historicalExamples: Array<{ text: string; topic: string; marks: number; year?: number }>;
  model?: string;
}) {
  const ai = getClient();
  const activeModel = getModel(params.model);

  const sectionSummary = params.sections
    .map(
      (s) =>
        `- ${s.title}: exactly ${s.questionCount} question(s) of type "${s.questionType}", each worth ${s.marksPerQuestion} mark(s) (subtotal ${
          s.questionCount * s.marksPerQuestion
        })`
    )
    .join('\n');

  const prompt = `Create a realistic, academically accurate mock examination paper.
Title: ${params.title}
Subject: ${params.subjectName}
Academic Context: ${params.academicContext}
Mode: ${params.mode}
Total Marks REQUIRED (MUST SUM EXACTLY): ${params.targetMarks}
Duration: ${params.durationMinutes} minutes
Difficulty: ${params.difficulty}

Required Section Structure:
${sectionSummary}

Allowed Syllabus Topics (do NOT go outside these topics unless list is empty):
${params.topics.length ? params.topics.join(', ') : params.subjectName}

${
  params.historicalExamples.length > 0
    ? params.mode === 'hybrid'
      ? `Original uploaded questions ALREADY INCLUDED in this exam (use them ONLY as the syllabus/style reference — do NOT repeat, paraphrase, or ask the same fact as any of these; generate genuinely distinct questions on other sub-concepts within the same topics):\n${params.historicalExamples
          .slice(0, 12)
          .map((h) => `[${h.year ?? 'past'} · ${h.marks}m · ${h.topic}] ${h.text}`)
          .join('\n')}`
      : `Historical style references (use to match rigor and format; if adapting one, label provenance "ai_modified_historical", otherwise "ai_generated"):\n${params.historicalExamples
          .slice(0, 8)
          .map((h) => `[${h.year ?? 'past'} · ${h.marks}m · ${h.topic}] ${h.text}`)
          .join('\n')}`
    : ''
}

Rules:
1. Total marks across all questions MUST equal EXACTLY ${params.targetMarks}.
2. Provide no duplicate questions.
3. For "mcq" include 4 clear options in "options" without leading "A)"/"B)" labels, and make "answerKey" match the exact text of the right option.
4. For "true_false", set options to ["True", "False"] and answerKey to "True" or "False".
5. Provide concise marking criteria in "evaluationCriteria" and clear "explanation".`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: activeModel,
      input: prompt,
      system_instruction:
        'You are an experienced academic examiner and assessment architect. Generate strictly valid, syllabus-aligned examination papers in JSON.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            instructions: { type: 'array', items: { type: 'string' } },
            questions: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  section: { type: 'string' },
                  text: { type: 'string' },
                  questionType: {
                    type: 'string',
                    enum: [
                      'mcq',
                      'multi_select',
                      'true_false',
                      'fill_blank',
                      'match',
                      'short_answer',
                      'long_answer',
                      'numerical',
                      'case_based',
                      'application',
                      'coding',
                    ],
                  },
                  marks: { type: 'number' },
                  difficulty: { type: 'string', enum: ['easy', 'medium', 'hard'] },
                  topic: { type: 'string' },
                  options: { type: 'array', items: { type: 'string' } },
                  answerKey: { type: 'string' },
                  evaluationCriteria: { type: 'string' },
                  explanation: { type: 'string' },
                  provenance: { type: 'string', enum: ['ai_generated', 'ai_modified_historical'] },
                },
                required: ['section', 'text', 'questionType', 'marks', 'difficulty', 'topic', 'answerKey', 'provenance'],
              },
            },
          },
          required: ['title', 'instructions', 'questions'],
        },
      },
      store: false,
    })
  );

  const rawJson = (interaction.output_text ?? '').trim();
  if (!rawJson) throw new Error('Gemini returned an empty mock examination.');
  return GeneratedMockSchema.parse(JSON.parse(rawJson));
}

const EvalResultSchema = z.object({
  evaluations: z.array(
    z.object({
      questionId: z.string(),
      obtainedMarks: z.number().min(0),
      reason: z.string(),
      missingConcepts: z.array(z.string()).default([]),
      suggestions: z.array(z.string()).default([]),
    })
  ),
});

export async function evaluateDescriptiveWithGemini(params: {
  items: Array<{
    questionId: string;
    questionText: string;
    topic: string;
    maxMarks: number;
    referenceAnswer: string;
    evaluationCriteria?: string;
    studentAnswer: string;
  }>;
  model?: string;
}) {
  if (params.items.length === 0) return { evaluations: [] };
  const ai = getClient();
  const activeModel = getModel(params.model);

  const prompt = `Evaluate the following student examination responses fairly and transparently. Award partial marks where earned based on factual correctness, completeness, relevance, and calculation steps. Never exceed maxMarks for any item.

Items to evaluate:
${JSON.stringify(params.items, null, 2)}

For each questionId, return obtainedMarks (0 to maxMarks), a concise reason explaining marks awarded, missingConcepts array, and actionable suggestions array.`;

  const interaction = await withRetry(() =>
    ai.interactions.create({
      model: activeModel,
      input: prompt,
      system_instruction:
        'You are a fair, transparent academic evaluator. Note clearly when awarding partial credit. Grade strictly against the reference answer and criteria.',
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            evaluations: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  questionId: { type: 'string' },
                  obtainedMarks: { type: 'number' },
                  reason: { type: 'string' },
                  missingConcepts: { type: 'array', items: { type: 'string' } },
                  suggestions: { type: 'array', items: { type: 'string' } },
                },
                required: ['questionId', 'obtainedMarks', 'reason', 'missingConcepts', 'suggestions'],
              },
            },
          },
          required: ['evaluations'],
        },
      },
      store: false,
    })
  );

  const rawJson = (interaction.output_text ?? '').trim();
  if (!rawJson) throw new Error('Gemini returned an empty evaluation.');
  return EvalResultSchema.parse(JSON.parse(rawJson));
}
