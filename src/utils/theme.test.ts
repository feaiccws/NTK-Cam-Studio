import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_THEME_PREFERENCE,
  getNextThemePreference,
  getThemeDisplayLabel,
  getThemeMetaColor,
  parseStudioPrefs,
  parseThemePreference,
  resolveTheme,
} from './theme';

test('parseThemePreference defaults to Studio Noir (dark) for missing or invalid values', () => {
  assert.equal(DEFAULT_THEME_PREFERENCE, 'dark');
  assert.equal(parseThemePreference(null), 'dark');
  assert.equal(parseThemePreference(undefined), 'dark');
  assert.equal(parseThemePreference('sepia'), 'dark');
  assert.equal(parseThemePreference('light'), 'light');
  assert.equal(parseThemePreference('dark'), 'dark');
  assert.equal(parseThemePreference('system'), 'system');
});

test('resolveTheme follows OS preference in system mode and honors manual overrides', () => {
  assert.equal(resolveTheme('system', true), 'dark');
  assert.equal(resolveTheme('system', false), 'light');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
});

test('theme cycling, display labels, and mobile theme-color hex values behave consistently', () => {
  assert.equal(getNextThemePreference('system'), 'light');
  assert.equal(getNextThemePreference('light'), 'dark');
  assert.equal(getNextThemePreference('dark'), 'system');

  assert.equal(getThemeDisplayLabel('system', 'dark'), 'Auto (Studio Noir)');
  assert.equal(getThemeDisplayLabel('system', 'light'), 'Auto (Daylight Atelier)');
  assert.equal(getThemeDisplayLabel('light', 'light'), 'Daylight Atelier');
  assert.equal(getThemeDisplayLabel('dark', 'dark'), 'Studio Noir');

  assert.equal(getThemeMetaColor('dark'), '#0B0C10');
  assert.equal(getThemeMetaColor('light'), '#F5F4F0');
});

test('parseStudioPrefs sanitizes corrupt JSON and clamps numeric ranges safely', () => {
  assert.deepEqual(parseStudioPrefs(null), {});
  assert.deepEqual(parseStudioPrefs('{bad json'), {});

  const parsed = parseStudioPrefs(
    JSON.stringify({
      lowerThirdName: 'Ada Lovelace',
      lowerThirdStyle: 'glass',
      watermarkText: 'NTK',
      watermarkOpacity: 5,
      watermarkSize: 0.1,
      teleprompterFontSize: 99,
      teleprompterScrollSpeed: 2,
    })
  );

  assert.equal(parsed.lowerThirdName, 'Ada Lovelace');
  assert.equal(parsed.lowerThirdStyle, 'glass');
  assert.equal(parsed.watermarkText, 'NTK');
  assert.equal(parsed.watermarkOpacity, 1);
  assert.equal(parsed.watermarkSize, 0.6);
  assert.equal(parsed.teleprompterFontSize, 40);
  assert.equal(parsed.teleprompterScrollSpeed, 10);
});
