import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { z } from 'zod';
import {
  evaluateDescriptiveWithGemini,
  extractPaperWithGemini,
  extractSyllabusWithGemini,
  generateMockExamWithGemini,
  testGeminiConnection,
} from './server/geminiService.ts';
import { verifyFirebaseIdToken } from './server/authMiddleware.ts';
import { createSlidingWindowRateLimiter } from './server/rateLimit.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16mb' }));

const authAiLimiter = createSlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 30 });
const anonAiLimiter = createSlidingWindowRateLimiter({ windowMs: 60_000, maxRequests: 10 });

function getClientIp(req: express.Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.trim()) {
    return forwarded.split(',')[0].trim().slice(0, 64);
  }
  return (req.socket.remoteAddress || 'unknown').slice(0, 64);
}

// Verifies Firebase ID token when present, optionally requires it via REQUIRE_AUTH_FOR_AI=true,
// and applies per-user (30/min) or per-IP (10/min) rate limits on Gemini routes.
async function checkOptionalBearerToken(
  req: express.Request,
  res: express.Response
): Promise<boolean> {
  const requireAuth = String(process.env.REQUIRE_AUTH_FOR_AI || '').toLowerCase() === 'true';
  const authHeader = req.headers.authorization;
  let verifiedUid: string | null = null;

  if (!authHeader) {
    if (requireAuth) {
      res.status(401).json({ ok: false, error: 'Sign in required to use AI endpoints.' });
      return false;
    }
  } else {
    if (!authHeader.startsWith('Bearer ')) {
      res.status(401).json({ ok: false, error: 'Malformed Authorization header.' });
      return false;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      res.status(401).json({ ok: false, error: 'Empty Bearer token.' });
      return false;
    }
    try {
      const decoded = await verifyFirebaseIdToken(token);
      verifiedUid = decoded.uid;
    } catch {
      res.status(401).json({ ok: false, error: 'Invalid or expired authentication token.' });
      return false;
    }
  }

  const limiter = verifiedUid ? authAiLimiter : anonAiLimiter;
  const key = verifiedUid ? `uid:${verifiedUid}` : `ip:${getClientIp(req)}`;
  const verdict = limiter.check(key);
  if (!verdict.allowed) {
    res.setHeader('Retry-After', String(verdict.retryAfterSec));
    res.status(429).json({
      ok: false,
      error: `Too many AI requests. Please wait ${verdict.retryAfterSec}s before trying again.`,
    });
    return false;
  }

  return true;
}

// Health check & Gemini availability status (never returns API key value)
app.get('/api/health', (_req, res) => {
  const configured = Boolean(
    process.env.GEMINI_API_KEY &&
      process.env.GEMINI_API_KEY.trim().length > 0 &&
      process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'
  );
  res.json({
    ok: true,
    geminiConfigured: configured,
    defaultModel: 'gemini-helium',
    supportedModels: ['gemini-helium', 'gemini-3.5-flash-lite'],
  });
});

// Strict server-side Firebase ID token verification (zero IAM required)
app.post('/api/auth/verify-token', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ ok: false, error: 'Missing Bearer authentication token.' });
    return;
  }
  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ ok: false, error: 'Empty authentication token.' });
    return;
  }
  try {
    const decoded = await verifyFirebaseIdToken(token);
    res.json({
      ok: true,
      uid: decoded.uid,
      email: decoded.email || null,
      emailVerified: decoded.emailVerified,
    });
  } catch {
    res.status(401).json({ ok: false, error: 'Invalid or expired authentication token.' });
  }
});

// Live server-side Gemini connection test
app.post('/api/ai/test', async (req, res) => {
  if (!(await checkOptionalBearerToken(req, res))) return;
  try {
    const schema = z.object({ model: z.string().optional() });
    const parsed = schema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ ok: false, error: 'Invalid request payload.' });
      return;
    }
    const result = await testGeminiConnection(parsed.data.model);
    res.json(result);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to reach Gemini API.';
    res.status(502).json({ ok: false, error: message });
  }
});

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
]);

app.post('/api/ai/extract-paper', async (req, res) => {
  if (!(await checkOptionalBearerToken(req, res))) return;
  try {
    const schema = z.object({
      fileBase64: z.string().max(15_000_000).optional(),
      mimeType: z.string().refine((v) => ALLOWED_MIME_TYPES.has(v), 'Unsupported file type'),
      rawText: z.string().max(120_000).optional(),
      subjectName: z.string().min(1).max(120),
      syllabusTopics: z.array(z.string().max(160)).max(150).default([]),
      model: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid upload payload.', details: parsed.error.flatten() });
      return;
    }
    if (!parsed.data.fileBase64 && !parsed.data.rawText?.trim()) {
      res.status(400).json({ error: 'Provide either a PDF/image file or paper text to extract.' });
      return;
    }
    const result = await extractPaperWithGemini(parsed.data);
    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to extract paper questions.';
    res.status(502).json({ ok: false, error: message });
  }
});

app.post('/api/ai/extract-syllabus', async (req, res) => {
  if (!(await checkOptionalBearerToken(req, res))) return;
  try {
    const schema = z.object({
      fileBase64: z.string().max(15_000_000).optional(),
      mimeType: z.string().refine((v) => ALLOWED_MIME_TYPES.has(v), 'Unsupported file type'),
      rawText: z.string().max(120_000).optional(),
      subjectName: z.string().min(1).max(120),
      model: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid syllabus payload.' });
      return;
    }
    if (!parsed.data.fileBase64 && !parsed.data.rawText?.trim()) {
      res.status(400).json({ error: 'Provide either a file or pasted syllabus text.' });
      return;
    }
    const result = await extractSyllabusWithGemini(parsed.data);
    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to extract syllabus.';
    res.status(502).json({ ok: false, error: message });
  }
});

app.post('/api/ai/generate-mock', async (req, res) => {
  if (!(await checkOptionalBearerToken(req, res))) return;
  try {
    const schema = z.object({
      title: z.string().min(1).max(200),
      subjectName: z.string().min(1).max(120),
      academicContext: z.string().max(300).default('General examination'),
      mode: z.enum(['previous_paper', 'syllabus', 'hybrid', 'targeted_practice']),
      targetMarks: z.number().min(1).max(500),
      durationMinutes: z.number().min(5).max(360),
      difficulty: z.enum(['easy', 'medium', 'hard', 'mixed']),
      topics: z.array(z.string().max(160)).max(80).default([]),
      sections: z
        .array(
          z.object({
            title: z.string().min(1).max(80),
            questionType: z.string().min(1).max(40),
            questionCount: z.number().int().min(1).max(50),
            marksPerQuestion: z.number().min(0.5).max(50),
          })
        )
        .min(1)
        .max(10),
      historicalExamples: z
        .array(
          z.object({
            text: z.string().max(1200),
            topic: z.string().max(160),
            marks: z.number(),
            year: z.number().optional(),
          })
        )
        .max(20)
        .default([]),
      model: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid mock exam configuration.', details: parsed.error.flatten() });
      return;
    }
    const result = await generateMockExamWithGemini(parsed.data);
    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate mock examination.';
    res.status(502).json({ ok: false, error: message });
  }
});

app.post('/api/ai/evaluate', async (req, res) => {
  if (!(await checkOptionalBearerToken(req, res))) return;
  try {
    const schema = z.object({
      items: z
        .array(
          z.object({
            questionId: z.string().min(1).max(128),
            questionText: z.string().min(1).max(2500),
            topic: z.string().min(1).max(160),
            maxMarks: z.number().min(0.5).max(100),
            referenceAnswer: z.string().max(2500),
            evaluationCriteria: z.string().max(1500).optional(),
            studentAnswer: z.string().max(4000),
          })
        )
        .max(60),
      model: z.string().optional(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid evaluation payload.' });
      return;
    }
    const result = await evaluateDescriptiveWithGemini(parsed.data);
    res.json({ ok: true, result });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to evaluate answers.';
    res.status(502).json({ ok: false, error: message });
  }
});

const port = Number(process.env.PORT) || 3000;

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use('/src/assets', express.static(path.resolve(distPath, 'src/assets')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false, watch: null },
      appType: 'spa',
    });
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result?.code) {
          next();
          return;
        }
        const safeCode = result.code.replace(
          /const transport = normalizeModuleRunnerTransport\([\s\S]*?wsTransport\.send\(data\);\s*\}\s*\};\s*\}\)\(\)\);/,
          'const transport = normalizeModuleRunnerTransport({ async connect() {}, async disconnect() {}, send() {} });'
        );
        res.type('application/javascript').setHeader('Cache-Control', 'no-cache').send(safeCode);
      } catch {
        next();
      }
    });
    app.use(vite.middlewares);
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`PrepCard server listening on http://localhost:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PrepCard server:', err);
  process.exit(1);
});
