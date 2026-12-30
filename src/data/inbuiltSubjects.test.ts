import test from 'node:test';
import assert from 'node:assert/strict';
import { INBUILT_SUBJECT_CATALOG, instantiateInbuiltSubject } from './inbuiltSubjects.ts';

test('INBUILT_SUBJECT_CATALOG templates have valid bounded fields matching Firestore rules', () => {
  assert.ok(INBUILT_SUBJECT_CATALOG.length >= 10);
  const seen = new Set<string>();
  for (const tpl of INBUILT_SUBJECT_CATALOG) {
    assert.ok(!seen.has(tpl.templateId), `Duplicate templateId: ${tpl.templateId}`);
    seen.add(tpl.templateId);
    assert.ok(tpl.name.length >= 1 && tpl.name.length <= 120);
    assert.ok(tpl.code.length >= 1 && tpl.code.length <= 40);
    assert.ok(tpl.maxMarks >= 1 && tpl.maxMarks <= 1000);
    assert.ok(tpl.durationMinutes >= 5 && tpl.durationMinutes <= 600);
    assert.ok(tpl.units.length >= 1);
    for (const unit of tpl.units) {
      assert.ok(unit.title.length >= 1 && unit.title.length <= 180);
      assert.ok(unit.topics.length >= 1 && unit.topics.length <= 40);
    }
  }
});

test('instantiateInbuiltSubject creates subject and linked chapters or empty subject cleanly', () => {
  const tpl = INBUILT_SUBJECT_CATALOG[0];
  const withChapters = instantiateInbuiltSubject(tpl, {
    examDate: '2027-03-15',
    includeStarterChapters: true,
    idSuffix: 'test1',
  });
  assert.equal(withChapters.subject.name, tpl.name);
  assert.equal(withChapters.subject.examDate, '2027-03-15');
  assert.equal(withChapters.chapters.length, tpl.units.length);
  for (const ch of withChapters.chapters) {
    assert.equal(ch.subjectId, withChapters.subject.id);
    assert.ok(/^[a-zA-Z0-9_-]+$/.test(ch.id));
  }

  const withoutChapters = instantiateInbuiltSubject(tpl, {
    includeStarterChapters: false,
    idSuffix: 'test2',
  });
  assert.equal(withoutChapters.chapters.length, 0);
});
