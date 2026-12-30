# PrepCard

**Past papers aren't just archives — they're a blueprint.**

PrepCard turns raw question papers, scanned PDFs, and structured syllabi into validated mock exams, honest answer evaluations, and evidence-backed readiness tracking — with strict separation between **what staff control** and **how students practice**.

> No inflated "98% ready!" scores from a single quiz. PrepCard refuses to guess a readiness score until you have at least **2 evaluated exams** and **6 attempted questions**.

---

## How PrepCard Works

```text
  [ Staff Portal ]                              [ Student Workspace ]
  Configure boards, subjects & units            Upload PDFs, images, or raw text
        │                                               │
        ▼                                               ▼
  Inbuilt (14 templates / 7 categories)         Multimodal Gemini Extraction
  or custom syllabus structure                  (verbatim stems + confidence score)
                                                        │
                                                        ▼
                                            ┌───────────────────────────┐
                                            │   Paper Vault & Bank      │
                                            │ • Inline OCR edit & verify│
                                            │ • Delete w/ linked Qs     │
                                            │ • 11 formats + flashcards │
                                            └─────────────┬─────────────┘
                                                          │
                                          ┌───────────────┴───────────────┐
                                          ▼                               ▼
                            [ Option 1: Uploaded Only ]    [ Option 2: Original + AI ]
                            Strictly selects questions     Uses uploaded questions as
                            from your paper list. Zero     syllabus, keeps originals,
                            fabricated items.              generates fresh non-duplicate
                                                           questions to hit target marks.
                                          └───────────────┬───────────────┘
                                                          ▼
                                            Timed Exam Simulator & Grader
                                            • Deterministic objective grading
                                            • Gemini rubric descriptive grading
                                            • Saved feedback, streak & reports
```

---

## What It Can Do Right Now

### 1. Question Paper Vault & Inline OCR Repair
- Upload **PDFs**, **scanned images** (`PNG`, `JPEG`, `WEBP`, up to 10 MB), or **paste raw paper text**.
- Server-side Gemini extracts verbatim questions, topics, marks, difficulty, options, answer keys, and confidence scores.
- Low-confidence extractions (`< 78%`) are flagged `needs_review`.
- **Inline Edit & Verify**: Fix OCR mistakes directly on any question (text, topic, marks, difficulty, answer key, explanation) and click **Save & verify**.
- **Safe Delete**: Two-step inline confirmation removes a paper along with all linked questions locally and in Cloud Firestore (no browser alert/confirm popups).
- Automatic option-prefix stripping ensures labels never render doubled (e.g., `A. Tesla`, never `A. A) Tesla`).

### 2. Two-Mode Mock Exam Builder
Clicking **New mock exam** prompts you to choose between:
- **Uploaded Questions Only**: Builds an exam strictly from your uploaded paper/question pool with deterministic filtering, shuffle, and duplicate removal.
- **Original + AI Generated**: Treats your uploaded questions as the syllabus, preserves the originals first, and asks Gemini to generate fresh, non-duplicate additional questions to match your configured section blueprint and target marks.

Supports **11 question formats**: `MCQ`, `Multi-select`, `True / False`, `Fill blank`, `Match`, `Short answer`, `Long answer`, `Numerical`, `Case-based`, `Application`, and `Coding`.

### 3. Timed Exam Simulator & Dual Grading Engine
- 5-state question palette: `not_visited`, `visited_unanswered`, `answered`, `marked_for_review`, and `answered_and_marked` (with accurate answered counts in both sidebar and submit modal).
- **Objective grading** runs deterministically with negative-marking support, order-independent `multi_select` matching, and letter-key resolution (`"B"` matches option B cleanly).
- **Descriptive grading** calls Gemini server-side to return marks, reasoning, `missingConcepts`, and actionable `suggestions` — all persisted to Cloud Firestore.

### 4. Question Bank & Flashcards
- Filter by subject, **all 11 formats**, difficulty, provenance (`Official source`, `Verified extracted`, `AI-generated`, `AI-modified historical`), bookmarks, and full-text search.
- One-click **Reset filters**, single-question drill, **Practice filtered (up to 10)**, and flip-card **Flashcard mode**.

### 5. Readiness Engine, Intelligence & Reports
- **Historical Question Intelligence**: Topic frequency, total marks weight, years appeared, average difficulty, and question formats across your bank.
- **Evidence-Backed Preparedness Score**: Weighted across syllabus mastery, assessment performance, topic coverage, consistency (standard deviation), and pacing — gated behind a strict minimum-data guard (`>= 2` evaluated exams & `>= 6` attempted questions).
- **Study Recommendations & Streaks**: Flags weak topics (`< 70%`) and pending syllabus units; tracks consecutive-day study streaks accurately (same-day holds, consecutive day increments, gap resets to `1`).
- **Real Cloud Persistence**: Preserves genuine Firestore timestamps (never resets dates to "today" on reload), `missingConcepts`, `suggestions`, `targetScorePercent`, `revisedTopicIds`, and `streakDays`. Attempt evaluations load in parallel (`Promise.all`).

### 6. Role-Based Access (Staff vs. Student)
| Capability | Student | Academic Staff | Exam Staff | Super Admin |
| --- | :---: | :---: | :---: | :---: |
| Take mock exams & targeted drills | Yes | Yes | Yes | Yes |
| Upload papers & edit/verify own items | Yes | Yes | Yes | Yes |
| View syllabus & track own progress | Yes (Read-only) | Yes | Yes | Yes |
| Create/edit/delete syllabus & subjects | No | Yes | No | Yes |
| Choose from 14 inbuilt or custom subjects | No | Yes | No | Yes |
| Manage platform boards | No | Yes | No | Yes |
| Manage users / staff roles & invitations | No | No | No | Yes |
| View immutable administrative audit logs | No | Yes | Yes | Yes |

*14 inbuilt subject templates span 7 categories: Sciences, Mathematics, Computer Science, Engineering, Commerce, Humanities, and Competitive.*

### 7. Backup, Portability & Offline Shell
- **Export & Import workspace JSON** with schema validation (`validateWorkspaceImport`) right inside Settings.
- **Demo Workspace** lets anyone explore the full app immediately without signing in, clearly labeled separately from cloud data.
- **Installable PWA** with offline shell caching (`vite-plugin-pwa`) plus project configs for **Capacitor** (`capacitor.config.json`) and **Tauri** (`tauri.conf.json`).

---

## Security & Reliability Safeguards

- **Server-side AI only**: `GEMINI_API_KEY` stays exclusively in server environment variables — never sent to or editable in the browser.
- **Shared auth headers & verification**: Every frontend `/api/ai/*` caller attaches the Firebase ID token when signed in; the Express server verifies tokens strictly and rejects forged/expired headers with `401`.
- **Rate limiting**: Memory-bounded sliding-window limiter protects Gemini routes (`30 req/min` per signed-in user, `10 req/min` per anonymous IP, returning `429` with `Retry-After`).
- **Optional strict AI lock**: Set `REQUIRE_AUTH_FOR_AI="true"` to require login on every AI endpoint in production.
- **Hardened Firestore rules**: Owner-isolated PII, strict blueprint field validation synced with `firebase-blueprint.json`, immutable append-only `audit_logs`, and staff-only syllabus writes — linted clean with `@firebase/eslint-plugin-security-rules`.
- **Zero-crash validation**: Zod validates all API payloads; invalid uploads, oversized files, and empty inputs fail cleanly with readable messages.

---

## Environment Variables

Copy `.env.example` or configure these in your hosting Secrets panel:

| Variable | Required | Purpose |
| --- | :---: | --- |
| `GEMINI_API_KEY` | Yes (for AI) | Server-side key for Gemini paper extraction, mock generation, and grading. |
| `APP_URL` | Auto-set | Hosted service URL used for self-referential links and callbacks. |
| `REQUIRE_AUTH_FOR_AI` | Optional | `"false"` (default) keeps Demo Workspace AI working; `"true"` requires a valid Firebase token on all `/api/ai/*` routes. |

---

## Scripts & Testing

```bash
npm run dev          # Express + Vite middleware dev server on port 3000
npm run build        # Production Vite build
npm start            # Production server (node server.ts)
npm run lint         # TypeScript check (tsc --noEmit)
npx eslint firestore.rules   # Firestore security rules lint
npx tsx --test src/utils/prepcardEngine.test.ts src/data/inbuiltSubjects.test.ts src/utils/rbac.test.ts src/utils/authErrors.test.ts server/rateLimit.test.ts
```

Current automated coverage: **28/28 unit tests passing** across the exam engine, option-prefix stripping, streak math, timestamp parsing, workspace import validation, inbuilt subject templates, RBAC guards, auth error mapping, and the API rate limiter.

---

## Known Limitations (Honest Snapshot)

- **Per-UID curriculum & review queue**: Staff-created subjects/chapters currently save under the staff member's own UID (`users/{uid}/...`) rather than a shared institution collection students subscribe to automatically, and the Staff Portal review queue shows the signed-in user's own `workspace.questions`.
- **Query caps without pagination**: Cloud workspace loading caps initial reads at `300` questions and `100` attempts without cursor pagination.
- **Email/Password auth toggle**: Google Sign-In works immediately; Email/Password sign-in requires enabling the provider in Firebase Console → Authentication → Sign-in method.
- **Local-first mobile/desktop packaging**: `capacitor.config.json` and `tauri.conf.json` are included as scaffolded configurations; native store builds require platform SDK toolchains (Xcode / Android Studio / Rust).

---

## Roadmap

### Near-Term
- **Shared Institution Curriculum**: Move official boards, subjects, and syllabus units into a publish-once / subscribe-many collection so staff updates propagate immediately to enrolled students.
- **Cross-Student Review Queue**: Give `examination_staff` a dedicated flagged-questions queue across student uploads (with scoped rules and required indexes).
- **Cursor Pagination**: Remove the 300-question / 100-attempt load ceiling with clean incremental loading.

### Mid-Term
- **Spaced-Repetition Flashcards (`SM-2`)**: Schedule reviews based on recall confidence (`Again`, `Hard`, `Good`, `Easy`) instead of manual browsing.
- **Chunked Large PDF Extraction**: Handle 20–100+ page past-paper bundles with background progress and per-section retry.
- **Side-by-Side Paper Diff & Tagging**: Compare year-over-year topic shifts and mark high-yield concepts automatically.

### Long-Term
- **Cohort Analytics for Staff**: Aggregated class performance, difficulty calibration, and distractor analysis without exposing private student drafts.
- **Proctored Exam Mode**: Full-screen focus checks, configurable submission windows, and tamper-evident attempt summaries.
- **Offline-First Sync Queue**: IndexedDB mutation queue (`idb`) so drafts, edits, and completed practice sessions sync seamlessly after flaky mobile connections recover.
- **Native Release Pipelines**: Automated signed builds for Android, iOS, macOS, and Linux from the existing Capacitor and Tauri configurations.

---

*Built to make exam preparation measurable, transparent, and grounded in your real papers — not guesswork.*
