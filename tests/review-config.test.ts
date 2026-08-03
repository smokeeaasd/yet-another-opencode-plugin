import { test, expect } from 'bun:test';
import {
  DEFAULT_REVIEW_CONFIG,
  buildReviewConfig,
  buildDreamModel,
} from '../src/config/review.ts';

test('defaults are applied when no config present', () => {
  const cfg = buildReviewConfig(undefined);
  expect(cfg.deepDiveThreshold).toBe('high');
  expect(cfg.parallelSkills).toBe(true);
  expect(cfg.skills).toEqual(['performance', 'security', 'maintainability', 'architecture']);
  expect(cfg.model).toBeUndefined();
});

test('user overrides win, invalid values fall back to defaults', () => {
  const cfg = buildReviewConfig({
    yaop: {
      review: {
        model: 'anthropic/claude-haiku-4-20250514',
        deepDiveThreshold: 'never',
        parallelSkills: false,
      },
    },
  });
  expect(cfg.model).toBe('anthropic/claude-haiku-4-20250514');
  expect(cfg.deepDiveThreshold).toBe('never');
  expect(cfg.parallelSkills).toBe(false);
  expect(cfg.skills).toEqual(DEFAULT_REVIEW_CONFIG.skills);
});

test('garbage in, defaults out (no crash)', () => {
  const cfg = buildReviewConfig({
    yaop: { review: { deepDiveThreshold: 'zzaap', skills: 'nope' } },
  });
  expect(cfg.deepDiveThreshold).toBe('high');
  expect(cfg.skills).toEqual(DEFAULT_REVIEW_CONFIG.skills);
});

test('dream model is undefined when absent (inherits global)', () => {
  expect(buildDreamModel(undefined)).toBeUndefined();
  expect(buildDreamModel({ yaop: { review: { model: 'x' } } })).toBeUndefined();
});

test('dream model comes from yaop.dream.model, independent of review', () => {
  const m = buildDreamModel({
    yaop: {
      review: { model: 'anthropic/claude-haiku-4-20250514' },
      dream: { model: 'anthropic/gpt-4o' },
    },
  });
  expect(m).toBe('anthropic/gpt-4o');
});