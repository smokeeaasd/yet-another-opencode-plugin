// Build: bundle the plugin + CLI with bun, then copy markdown assets (agents,
// subagents, skills) into dist keeping the layout the plugin expects at runtime:
//
//   dist/plugin.mjs
//   dist/cli.mjs
//   dist/.opencode/agents/*.md
//   dist/.opencode/subagents/*.md
//   dist/skills/yaop-review/**

import { $ } from 'bun';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(path.dirname(fileURLToPath(import.meta.url))));
const dist = path.join(root, 'dist');

const removed = await $`rm -rf ${dist}`.nothrow();
await $`mkdir -p ${dist}/.opencode/agents ${dist}/.opencode/subagents ${dist}/skills`;

// Bundle TypeScript → ESM .mjs (imports resolve .ts, node builtins stay external).
const plugin = await Bun.build({
  entrypoints: [path.join(root, 'src', 'plugin.ts')],
  outdir: dist,
  target: 'node',
  format: 'esm',
  naming: 'plugin.mjs',
  external: ['node:fs', 'node:path', 'node:url'],
  sourcemap: 'external',
});
if (!plugin.success) {
  console.error(plugin.logs);
  throw new Error('plugin build failed');
}

const cli = await Bun.build({
  entrypoints: [path.join(root, 'src', 'cli.ts')],
  outdir: dist,
  target: 'node',
  format: 'esm',
  naming: 'cli.mjs',
  external: ['node:fs', 'node:path', 'node:os', 'jsonc-parser', 'citty'],
  sourcemap: 'external',
});
if (!cli.success) {
  console.error(cli.logs);
  throw new Error('cli build failed');
}

// Copy markdown assets.
fs.cpSync(path.join(root, 'src', 'agents'), path.join(dist, '.opencode', 'agents'), { recursive: true });
fs.cpSync(path.join(root, 'src', 'subagents'), path.join(dist, '.opencode', 'subagents'), { recursive: true });
fs.cpSync(path.join(root, 'src', 'skills'), path.join(dist, 'skills'), { recursive: true });

console.log('yaop: build complete ->', dist);