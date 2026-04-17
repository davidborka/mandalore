import { existsSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';
import simpleGit from 'simple-git';
import { logger } from '../log.js';
import { PROJECTS_ROOT } from '../config.js';

/**
 * Clone a project repo into the factory's projects root.
 *
 * Layout:
 *   projects/
 *     {slug}/
 *       main/            primary checkout (default branch)
 *       worktrees/       created on-demand per task
 *       .factory/        per-project config (optional override of global)
 *
 * Idempotent: if the repo is already cloned, this verifies it and returns.
 */
export interface CloneOptions {
  slug: string;
  githubRepo: string; // https URL or git@ ssh URL
  defaultBranch?: string;
  /**
   * If true, do not error when the target directory already contains a clone
   * with a different remote — instead, log and keep the existing checkout.
   * Useful during recovery; dangerous during initial setup.
   */
  allowExisting?: boolean;
}

export interface CloneResult {
  slug: string;
  checkoutPath: string;
  worktreesPath: string;
  alreadyExisted: boolean;
}

export async function cloneProject(opts: CloneOptions): Promise<CloneResult> {
  const projectRoot = resolve(PROJECTS_ROOT, opts.slug);
  const checkoutPath = join(projectRoot, 'main');
  const worktreesPath = join(projectRoot, 'worktrees');

  if (!existsSync(projectRoot)) {
    mkdirSync(projectRoot, { recursive: true });
  }
  if (!existsSync(worktreesPath)) {
    mkdirSync(worktreesPath, { recursive: true });
  }

  if (existsSync(checkoutPath)) {
    // Verify the remote matches; if it does, reuse. If it doesn't and
    // allowExisting is false, bail loudly.
    const git = simpleGit({ baseDir: checkoutPath });
    try {
      const remotes = await git.getRemotes(true);
      const origin = remotes.find((r) => r.name === 'origin');
      const fetchUrl = origin?.refs?.fetch ?? '';
      if (!sameRepo(fetchUrl, opts.githubRepo) && !opts.allowExisting) {
        throw new Error(
          `project slug "${opts.slug}" already exists but its origin (${fetchUrl}) does not match ${opts.githubRepo}`,
        );
      }
      logger.info(
        { slug: opts.slug, checkoutPath, origin: fetchUrl },
        'project checkout already present, reusing',
      );
      return {
        slug: opts.slug,
        checkoutPath,
        worktreesPath,
        alreadyExisted: true,
      };
    } catch (err) {
      logger.warn(
        { err, slug: opts.slug },
        'existing checkout could not be verified',
      );
      if (!opts.allowExisting) throw err;
    }
  }

  logger.info(
    { slug: opts.slug, githubRepo: opts.githubRepo, checkoutPath },
    'cloning project repo',
  );
  const git = simpleGit();
  const cloneArgs = ['--origin', 'origin'];
  if (opts.defaultBranch) {
    cloneArgs.push('--branch', opts.defaultBranch);
  }
  await git.clone(opts.githubRepo, checkoutPath, cloneArgs);

  return {
    slug: opts.slug,
    checkoutPath,
    worktreesPath,
    alreadyExisted: false,
  };
}

/**
 * Loose match: https vs ssh forms of the same GitHub repo should be treated
 * as equal. This is intentionally strict on the owner/repo path and lenient
 * on the host/transport.
 */
function sameRepo(a: string, b: string): boolean {
  return canonicalPath(a) === canonicalPath(b);
}

function canonicalPath(url: string): string {
  const lower = url.trim().replace(/\.git$/i, '').toLowerCase();
  const match = lower.match(/[:/]([^/:]+\/[^/:]+)$/);
  return match ? match[1]! : lower;
}
