import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import { db, handleFirestoreError, OperationType } from './firebase';
import type {
  AcademicProfile,
  ChapterItem,
  ExamAttemptRecord,
  PrepCardWorkspaceState,
  QuestionItem,
  QuestionPaperItem,
  SubjectItem,
  UserPreferences,
} from '../types/prepcard';
import { createBlankWorkspace } from '../data/demoWorkspace';
import { toIsoTimestamp } from '../utils/prepcardEngine';

function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 100);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export async function ensureUserProfile(
  user: User
): Promise<{ streakDays: number; lastActiveDate: string; revisedTopicIds: string[] }> {
  const path = `users/${user.uid}`;
  const today = new Date().toISOString().slice(0, 10);
  try {
    const ref = doc(db, 'users', user.uid);
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      await setDoc(ref, {
        uid: user.uid,
        displayName: (user.displayName || 'Student').slice(0, 120),
        email: (user.email || 'student@example.com').slice(0, 180),
        photoUrl: (user.photoURL || '').slice(0, 500),
        role: 'student',
        status: 'active',
        streakDays: 0,
        lastActiveDate: today,
        revisedTopicIds: [],
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { streakDays: 0, lastActiveDate: today, revisedTopicIds: [] };
    }
    const data = snap.data();
    return {
      streakDays: Math.max(0, Math.floor(Number(data.streakDays) || 0)),
      lastActiveDate:
        typeof data.lastActiveDate === 'string' && data.lastActiveDate.trim()
          ? data.lastActiveDate.slice(0, 10)
          : today,
      revisedTopicIds: Array.isArray(data.revisedTopicIds)
        ? data.revisedTopicIds.filter((item): item is string => typeof item === 'string').slice(0, 200)
        : [],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateCloudRevisedTopics(
  uid: string,
  revisedTopicIds: string[]
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const clean = Array.from(
      new Set(revisedTopicIds.map((t) => String(t).trim().slice(0, 160)).filter(Boolean))
    ).slice(0, 200);
    await updateDoc(doc(db, 'users', uid), {
      revisedTopicIds: clean,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function updateCloudStudyStreak(
  uid: string,
  streakDays: number,
  lastActiveDate: string
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      streakDays: Math.max(0, Math.min(10000, Math.floor(streakDays))),
      lastActiveDate: lastActiveDate.slice(0, 20),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function loadCloudWorkspace(user: User): Promise<PrepCardWorkspaceState> {
  const uid = user.uid;
  const blank = createBlankWorkspace();

  try {
    const userMeta = await ensureUserProfile(user);

    const [wsSnap, subjSnap, chSnap, paperSnap, qSnap, attSnap, settingsSnap] = await Promise.all([
      getDocs(query(collection(db, 'users', uid, 'workspaces'), where('ownerId', '==', uid), limit(5))),
      getDocs(query(collection(db, 'users', uid, 'subjects'), where('ownerId', '==', uid), limit(50))),
      getDocs(query(collection(db, 'users', uid, 'chapters'), where('ownerId', '==', uid), limit(200))),
      getDocs(query(collection(db, 'users', uid, 'papers'), where('ownerId', '==', uid), limit(100))),
      getDocs(query(collection(db, 'users', uid, 'questions'), where('ownerId', '==', uid), limit(300))),
      getDocs(query(collection(db, 'users', uid, 'attempts'), where('ownerId', '==', uid), limit(100))),
      getDoc(doc(db, 'users', uid, 'settings', 'preferences')),
    ]);

    const profile: AcademicProfile = wsSnap.empty
      ? blank.profile
      : (() => {
          const d = wsSnap.docs[0].data();
          return {
            id: wsSnap.docs[0].id,
            country: String(d.country || ''),
            institution: String(d.institution || ''),
            course: String(d.course || ''),
            academicLevel: String(d.academicLevel || ''),
            examType: String(d.examType || ''),
            syllabusVersion: String(d.syllabusVersion || ''),
            targetExamDate: String(d.targetExamDate || ''),
            defaultMaxMarks: Number(d.defaultMaxMarks || 100),
            defaultDurationMinutes: Number(d.defaultDurationMinutes || 180),
            updatedAt: toIsoTimestamp(d.updatedAt || d.createdAt),
          };
        })();

    const subjects: SubjectItem[] = subjSnap.docs.map((s) => {
      const d = s.data();
      return {
        id: s.id,
        name: String(d.name || ''),
        code: String(d.code || ''),
        examDate: String(d.examDate || ''),
        maxMarks: Number(d.maxMarks || 100),
        durationMinutes: Number(d.durationMinutes || 180),
      };
    });

    const chapters: ChapterItem[] = chSnap.docs
      .map((c) => {
        const d = c.data();
        return {
          id: c.id,
          subjectId: String(d.subjectId || ''),
          unitNumber: Number(d.unitNumber || 1),
          title: String(d.title || ''),
          topics: Array.isArray(d.topics) ? d.topics : [],
        };
      })
      .sort((a, b) => a.unitNumber - b.unitNumber);

    const papers: QuestionPaperItem[] = paperSnap.docs
      .map((p) => {
        const d = p.data();
        return {
          id: p.id,
          subjectId: String(d.subjectId || ''),
          title: String(d.title || ''),
          year: Number(d.year || 2025),
          examType: String(d.examType || ''),
          sourceType: d.sourceType || 'manual_upload',
          sourceUrl: d.sourceUrl ? String(d.sourceUrl) : undefined,
          retrievalDate: d.retrievalDate ? String(d.retrievalDate) : undefined,
          fileName: d.fileName ? String(d.fileName) : undefined,
          fileMimeType: d.fileMimeType ? String(d.fileMimeType) : undefined,
          extractionStatus: d.extractionStatus || 'pending',
          questionCount: Number(d.questionCount || 0),
          maxMarks: Number(d.maxMarks || 0),
          uploadedAt: toIsoTimestamp(d.createdAt || d.updatedAt),
        };
      })
      .sort((a, b) => Date.parse(b.uploadedAt) - Date.parse(a.uploadedAt));

    const questions: QuestionItem[] = qSnap.docs
      .map((q) => {
        const d = q.data();
        return {
          id: q.id,
          subjectId: String(d.subjectId || ''),
          chapterId: d.chapterId ? String(d.chapterId) : undefined,
          paperId: d.paperId ? String(d.paperId) : undefined,
          topic: String(d.topic || ''),
          text: String(d.text || ''),
          questionType: d.questionType || 'short_answer',
          marks: Number(d.marks || 1),
          difficulty: d.difficulty || 'medium',
          year: typeof d.year === 'number' ? d.year : undefined,
          options: Array.isArray(d.options) ? d.options : undefined,
          answerKey: String(d.answerKey || ''),
          evaluationCriteria: d.evaluationCriteria ? String(d.evaluationCriteria) : undefined,
          explanation: d.explanation ? String(d.explanation) : undefined,
          provenance: d.provenance || 'ai_generated',
          confidence: typeof d.confidence === 'number' ? d.confidence : undefined,
          verificationStatus: d.verificationStatus || 'unverified',
          bookmarked: Boolean(d.bookmarked),
          createdAt: toIsoTimestamp(d.createdAt || d.updatedAt),
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const attempts: ExamAttemptRecord[] = (
      await Promise.all(
        attSnap.docs.map(async (aDoc) => {
          const d = aDoc.data();
          const evalSnap = await getDocs(
            query(
              collection(db, 'users', uid, 'attempts', aDoc.id, 'evaluations'),
              where('ownerId', '==', uid),
              limit(100)
            )
          );
          return {
            id: aDoc.id,
            subjectId: String(d.subjectId || ''),
            title: String(d.title || ''),
            mode: d.mode || 'hybrid',
            status: d.status || 'evaluated',
            totalMarks: Number(d.totalMarks || 0),
            obtainedMarks: Number(d.obtainedMarks || 0),
            percentage: Number(d.percentage || 0),
            durationMinutes: Number(d.durationMinutes || 60),
            timeSpentSeconds: Number(d.timeSpentSeconds || 0),
            negativeMarking: Number(d.negativeMarking || 0),
            questionCount: Number(d.questionCount || 0),
            correctCount: Number(d.correctCount || 0),
            incorrectCount: Number(d.incorrectCount || 0),
            unansweredCount: Number(d.unansweredCount || 0),
            createdAt: toIsoTimestamp(d.createdAt || d.updatedAt),
            evaluations: evalSnap.docs.map((evDoc) => {
              const ev = evDoc.data();
              const obtained = Number(ev.obtainedMarks || 0);
              const max = Number(ev.maxMarks || 1);
              return {
                id: evDoc.id,
                questionId: String(ev.questionId || evDoc.id),
                questionText: String(ev.questionText || ''),
                chapterId: ev.chapterId ? String(ev.chapterId) : undefined,
                topic: String(ev.topic || ''),
                questionType: ev.questionType || 'short_answer',
                difficulty: ev.difficulty || 'medium',
                studentAnswer: String(ev.studentAnswer || ''),
                referenceAnswer: String(ev.referenceAnswer || ''),
                maxMarks: max,
                obtainedMarks: obtained,
                isCorrect: obtained >= max * 0.6 && obtained > 0,
                reason: String(ev.reason || ''),
                missingConcepts: Array.isArray(ev.missingConcepts)
                  ? ev.missingConcepts.filter((s): s is string => typeof s === 'string')
                  : [],
                suggestions: Array.isArray(ev.suggestions)
                  ? ev.suggestions.filter((s): s is string => typeof s === 'string')
                  : [],
                gradingSource: ev.gradingSource || 'deterministic',
              };
            }),
          } as ExamAttemptRecord;
        })
      )
    ).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const preferences: UserPreferences = settingsSnap.exists()
      ? {
          aiModel: (settingsSnap.data().aiModel === 'gemini-3.5-flash-lite'
            ? 'gemini-3.5-flash-lite'
            : 'gemini-helium'),
          dailyGoalQuestions: Number(settingsSnap.data().dailyGoalQuestions || 15),
          targetScorePercent: Math.max(
            30,
            Math.min(100, Number(settingsSnap.data().targetScorePercent ?? 80))
          ),
          weights: {
            syllabus: Number(settingsSnap.data().weightSyllabus ?? 35),
            assessment: Number(settingsSnap.data().weightAssessment ?? 35),
            coverage: Number(settingsSnap.data().weightCoverage ?? 15),
            consistency: Number(settingsSnap.data().weightConsistency ?? 10),
            timeManagement: Number(settingsSnap.data().weightTimeManagement ?? 5),
          },
        }
      : blank.preferences;

    return {
      isDemoMode: false,
      profile,
      subjects,
      chapters,
      papers,
      questions,
      attempts,
      preferences,
      streakDays: userMeta.streakDays,
      lastStudyDate: userMeta.lastActiveDate,
      revisedTopicIds: userMeta.revisedTopicIds,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveCloudAcademicProfile(uid: string, profile: AcademicProfile): Promise<void> {
  const id = sanitizeId(profile.id || 'primary');
  const path = `users/${uid}/workspaces/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'workspaces', id);
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      country: profile.country.slice(0, 100) || 'Global',
      institution: profile.institution.slice(0, 160) || 'Institution',
      course: profile.course.slice(0, 140) || 'Course',
      academicLevel: profile.academicLevel.slice(0, 80) || 'Level',
      examType: profile.examType.slice(0, 100) || 'Final Examination',
      syllabusVersion: profile.syllabusVersion.slice(0, 60),
      targetExamDate: profile.targetExamDate.slice(0, 20),
      defaultMaxMarks: Math.max(1, Math.min(1000, profile.defaultMaxMarks)),
      defaultDurationMinutes: Math.max(5, Math.min(600, profile.defaultDurationMinutes)),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudSubject(uid: string, subject: SubjectItem): Promise<void> {
  const id = sanitizeId(subject.id);
  const path = `users/${uid}/subjects/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'subjects', id), {
      ownerId: uid,
      name: subject.name.slice(0, 120),
      code: subject.code.slice(0, 40),
      examDate: subject.examDate.slice(0, 20),
      maxMarks: Math.max(1, Math.min(1000, subject.maxMarks)),
      durationMinutes: Math.max(5, Math.min(600, subject.durationMinutes)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudChapter(uid: string, chapter: ChapterItem): Promise<void> {
  const id = sanitizeId(chapter.id);
  const path = `users/${uid}/chapters/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'chapters', id);
    const snap = await getDoc(ref);
    const payload = {
      ownerId: uid,
      subjectId: sanitizeId(chapter.subjectId),
      unitNumber: Math.max(1, Math.min(100, chapter.unitNumber)),
      title: chapter.title.slice(0, 180),
      topics: chapter.topics.slice(0, 40).map((t) => ({
        id: sanitizeId(t.id),
        title: t.title.slice(0, 140),
        completed: Boolean(t.completed),
        revisedAt: t.revisedAt || '',
      })),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        unitNumber: payload.unitNumber,
        title: payload.title,
        topics: payload.topics,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudPaper(uid: string, paper: QuestionPaperItem): Promise<void> {
  const id = sanitizeId(paper.id);
  const path = `users/${uid}/papers/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'papers', id), {
      ownerId: uid,
      subjectId: sanitizeId(paper.subjectId),
      title: paper.title.slice(0, 200),
      year: Math.max(1950, Math.min(2100, paper.year)),
      examType: paper.examType.slice(0, 80),
      sourceType: paper.sourceType,
      sourceUrl: (paper.sourceUrl || '').slice(0, 500),
      retrievalDate: (paper.retrievalDate || '').slice(0, 30),
      fileName: (paper.fileName || '').slice(0, 200),
      fileMimeType: (paper.fileMimeType || '').slice(0, 80),
      extractionStatus: paper.extractionStatus,
      questionCount: Math.max(0, Math.min(500, paper.questionCount)),
      maxMarks: Math.max(0, Math.min(1000, paper.maxMarks)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudQuestion(uid: string, q: QuestionItem): Promise<void> {
  const id = sanitizeId(q.id);
  const path = `users/${uid}/questions/${id}`;
  try {
    const ref = doc(db, 'users', uid, 'questions', id);
    const snap = await getDoc(ref);
    const base = {
      ownerId: uid,
      subjectId: sanitizeId(q.subjectId),
      chapterId: q.chapterId ? sanitizeId(q.chapterId) : '',
      paperId: q.paperId ? sanitizeId(q.paperId) : '',
      topic: q.topic.slice(0, 160),
      text: q.text.slice(0, 2500),
      questionType: q.questionType,
      marks: Math.max(0.5, Math.min(100, q.marks)),
      difficulty: q.difficulty,
      year: typeof q.year === 'number' ? Math.max(1950, Math.min(2100, q.year)) : 2025,
      options: (q.options || []).slice(0, 10),
      answerKey: q.answerKey.slice(0, 2500),
      evaluationCriteria: (q.evaluationCriteria || '').slice(0, 1500),
      explanation: (q.explanation || '').slice(0, 2500),
      provenance: q.provenance,
      confidence: typeof q.confidence === 'number' ? Math.max(0, Math.min(1, q.confidence)) : 1,
      verificationStatus: q.verificationStatus,
      bookmarked: Boolean(q.bookmarked),
      updatedAt: serverTimestamp(),
    };
    if (snap.exists()) {
      await updateDoc(ref, {
        chapterId: base.chapterId,
        topic: base.topic,
        text: base.text,
        marks: base.marks,
        difficulty: base.difficulty,
        answerKey: base.answerKey,
        evaluationCriteria: base.evaluationCriteria,
        explanation: base.explanation,
        verificationStatus: base.verificationStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, { ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function toggleCloudQuestionBookmark(uid: string, questionId: string, bookmarked: boolean): Promise<void> {
  const id = sanitizeId(questionId);
  const path = `users/${uid}/questions/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'questions', id), {
      bookmarked,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveCloudAttempt(uid: string, attempt: ExamAttemptRecord): Promise<void> {
  const id = sanitizeId(attempt.id);
  const path = `users/${uid}/attempts/${id}`;
  try {
    const batch = writeBatch(db);
    const attemptRef = doc(db, 'users', uid, 'attempts', id);
    batch.set(attemptRef, {
      ownerId: uid,
      subjectId: sanitizeId(attempt.subjectId),
      title: attempt.title.slice(0, 200),
      mode: attempt.mode,
      status: attempt.status,
      totalMarks: Math.max(1, Math.min(1000, attempt.totalMarks)),
      obtainedMarks: attempt.obtainedMarks,
      percentage: attempt.percentage,
      durationMinutes: Math.max(1, Math.min(600, attempt.durationMinutes)),
      timeSpentSeconds: Math.max(0, Math.min(86400, attempt.timeSpentSeconds)),
      negativeMarking: Math.max(0, Math.min(10, attempt.negativeMarking)),
      questionCount: Math.max(1, Math.min(300, attempt.questionCount)),
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unansweredCount: attempt.unansweredCount,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    for (const ev of attempt.evaluations.slice(0, 100)) {
      const evId = sanitizeId(ev.id);
      batch.set(doc(db, 'users', uid, 'attempts', id, 'evaluations', evId), {
        ownerId: uid,
        attemptId: id,
        questionId: sanitizeId(ev.questionId),
        questionText: ev.questionText.slice(0, 2500),
        chapterId: ev.chapterId ? sanitizeId(ev.chapterId) : '',
        topic: ev.topic.slice(0, 160),
        questionType: ev.questionType.slice(0, 40),
        difficulty: ev.difficulty,
        studentAnswer: ev.studentAnswer.slice(0, 4000),
        referenceAnswer: ev.referenceAnswer.slice(0, 2500),
        maxMarks: Math.max(0.5, Math.min(100, ev.maxMarks)),
        obtainedMarks: ev.obtainedMarks,
        reason: ev.reason.slice(0, 1500),
        missingConcepts: (ev.missingConcepts || [])
          .map((s) => String(s).slice(0, 200))
          .filter(Boolean)
          .slice(0, 20),
        suggestions: (ev.suggestions || [])
          .map((s) => String(s).slice(0, 400))
          .filter(Boolean)
          .slice(0, 20),
        gradingSource: ev.gradingSource,
        createdAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function saveCloudPreferences(uid: string, prefs: UserPreferences): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  try {
    await setDoc(doc(db, 'users', uid, 'settings', 'preferences'), {
      ownerId: uid,
      aiModel: prefs.aiModel,
      dailyGoalQuestions: Math.max(1, Math.min(200, prefs.dailyGoalQuestions)),
      targetScorePercent: Math.max(30, Math.min(100, prefs.targetScorePercent)),
      weightSyllabus: prefs.weights.syllabus,
      weightAssessment: prefs.weights.assessment,
      weightCoverage: prefs.weights.coverage,
      weightConsistency: prefs.weights.consistency,
      weightTimeManagement: prefs.weights.timeManagement,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCloudChapter(uid: string, chapterId: string): Promise<void> {
  const id = sanitizeId(chapterId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'chapters', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/chapters/${id}`);
  }
}

export async function deleteCloudPaper(uid: string, paperId: string): Promise<void> {
  const id = sanitizeId(paperId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'papers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/papers/${id}`);
  }
}

export async function deleteCloudQuestion(uid: string, questionId: string): Promise<void> {
  const id = sanitizeId(questionId);
  try {
    await deleteDoc(doc(db, 'users', uid, 'questions', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `users/${uid}/questions/${id}`);
  }
}
