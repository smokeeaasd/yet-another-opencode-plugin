import { test, expect } from 'bun:test';
import { buildInstructions } from '../src/instructions.ts';

test('instructions cover engineering ladder (YAGNI / reuse)', () => {
  const s = buildInstructions();
  expect(s).toContain('YAGNI');
  expect(s).toContain('standard library');
  expect(s).toContain('root cause');
});

test('instructions cover communication rules', () => {
  const s = buildInstructions();
  expect(s).toContain('filler');
  expect(s).toContain('Auto-clarity');
  expect(s).toContain('verbatim');
});

test('single low intensity: keeps articles, no telegram style', () => {
  const s = buildInstructions();
  expect(s).toContain('Keep: articles');
  expect(s).not.toMatch(/drop articles/i);
});

test('no leaked placeholders', () => {
  expect(buildInstructions()).not.toMatch(/\{\{/);
});