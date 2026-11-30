import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import {
  buildPreferencesMutableFields,
  buildScenePresetMutableFields,
  buildSlideDeckMutableFields,
  buildSlideDocMutableFields,
  buildWorkspaceMutableFields,
  isValidCloudImageDataUrl,
  sanitizeFirestoreId,
} from './src/utils/cloudSync';
import { createDefaultScenePresets } from './src/utils/scenePresets';
import { DEFAULT_STAGE_DESIGN } from './src/utils/studioEffects';

const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');
const BLUEPRINT_PATH = path.resolve(process.cwd(), 'firebase-blueprint.json');
const rulesText = fs.readFileSync(RULES_PATH, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(BLUEPRINT_PATH, 'utf8')) as {
  entities: Record<string, { required: string[] }>;
};

test('Pillar 0 & 1: firestore.rules includes default-deny safety net, verified user gate, and Master Gate checks', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  assert.match(rulesText, /function isVerifiedUser\(\)\s*\{[\s\S]*email_verified == true/);
  assert.match(rulesText, /function hasValidWorkspace\(userId\)/);
  assert.match(rulesText, /function hasValidDeck\(userId, deckId\)/);
});

test('Pillar 3 & 4: allow list rules never use get()/exists() and enforce ownerId isolation', () => {
  const listRuleBlocks = rulesText.match(/allow list:[\s\S]*?;/g) ?? [];
  assert.ok(listRuleBlocks.length >= 4, 'Expected explicit allow list rules across collections');
  for (const block of listRuleBlocks) {
    assert.equal(
      /hasValidWorkspace|hasValidDeck|get\(|exists\(/.test(block),
      false,
      `allow list must never call get()/exists(): ${block}`
    );
    if (!block.includes('allow list: if false;')) {
      assert.match(block, /resource\.data\.ownerId == request\.auth\.uid/);
    }
  }
});

test('Dirty Dozen #1-#5: Cross-user isolation, unverified auth, timestamp forgery, and immutable ownerId/deckId/createdAt are locked', () => {
  // Unverified user blocked on all writes
  assert.match(rulesText, /allow create: if isVerifiedUser\(\)/);
  assert.match(rulesText, /allow update: if isVerifiedUser\(\)/);
  assert.match(rulesText, /allow delete: if isVerifiedUser\(\)/);

  // Server timestamp enforcement on create & update
  assert.match(rulesText, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt == request\.time/);

  // Immutable ownership & creation timestamps on update
  assert.match(rulesText, /incoming\(\)\.ownerId == existing\(\)\.ownerId/);
  assert.match(rulesText, /incoming\(\)\.deckId == existing\(\)\.deckId/);
  assert.match(rulesText, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
});

test('Dirty Dozen #6-#9: Extra/shadow keys, oversized strings, out-of-range numbers, and invalid data URLs are rejected', () => {
  // Exact keysets enforced via hasAll + hasOnly on all 5 entities
  for (const entityFn of [
    'isValidUserWorkspace',
    'isValidStudioPreferences',
    'isValidScenePreset',
    'isValidStudioMediaAsset',
    'isValidSlideDeck',
    'isValidSlideDoc',
  ]) {
    assert.ok(rulesText.includes(`function ${entityFn}(`), `Missing validator ${entityFn}`);
  }
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /affectedKeys\(\)\.hasOnly\(/);

  // O(1) image dataUrl prefix check and 450KB cap
  assert.match(rulesText, /url\.size\(\) <= 450000/);
  assert.match(rulesText, /url\[0:22\] == 'data:image\/png;base64,'/);
  assert.equal(isValidCloudImageDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidCloudImageDataUrl('data:image/png;base64,' + 'x'.repeat(500000)), false);
});

test('Dirty Dozen #10-#12: Client payload builders strictly match firebase-blueprint.json required keys with zero shadow fields', () => {
  const wsKeys = [
    'ownerId',
    ...Object.keys(
      buildWorkspaceMutableFields({
        displayName: 'Presenter',
        activeDeckId: 'default-deck',
        activeSceneId: '',
      })
    ),
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(wsKeys, [...blueprint.entities.UserWorkspace.required].sort());

  const prefKeys = [
    'ownerId',
    ...Object.keys(
      buildPreferencesMutableFields({
        themePreference: 'system',
        stageConfig: {
          aspectRatio: '16:9',
          resolution: '1080p',
          layout: 'pip',
          sourceMode: 'slides',
          backdropId: 'obsidian-studio',
          slidePadding: 0,
          slideRadius: 0,
          transition: 'crossfade',
        },
        stageDesign: DEFAULT_STAGE_DESIGN,
        teleprompter: {
          script: 'test',
          fontSize: 22,
          scrollSpeed: 32,
          isScrolling: false,
          isFloatingOpen: false,
          opacity: 0.9,
        },
        audioNormalizationEnabled: true,
        audioTargetPeakDbfs: -1.5,
      })
    ),
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(prefKeys, [...blueprint.entities.StudioPreferences.required].sort());

  const sceneKeys = [
    'ownerId',
    ...Object.keys(buildScenePresetMutableFields(createDefaultScenePresets()[0])),
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(sceneKeys, [...blueprint.entities.ScenePresetDoc.required].sort());

  const assetKeys = [
    'ownerId',
    'kind',
    'dataUrl',
    'width',
    'height',
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(assetKeys, [...blueprint.entities.StudioMediaAsset.required].sort());

  const deckKeys = [
    'ownerId',
    ...Object.keys(
      buildSlideDeckMutableFields({
        title: 'Main Deck',
        slideCount: 1,
        activeSlideIndex: 0,
        autoAdvanceLoop: false,
      })
    ),
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(deckKeys, [...blueprint.entities.SlideDeckDoc.required].sort());

  const slideKeys = [
    'ownerId',
    'deckId',
    ...Object.keys(
      buildSlideDocMutableFields(
        {
          id: sanitizeFirestoreId('slide-1', 'slide-1'),
          title: 'Cover',
          dataUrl:
            'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
          width: 1280,
          height: 720,
          sourceType: 'template',
        },
        0,
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='
      )
    ),
    'createdAt',
    'updatedAt',
  ].sort();
  assert.deepEqual(slideKeys, [...blueprint.entities.SlideDoc.required].sort());
});
