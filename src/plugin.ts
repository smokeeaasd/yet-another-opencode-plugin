// yet-another-opencode-plugin — OpenCode plugin.
//
// 1. Registers the `review` and `dream` primary agents (peers of Build/Plan).
//    Both carry the yaop ruleset (communication + engineering) embedded in
//    their prompt by default; the main Build/Plan agents stay untouched.
// 2. `review` always runs the full protocol: functional review + 4 NFR patterns
//    and conditional deep-dive subagents.
// 3. Registers the deep-dive subagents and the self-contained yaop-review skill.
//
// Install as a server plugin:
//   { "plugin": ["yet-another-opencode-plugin"] }

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildInstructions } from './instructions.ts';
import { readSettings } from './config.ts';
import { buildReviewConfig, buildDreamModel, type ReviewConfig } from './config/review.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const agentsDir = path.join(__dirname, '.opencode', 'agents');
const subagentsDir = path.join(__dirname, '.opencode', 'subagents');
const skillsDir = path.join(__dirname, 'skills');

const DEEP_DIVE_SUBAGENTS: Array<{ name: string; file: string; description: string }> = [
  { name: 'security-deep', file: 'security-deep.md', description: 'Deep-dive on security findings: threat modeling, exploit paths, remediation guidance. Read-only.' },
  { name: 'performance-deep', file: 'performance-deep.md', description: 'Deep-dive on performance findings: profiling, bottlenecks, complexity analysis. Read-only.' },
  { name: 'architecture-deep', file: 'architecture-deep.md', description: 'Deep-dive on architecture findings: dependency graph, modularity, conformance gaps. Read-only.' },
];

function readPrompt(dir: string, file: string): string {
  try {
    return fs.readFileSync(path.join(dir, file), 'utf8');
  } catch {
    return '';
  }
}

function applyPlaceholders(prompt: string, cfg: ReviewConfig): string {
  return prompt
    .replaceAll('{{deepDiveThreshold}}', cfg.deepDiveThreshold)
    .replaceAll('{{parallelSkills}}', String(cfg.parallelSkills))
    .replaceAll('{{skills}}', cfg.skills.join(', '));
}

export default async () => {
  let reviewConfig: ReviewConfig = buildReviewConfig(readSettings());

  return {
    config: async (cfg: Record<string, unknown>) => {
      reviewConfig = buildReviewConfig(readSettings());

      const config: {
        agent: Record<string, Record<string, unknown>>;
        skills: { paths: string[] };
      } = {
        agent: (cfg.agent as Record<string, Record<string, unknown>> | undefined) ?? {},
        skills: { paths: ((cfg.skills as { paths?: unknown } | undefined)?.paths as string[] | undefined) ?? [] },
      };

      const reviewPrompt = applyPlaceholders(readPrompt(agentsDir, 'review.md'), reviewConfig);
      if (reviewPrompt) {
        const instructions = buildInstructions();
        config.agent.review = {
          mode: 'primary',
          description: 'Read-only review: functional (YAGNI, overengineering, dead code, root cause) plus non-functional layers (performance, security, maintainability, architecture). Always runs the full protocol.',
          prompt: reviewPrompt + '\n\n' + instructions,
          permission: {
            bash: {
              '*': 'ask',
              'git status *': 'allow',
              'git diff *': 'allow',
              'git log *': 'allow',
            },
            read: 'allow',
            glob: 'allow',
            grep: 'allow',
            lsp: 'allow',
            webfetch: 'allow',
            websearch: 'allow',
            skill: 'allow',
            todowrite: 'allow',
            question: 'allow',
            edit: 'deny',
            task: {
              '*': 'deny',
              'security-deep': 'allow',
              'performance-deep': 'allow',
              'architecture-deep': 'allow',
            },
          },
        };
        if (reviewConfig.model) {
          config.agent.review.model = reviewConfig.model;
        }
      }

      const dreamPrompt = readPrompt(agentsDir, 'dream.md');
      if (dreamPrompt) {
        const instructions = buildInstructions();
        config.agent.dream = {
          mode: 'primary',
          description: 'Read-only planner (Dream): detects the project kind + concern tags, then drives the question tool to settle the architectural decisions (growth bounds, validation, env/secrets, auth, testing/CI) and the Build execution mode. Outputs a plan for the Build agent.',
          prompt: dreamPrompt + '\n\n' + instructions,
          permission: {
            bash: {
              '*': 'ask',
              'git status *': 'allow',
              'git diff *': 'allow',
              'git log *': 'allow',
            },
            read: 'allow',
            glob: 'allow',
            grep: 'allow',
            lsp: 'allow',
            webfetch: 'allow',
            websearch: 'allow',
            skill: 'allow',
            todowrite: 'allow',
            question: 'allow',
            edit: 'deny',
            task: { '*': 'deny' },
          },
        };
        const dreamModel = buildDreamModel(readSettings());
        if (dreamModel) {
          config.agent.dream.model = dreamModel;
        }
      }

      for (const sub of DEEP_DIVE_SUBAGENTS) {
        const prompt = readPrompt(subagentsDir, sub.file);
        const flag = sub.name.replace('-deep', '') as keyof ReviewConfig['deepDiveSubagents'];
        if (!prompt) continue;
        if (!reviewConfig.deepDiveSubagents[flag]) continue;
        config.agent[sub.name] = {
          mode: 'subagent',
          hidden: true,
          description: sub.description,
          prompt,
          permission: { edit: 'deny', bash: 'deny' },
        };
      }

      if (!config.skills.paths.includes(skillsDir)) {
        config.skills.paths.push(skillsDir);
      }

      cfg.agent = config.agent;
      cfg.skills = config.skills;
    },
  };
};
