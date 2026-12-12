import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { CURATED_TESTS } from './tests.ts';
import { BINDEGEWEBE_LEARNING_UNIT } from './connectiveTissueUnitData.ts';
import { VASCULAR_LEARNING_UNIT } from './vascularUnitData.ts';
import { createRandomizedVariantFromPool } from '../utils/practiceVariantGenerator.ts';

describe('CURATED_TESTS and Bindegewebe Learning Unit', () => {
  it('registers both Anatomie learning units cleanly', () => {
    const boneTest = CURATED_TESTS.find((t) => t.id === 'anatomie-knochen-1');
    const connectiveTest = CURATED_TESTS.find(
      (t) => t.id === 'anatomie-bindegewebe-2'
    );

    assert.ok(boneTest?.unit, 'Knochen Lerneinheit should be present');
    assert.ok(connectiveTest?.unit, 'Bindegewebe Lerneinheit should be present');
    assert.equal(connectiveTest.subject, 'anatomie');
    assert.equal(connectiveTest.unit.unitCode, 'Lerneinheit 02 · Anatomie');
    assert.ok(connectiveTest.unit.audioUrl.endsWith('.MP3'));
    assert.ok(connectiveTest.unit.heroImageUrl?.endsWith('.jpg'));

    const audioDiskPath = path.resolve(
      process.cwd(),
      'public',
      connectiveTest.unit.audioUrl.replace(/^\//, '')
    );
    assert.ok(fs.existsSync(audioDiskPath), `Missing MP3 audio on disk: ${audioDiskPath}`);

    const heroDiskPath = path.resolve(
      process.cwd(),
      connectiveTest.unit.heroImageUrl!.replace(/^\//, '')
    );
    assert.ok(fs.existsSync(heroDiskPath), `Missing hero illustration on disk: ${heroDiskPath}`);
  });

  it('contains all 23 ordered slides with existing public image assets and non-decreasing timestamps', () => {
    const slides = BINDEGEWEBE_LEARNING_UNIT.slides;
    assert.equal(slides.length, 23);

    let lastSec = -1;
    slides.forEach((slide, idx) => {
      assert.equal(slide.slideNumber, idx + 1);
      assert.ok(slide.title.trim().length > 0);
      assert.ok(slide.takeaways.length > 0);
      assert.ok(typeof slide.audioStartSec === 'number');
      assert.ok((slide.audioStartSec ?? 0) >= lastSec);
      lastSec = slide.audioStartSec ?? 0;

      const diskPath = path.resolve(
        process.cwd(),
        'public',
        slide.imageUrl.replace(/^\//, '')
      );
      assert.ok(
        fs.existsSync(diskPath),
        `Missing slide image asset on disk: ${diskPath}`
      );
    });

    let lastChapterSec = -1;
    assert.ok(
      BINDEGEWEBE_LEARNING_UNIT.audioChapters.length >= 14,
      'Expected granular fast-forward chapter structure (>= 14 chapters)'
    );
    for (const ch of BINDEGEWEBE_LEARNING_UNIT.audioChapters) {
      assert.ok(ch.timeSec > lastChapterSec && ch.timeSec < 2114);
      lastChapterSec = ch.timeSec;
    }
  });

  it('includes all four NotebookLM links matching the user request', () => {
    assert.equal(
      BINDEGEWEBE_LEARNING_UNIT.mindmapExternalUrl,
      'https://notebooklm.link.google/hjb7Y1cmD577'
    );
    const urlsByLevel = Object.fromEntries(
      BINDEGEWEBE_LEARNING_UNIT.flashcardDecks.map((d) => [d.level, d.externalUrl])
    );
    assert.equal(urlsByLevel.easy, 'https://notebooklm.link.google/lokuLHkaEkcT');
    assert.equal(urlsByLevel.medium, 'https://notebooklm.link.google/LfgmQ09unvaG');
    assert.equal(urlsByLevel.hard, 'https://notebooklm.link.google/VD7ZJrKyWRuF');
  });

  it('validates every practice variant and diagram label pin', () => {
    for (const variant of BINDEGEWEBE_LEARNING_UNIT.practiceTests) {
      assert.ok(variant.singleChoice.length > 0);
      assert.ok(variant.multipleAnswer.length > 0);
      assert.ok(variant.openQuestions.length > 0);
      assert.ok(variant.diagramTasks.length > 0);

      for (const q of variant.singleChoice) {
        assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      }
      for (const q of variant.multipleAnswer) {
        assert.ok(q.correctIndices.length > 0);
        q.correctIndices.forEach((idx) =>
          assert.ok(idx >= 0 && idx < q.options.length)
        );
      }
      for (const task of variant.diagramTasks) {
        assert.ok(task.pins.length > 0);
        for (const pin of task.pins) {
          assert.ok(
            task.labelPool.includes(pin.correctLabel),
            `labelPool missing "${pin.correctLabel}" in task ${task.id}`
          );
        }
      }
    }
  });

  it('creates randomized mixed variants strictly from the unit pool', () => {
    const boneTest = CURATED_TESTS.find((t) => t.id === 'anatomie-knochen-1')!;
    const boneIds = new Set(
      boneTest.unit!.practiceTests.flatMap((v) =>
        v.singleChoice.map((q) => q.id)
      )
    );

    const mixedOdd = createRandomizedVariantFromPool(
      BINDEGEWEBE_LEARNING_UNIT.practiceTests,
      3,
      () => 0.42
    );
    const mixedEven = createRandomizedVariantFromPool(
      BINDEGEWEBE_LEARNING_UNIT.practiceTests,
      2,
      () => 0.42
    );

    assert.equal(mixedOdd.singleChoice.length, 10);
    assert.equal(mixedOdd.multipleAnswer.length, 10);
    assert.equal(mixedOdd.openQuestions.length, 4);
    assert.equal(mixedOdd.diagramTasks.length, 3);
    assert.equal(mixedEven.diagramTasks.length, 2);

    mixedOdd.singleChoice.forEach((q) => {
      assert.ok(!boneIds.has(q.id), `Bone question ${q.id} leaked into Bindegewebe mix`);
    });
  });
});

describe('Vascular Learning Unit (Lerneinheit 3)', () => {
  it('registers Gefäßsystem unit with valid hero asset, video URL, and all 9 slides on disk', () => {
    const vascularTest = CURATED_TESTS.find((t) => t.id === 'anatomie-gefaesssystem-3');
    assert.ok(vascularTest?.unit, 'Gefäßsystem Lerneinheit should be present');
    assert.equal(vascularTest.subject, 'anatomie');
    assert.equal(vascularTest.unit.unitCode, 'Lerneinheit 03 · Anatomie');
    assert.equal(vascularTest.unit.summaryKind, 'vascular');
    assert.equal(vascularTest.unit.videoUrl, 'https://www.youtube.com/watch?v=7vKPToC-oeY');
    assert.ok(vascularTest.unit.heroImageUrl?.endsWith('.jpg'));

    const heroDiskPath = path.resolve(
      process.cwd(),
      vascularTest.unit.heroImageUrl!.replace(/^\//, '')
    );
    assert.ok(fs.existsSync(heroDiskPath), `Missing vascular hero on disk: ${heroDiskPath}`);

    assert.equal(VASCULAR_LEARNING_UNIT.slides.length, 9);
    let lastSec = -1;
    VASCULAR_LEARNING_UNIT.slides.forEach((slide, idx) => {
      assert.equal(slide.slideNumber, idx + 1);
      assert.ok(slide.title.trim().length > 0);
      assert.ok(slide.takeaways.length > 0);
      assert.ok((slide.audioStartSec ?? 0) >= lastSec);
      lastSec = slide.audioStartSec ?? 0;

      const slideDiskPath = path.resolve(
        process.cwd(),
        'public',
        slide.imageUrl.replace(/^\//, '')
      );
      assert.ok(fs.existsSync(slideDiskPath), `Missing slide image on disk: ${slideDiskPath}`);
    });
  });

  it('includes all four 1:1 NotebookLM links for mindmap and green/orange/red decks', () => {
    assert.equal(
      VASCULAR_LEARNING_UNIT.mindmapExternalUrl,
      'https://notebooklm.link.google/vawem59nnNoO'
    );
    const urlsByLevel = Object.fromEntries(
      VASCULAR_LEARNING_UNIT.flashcardDecks.map((d) => [d.level, d.externalUrl])
    );
    assert.equal(urlsByLevel.easy, 'https://notebooklm.link.google/KBwpzO9DjWBq');
    assert.equal(urlsByLevel.medium, 'https://notebooklm.link.google/FkhtASWFkF9n');
    assert.equal(urlsByLevel.hard, 'https://notebooklm.link.google/P4ZVVDeae5Pl');
  });

  it('validates every vascular practice test variant, diagram pin, and pool isolation', () => {
    assert.equal(VASCULAR_LEARNING_UNIT.practiceTests.length, 3);
    for (const variant of VASCULAR_LEARNING_UNIT.practiceTests) {
      assert.equal(variant.singleChoice.length, 10);
      assert.equal(variant.multipleAnswer.length, 10);
      assert.equal(variant.openQuestions.length, 4);
      assert.ok(variant.diagramTasks.length >= 2);

      for (const q of variant.singleChoice) {
        assert.ok(q.correctIndex >= 0 && q.correctIndex < q.options.length);
      }
      for (const q of variant.multipleAnswer) {
        assert.ok(q.correctIndices.length > 0);
        q.correctIndices.forEach((idx) =>
          assert.ok(idx >= 0 && idx < q.options.length)
        );
      }
      for (const task of variant.diagramTasks) {
        assert.equal(task.pins.length, 6);
        for (const pin of task.pins) {
          assert.ok(
            task.labelPool.includes(pin.correctLabel),
            `labelPool missing "${pin.correctLabel}" in task ${task.id}`
          );
        }
      }
    }

    const mixed = createRandomizedVariantFromPool(
      VASCULAR_LEARNING_UNIT.practiceTests,
      2,
      () => 0.42
    );
    assert.equal(mixed.singleChoice.length, 10);
    assert.equal(mixed.multipleAnswer.length, 10);
    assert.equal(mixed.openQuestions.length, 4);
    assert.equal(mixed.diagramTasks.length, 2);
  });
});
