// Review agent configuration: defaults + merge with user overrides.

export type DeepDiveThreshold = 'critical' | 'high' | 'medium' | 'never';

export type ReviewSkill = 'performance' | 'security' | 'maintainability' | 'architecture';

export interface DeepDiveSubagentFlags {
  security: boolean;
  performance: boolean;
  architecture: boolean;
}

export interface ReviewConfig {
  model?: string;
  skills: ReviewSkill[];
  parallelSkills: boolean;
  deepDiveThreshold: DeepDiveThreshold;
  deepDiveSubagents: DeepDiveSubagentFlags;
}

export interface DreamConfig {
  model?: string;
}

export interface YaopConfig {
  review?: Partial<ReviewConfig>;
  dream?: Partial<DreamConfig>;
}

export const DEFAULT_REVIEW_CONFIG: ReviewConfig = {
  skills: ['performance', 'security', 'maintainability', 'architecture'],
  parallelSkills: true,
  deepDiveThreshold: 'high',
  deepDiveSubagents: { security: true, performance: true, architecture: true },
};

const VALID_SKILLS: ReviewSkill[] = ['performance', 'security', 'maintainability', 'architecture'];
const VALID_THRESHOLDS: DeepDiveThreshold[] = ['critical', 'high', 'medium', 'never'];

function isSkills(v: unknown): v is ReviewSkill[] {
  return Array.isArray(v) && v.every((s) => VALID_SKILLS.includes(s as ReviewSkill));
}

function isThreshold(v: unknown): v is DeepDiveThreshold {
  return typeof v === 'string' && VALID_THRESHOLDS.includes(v as DeepDiveThreshold);
}

// Coerce a user-provided partial config into a complete ReviewConfig, ignoring
// unknown/out-of-range values instead of crashing the session.
export function mergeReviewConfig(partial: unknown): ReviewConfig {
  const cfg: Record<string, unknown> =
    partial && typeof partial === 'object' ? (partial as Record<string, unknown>) : {};
  return {
    model: typeof cfg.model === 'string' && cfg.model.length > 0 ? cfg.model : undefined,
    skills: isSkills(cfg.skills) ? (cfg.skills as ReviewSkill[]) : [...DEFAULT_REVIEW_CONFIG.skills],
    parallelSkills: typeof cfg.parallelSkills === 'boolean' ? cfg.parallelSkills : DEFAULT_REVIEW_CONFIG.parallelSkills,
    deepDiveThreshold: isThreshold(cfg.deepDiveThreshold) ? (cfg.deepDiveThreshold as DeepDiveThreshold) : DEFAULT_REVIEW_CONFIG.deepDiveThreshold,
    deepDiveSubagents: {
      ...DEFAULT_REVIEW_CONFIG.deepDiveSubagents,
      ...((cfg.deepDiveSubagents && typeof cfg.deepDiveSubagents === 'object'
        ? (cfg.deepDiveSubagents as Record<string, unknown>)
        : {}) as Partial<DeepDiveSubagentFlags>),
    },
  };
}

// Extract the yaop section from a settings object.
export function extractYaopConfig(settings: Record<string, unknown> | undefined): YaopConfig {
  if (!settings || typeof settings !== 'object') return {};
  const yaop = (settings as Record<string, unknown>).yaop;
  if (!yaop || typeof yaop !== 'object') return {};
  const review = (yaop as Record<string, unknown>).review;
  const dream = (yaop as Record<string, unknown>).dream;
  return {
    review: review ? (review as Partial<ReviewConfig>) : undefined,
    dream: dream ? (dream as Partial<DreamConfig>) : undefined,
  };
}

export function buildReviewConfig(settings: Record<string, unknown> | undefined): ReviewConfig {
  return mergeReviewConfig(extractYaopConfig(settings).review);
}

// Extract just the Dream model, or undefined to inherit the global model.
export function buildDreamModel(settings: Record<string, unknown> | undefined): string | undefined {
  const dream = extractYaopConfig(settings).dream;
  return typeof dream?.model === 'string' && dream.model.length > 0 ? dream.model : undefined;
}