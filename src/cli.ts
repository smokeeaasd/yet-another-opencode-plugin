#!/usr/bin/env node
// yet-another-opencode-plugin CLI — install/uninstall the opencode plugin entry.
//
//   yet-another-opencode-plugin status
//   yet-another-opencode-plugin install [--entry-file] [--global] [--review.model=MODEL] [--review.deepDiveThreshold=T]
//   yet-another-opencode-plugin uninstall [--global]
//
// Default target: ./opencode.json(.c) in the current directory.
// --global: ~/.config/opencode/opencode.json(.c)
// --entry-file: install the local plugin file (dist/plugin.mjs) instead of the npm package.
//          Use this until the package is published to npm.
//
// Review options are written to ~/.config/opencode/yaop.json (opencode.json is
// strictly validated, so the plugin reads its own settings file).

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineCommand, runMain, type CommandDef } from 'citty';
import * as jsonc from 'jsonc-parser';
import { configDir, readSettings, writeSettings } from './config.ts';

const PACKAGE = 'yet-another-opencode-plugin';
const GLOBAL_DIR = configDir();

const CLI_DIR = path.dirname(fileURLToPath(import.meta.url));
const LOCAL_PLUGIN = path.join(CLI_DIR, 'plugin.mjs').replace(/\\/g, '/');

const FORMAT = { insertSpaces: true, tabSize: 2, eol: '\n' as const };

function candidates(dir: string): string[] {
  return [
    path.join(dir, 'opencode.jsonc'),
    path.join(dir, 'opencode.json'),
  ];
}

function findConfig(dir: string): { file: string; jsonc: boolean } | undefined {
  for (const file of candidates(dir)) {
    if (fs.existsSync(file)) return { file, jsonc: file.endsWith('.jsonc') };
  }
  return undefined;
}

function load(file: string): Record<string, unknown> {
  const text = fs.readFileSync(file, 'utf8');
  const errors: jsonc.ParseError[] = [];
  const value = jsonc.parse(text, errors, { allowTrailingComma: true });
  if (errors.length > 0 || value === undefined) {
    throw new Error(`Cannot parse ${file}. Fix it first, or remove it and run install again.`);
  }
  return value as Record<string, unknown>;
}

function save(file: string, config: Record<string, unknown>): void {
  fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
}

type Change = { path: string[]; value: unknown };

function setPath(target: Record<string, unknown>, path: string[], value: unknown): void {
  let cur: Record<string, unknown> = target;
  for (let i = 0; i < path.length - 1; i++) {
    const next = cur[path[i]];
    if (typeof next !== 'object' || next === null) cur[path[i]] = {};
    cur = cur[path[i]] as Record<string, unknown>;
  }
  const last = path[path.length - 1];
  if (value === undefined) delete cur[last];
  else cur[last] = value;
}

function applyChanges(file: string, config: Record<string, unknown>, changes: Change[]): void {
  if (changes.length === 0) return;
  if (file.endsWith('.jsonc')) {
    let out = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '{}\n';
    for (const c of changes) {
      out = jsonc.applyEdits(out, jsonc.modify(out, c.path, c.value, { formattingOptions: FORMAT }));
    }
    fs.writeFileSync(file, out);
  } else {
    for (const c of changes) setPath(config, c.path, c.value);
    save(file, config);
  }
}

function parseFlags(args: string[]): { global: boolean; entryFile: boolean; options: Record<string, string> } {
  const global = args.includes('--global');
  const entryFile = args.includes('--entry-file');
  const options: Record<string, string> = {};
  for (const arg of args) {
    const m = arg.match(/^--([\w.]+)=(.*)$/);
    if (m) options[m[1]] = m[2];
  }
  return { global, entryFile, options };
}

const KNOWN_FLAGS = new Set(['--global', '--entry-file']);

function rejectUnknownFlags(args: string[]): void {
  for (const arg of args) {
    if (arg === '--' || !arg.startsWith('-')) continue;
    const flag = arg.split('=')[0] as string;
    if (KNOWN_FLAGS.has(flag) || flag.startsWith('--review.') || flag.startsWith('--dream.')) continue;
    throw new Error(`Unknown flag: ${flag}`);
  }
}

function getVersion(): string {
  const pkg = path.join(CLI_DIR, '..', 'package.json');
  return JSON.parse(fs.readFileSync(pkg, 'utf8')).version as string;
}

function runSafe(fn: () => void): void {
  try {
    fn();
  } catch (err) {
    console.error(`yet-another-opencode-plugin: ${(err as Error).message}`);
    process.exitCode = 1;
  }
}

function applyOptions(
  settings: Record<string, unknown>,
  options: Record<string, string>,
): boolean {
  const keys = Object.keys(options);
  if (keys.length === 0) return false;
  const yaop = ((settings as Record<string, unknown>).yaop ?? {}) as Record<string, unknown>;
  const review = ((yaop as Record<string, unknown>).review ?? {}) as Record<string, unknown>;
  const dream = ((yaop as Record<string, unknown>).dream ?? {}) as Record<string, unknown>;
  if (options['review.model']) review.model = options['review.model'];
  if (options['dream.model']) dream.model = options['dream.model'];
  if (options['review.deepDiveThreshold']) {
    const t = options['review.deepDiveThreshold'];
    if (!['critical', 'high', 'medium', 'never'].includes(t)) {
      throw new Error(`Invalid deepDiveThreshold "${t}". Use critical|high|medium|never.`);
    }
    review.deepDiveThreshold = t;
  }
  if (options['review.parallelSkills']) {
    review.parallelSkills = options['review.parallelSkills'] === 'true';
  }
  (yaop as Record<string, unknown>).review = review;
  (yaop as Record<string, unknown>).dream = dream;
  (settings as Record<string, unknown>).yaop = yaop;
  return true;
}

const ENTRIES = [PACKAGE, LOCAL_PLUGIN];

function install(args: string[]): void {
  const { global, entryFile, options } = parseFlags(args);
  const entry = entryFile ? LOCAL_PLUGIN : PACKAGE;
  const dir = global ? GLOBAL_DIR : process.cwd();
  const existing = findConfig(dir);
  const file = existing?.file ?? path.join(dir, 'opencode.jsonc');
  fs.mkdirSync(path.dirname(file), { recursive: true });

  const config = existing ? load(existing.file) : {};

  const settings = readSettings();
  if (applyOptions(settings, options)) writeSettings(settings);

  const plugins = (config.plugin as unknown[]) ?? [];
  if (!Array.isArray(plugins)) throw new Error('config.plugin must be an array.');
  if (plugins.some((p) => ENTRIES.includes(p as string))) {
    console.log(`yet-another-opencode-plugin: already installed in ${file}.`);
  } else {
    plugins.push(entry);
    const changes: Change[] = [{ path: ['plugin'], value: plugins }];
    applyChanges(file, config, changes);
    console.log(`yet-another-opencode-plugin: added "${entry}" to ${file}`);
  }
  console.log('yet-another-opencode-plugin: restart the opencode session to pick it up.');
}

function uninstall(args: string[]): void {
  const { global } = parseFlags(args);
  const dir = global ? GLOBAL_DIR : process.cwd();
  const existing = findConfig(dir);
  if (!existing) {
    console.log('yet-another-opencode-plugin: no opencode config found. Nothing to uninstall.');
    return;
  }
  const config = load(existing.file);
  const plugins = (config.plugin as unknown[]) ?? [];
  if (!Array.isArray(plugins)) throw new Error('config.plugin must be an array.');
  const targets = plugins.filter((p) => ENTRIES.includes(p as string));
  if (targets.length === 0) {
    console.log(`yet-another-opencode-plugin: no yaop entries found in ${existing.file}.`);
    return;
  }
  const remaining = plugins.filter((p) => !targets.includes(p));
  const changes: Change[] = [{ path: ['plugin'], value: remaining.length ? remaining : undefined }];
  applyChanges(existing.file, config, changes);
  console.log(`yet-another-opencode-plugin: removed ${targets.length} entry(ies) from ${existing.file}`);
}

function status(): void {
  const found: { file: string; installed: boolean }[] = [];
  for (const dir of [process.cwd(), GLOBAL_DIR]) {
    const existing = findConfig(dir);
    if (!existing) continue;
    let installed = false;
    try {
      const config = load(existing.file);
      installed = ((config.plugin as unknown[]) ?? []).some((p) => ENTRIES.includes(p as string));
    } catch {
      /* unparsable -> report as not installed */
    }
    found.push({ file: existing.file, installed });
  }
  if (found.length === 0) {
    console.log('yet-another-opencode-plugin: no opencode config found anywhere.');
    return;
  }
  for (const f of found) {
    console.log(`${f.installed ? 'installed' : 'not installed'}: ${f.file}`);
  }
}

const INSTALL_ARGS = {
  global: { type: 'boolean', description: 'Target the global config (~/.config/opencode) instead of the current project.' },
  'entry-file': { type: 'boolean', description: 'Use the local dist/plugin.mjs path instead of the npm package name.' },
  'review.model': { type: 'string', description: 'Model used for reviews (e.g. haiku).' },
  'dream.model': { type: 'string', description: 'Model used for the Dream planner (e.g. haiku). Inherits the global model when unset.' },
  'review.deepDiveThreshold': { type: 'string', description: 'critical|high|medium|never.' },
  'review.parallelSkills': { type: 'string', description: 'true|false.' },
} as const;

const main = defineCommand({
  meta: {
    name: 'yet-another-opencode-plugin',
    description: 'Install/uninstall the yet-another-opencode-plugin into opencode configs.',
    version: getVersion(),
  },
  subCommands: {
    install: defineCommand({
      meta: {
        name: 'install',
        description: 'Add the plugin entry to an opencode config.',
      },
      args: INSTALL_ARGS,
      run: ({ rawArgs }) => {
        runSafe(() => {
          rejectUnknownFlags(rawArgs);
          install(rawArgs);
        });
      },
    }),
    uninstall: defineCommand({
      meta: {
        name: 'uninstall',
        description: 'Remove the plugin entry from an opencode config.',
      },
      args: {
        global: { type: 'boolean', description: 'Target the global config (~/.config/opencode) instead of the current project.' },
      } as const,
      run: ({ rawArgs }) => {
        runSafe(() => {
          rejectUnknownFlags(rawArgs);
          uninstall(rawArgs);
        });
      },
    }),
    status: defineCommand({
      meta: {
        name: 'status',
        description: 'Report where the plugin is installed.',
      },
      run: () => {
        status();
      },
    }),
  },
});

runMain(main);
