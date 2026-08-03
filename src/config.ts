import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Yaop review-settings persistence.
//
// OpenCode validates opencode.json strictly, so plugin settings live in our own
// file beside its config:
//
//   ~/.config/opencode/yaop.json      — review settings (JSON)

const SETTINGS_FILENAME = 'yaop.json';

export function configDir(cliHome?: string): string {
  const base =
    cliHome ??
    process.env.XDG_CONFIG_HOME ??
    (process.env.HOME ? path.join(process.env.HOME, '.config') : undefined) ??
    path.join(os.homedir(), '.config');
  return path.join(base, 'opencode');
}

export function settingsPath(cliHome?: string): string {
  return path.join(configDir(cliHome), SETTINGS_FILENAME);
}

export function readSettings(cliHome?: string): Record<string, unknown> {
  try {
    const parsed = JSON.parse(fs.readFileSync(settingsPath(cliHome), 'utf8'));
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

export function writeSettings(settings: Record<string, unknown>, cliHome?: string): void {
  fs.mkdirSync(configDir(cliHome), { recursive: true });
  fs.writeFileSync(settingsPath(cliHome), JSON.stringify(settings, null, 2) + '\n');
}
