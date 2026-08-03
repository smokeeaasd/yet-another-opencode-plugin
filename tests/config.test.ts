import { test, expect, beforeEach, afterEach } from 'bun:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  readSettings,
  writeSettings,
  settingsPath,
} from '../src/config.ts';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'yaop-test-'));

beforeEach(() => {
  fs.rmSync(path.join(tmpDir, 'opencode'), { recursive: true, force: true });
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('readSettings returns {} when no settings file', () => {
  expect(readSettings(tmpDir)).toEqual({});
});

test('settings roundtrip', () => {
  writeSettings({ yaop: { review: { deepDiveThreshold: 'medium' } } }, tmpDir);
  expect(readSettings(tmpDir)).toEqual({ yaop: { review: { deepDiveThreshold: 'medium' } } });
});

test('settings file lives in the opencode config dir', () => {
  expect(path.basename(settingsPath(tmpDir))).toBe('yaop.json');
  expect(path.basename(path.dirname(settingsPath(tmpDir)))).toBe('opencode');
});