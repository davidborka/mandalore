import { resolve, basename, dirname } from 'node:path';
import { existsSync, mkdirSync } from 'node:fs';
import { execa } from 'execa';
import simpleGit, { type SimpleGit } from 'simple-git';
import { log } from '../log.js';
import { MAX_PARALLEL_WORKERS, PROJECTS_ROOT } from '../config.js';

/**
 * Git worktree manager.
 *
 * Every executor run happens in a dedicated worktree so multiple agents can
 * work on the same repo in parallel without stomping on each other. The
 * layout under `PROJECTS_ROOT` is:
 *
 *   projects/
 *     <slug>/                 <-- the *primary* clone (main branch checked out)
 *       .git/
 *       ...repo files...
 *       worktrees/
 *         <taskId>/           <-- ephemeral worktree for task <taskId>
 *
 * Important rules (see ARCHITECTURE.md §10 and ADR-004):
 *   - We NEVER run agents directly on the primary clone — they get a worktree.
 *   - We enforce `MAX_PARALLEL_WORKERS` (default 2, ceiling 3) at creation time.
 *   - The branch name always starts with `mandalore/` to make it trivial to
 *     `git worktree prune` orphaned branches in a recovery script.
 *   - On finish, the caller either merges the worktree's branch back into the
 *     project's default branch (via the gate pipeline) and calls `removeWorktree`,
 *     or abandons it — either way the worktree directory is deleted and the
 *     branch is retained as evidence until Kaizen housekeeping prunes it.
 */

export interface WorktreeInfo {
  taskId: string;
  path: string;
  branch: string;
  baseBranch: string;
  createdAt: Date;
}

/** Root inside a project's clone where our worktrees live. */
function projectWorktreesRoot(projectSlug: string): string {
  return resolve(PROJECTS_ROOT, projectSlug, 'worktrees');
}

/** Absolute path to the primary clone for a project. */
export function projectClonePath(projectSlug: string): string {
  return resolve(PROJECTS_ROOT, projectSlug);
}

function ensureParentDir(dir: string): void {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

async function gitFor(repoPath: string): Promise<SimpleGit> {
  if (!existsSync(resolve(repoPath, '.git'))) {
    throw new Error(`Not a git repo: ${repoPath}`);
  }
  return simpleGit(repoPath);
}

/**
 * List the factory-owned worktrees for a project (those whose paths live
 * under `projects/<slug>/worktrees/`). Worktrees the operator created by
 * hand are ignored.
 */
export async function listWorktrees(projectSlug: string): Promise<WorktreeInfo[]> {
  const clone = projectClonePath(projectSlug);
  if (!existsSync(clone)) return [];
  const git = await gitFor(clone);
  const raw = await git.raw(['worktree', 'list', '--porcelain']);
  const root = projectWorktreesRoot(projectSlug);

  const out: WorktreeInfo[] = [];
  let cur: Partial<WorktreeInfo & { rawPath: string; rawBranch: string }> = {};
  for (const line of raw.split('\n')) {
    if (line.startsWith('worktree ')) {
      cur = { rawPath: line.slice('worktree '.length).trim() };
    } else if (line.startsWith('branch ')) {
      cur.rawBranch = line.slice('branch '.length).trim().replace(/^refs\/heads\//, '');
    } else if (line === '' && cur.rawPath) {
      const p = resolve(cur.rawPath);
      if (p.startsWith(root + '/') || p.startsWith(root + '\\')) {
        const taskId = basename(p);
        out.push({
          taskId,
          path: p,
          branch: cur.rawBranch ?? '(detached)',
          baseBranch: '(unknown)',
          createdAt: new Date(0), // filled in by callers who track this
        });
      }
      cur = {};
    }
  }
  return out;
}

export interface CreateWorktreeOptions {
  projectSlug: string;
  taskId: string;
  /** Branch to base the new worktree on. Default: the repo's current HEAD. */
  baseBranch?: string;
  /** If true, the branch already exists and we just attach a worktree to it. */
  reuseExistingBranch?: boolean;
}

/**
 * Create a new worktree at `projects/<slug>/worktrees/<taskId>`, tracking a
 * new branch `mandalore/<taskId>` that branches off `baseBranch`.
 *
 * Enforces `MAX_PARALLEL_WORKERS` — throws if the project already has that
 * many factory-owned worktrees.
 */
export async function createWorktree(opts: CreateWorktreeOptions): Promise<WorktreeInfo> {
  const clone = projectClonePath(opts.projectSlug);
  if (!existsSync(clone)) {
    throw new Error(`Project clone does not exist: ${clone}`);
  }

  const existing = await listWorktrees(opts.projectSlug);
  if (existing.length >= MAX_PARALLEL_WORKERS) {
    throw new Error(
      `Parallelism ceiling hit: ${existing.length}/${MAX_PARALLEL_WORKERS} worktrees ` +
        `already active for ${opts.projectSlug}. Wait for one to finish or ` +
        `increase MANDALORE_MAX_PARALLEL_WORKERS (ceiling 3, see ARCHITECTURE.md §10).`,
    );
  }

  const root = projectWorktreesRoot(opts.projectSlug);
  ensureParentDir(root);
  const path = resolve(root, opts.taskId);
  if (existsSync(path)) {
    throw new Error(`Worktree path already exists: ${path}`);
  }

  const branch = `mandalore/${opts.taskId}`;
  const git = await gitFor(clone);

  // Figure out base: either caller-provided, or the current default branch of
  // the clone (best proxy for "main").
  let base = opts.baseBranch;
  if (!base) {
    try {
      base = (await git.revparse(['--abbrev-ref', 'HEAD'])).trim();
    } catch {
      base = 'main';
    }
  }

  // Make sure we're up to date with the base before branching off. If there
  // is no remote, this is a no-op.
  try {
    await git.fetch();
  } catch (err) {
    log.warn({ err, projectSlug: opts.projectSlug }, 'worktree.fetch_failed_continuing');
  }

  const addArgs = opts.reuseExistingBranch
    ? ['worktree', 'add', path, branch]
    : ['worktree', 'add', '-b', branch, path, base];

  try {
    await git.raw(addArgs);
  } catch (err) {
    log.error(
      { err, path, branch, base, projectSlug: opts.projectSlug },
      'worktree.add_failed',
    );
    throw err;
  }

  log.info(
    { projectSlug: opts.projectSlug, taskId: opts.taskId, path, branch, base },
    'worktree.created',
  );

  return {
    taskId: opts.taskId,
    path,
    branch,
    baseBranch: base,
    createdAt: new Date(),
  };
}

/**
 * Remove a worktree. Does NOT delete the branch — callers that want a clean
 * branch history must call `deleteBranch` separately. We keep the branch by
 * default because it's evidence for the audit log.
 */
export async function removeWorktree(params: {
  projectSlug: string;
  taskId: string;
  force?: boolean;
}): Promise<void> {
  const clone = projectClonePath(params.projectSlug);
  const git = await gitFor(clone);
  const path = resolve(projectWorktreesRoot(params.projectSlug), params.taskId);
  const args = ['worktree', 'remove', path];
  if (params.force) args.push('--force');
  try {
    await git.raw(args);
  } catch (err) {
    log.warn({ err, path }, 'worktree.remove_failed_trying_prune');
    // Fall back to prune + manual rm (simpleGit doesn't wrap -rf, so we use execa).
    try {
      await git.raw(['worktree', 'prune']);
      if (existsSync(path)) {
        await execa('rm', ['-rf', path]); // POSIX hosts; Windows uses rimraf below.
      }
    } catch (err2) {
      log.error({ err: err2, path }, 'worktree.prune_failed');
      throw err2;
    }
  }
  log.info({ projectSlug: params.projectSlug, taskId: params.taskId }, 'worktree.removed');
}

/** Delete a branch from the primary clone (e.g. after merge). */
export async function deleteBranch(params: {
  projectSlug: string;
  branch: string;
  force?: boolean;
}): Promise<void> {
  const git = await gitFor(projectClonePath(params.projectSlug));
  await git.raw(['branch', params.force ? '-D' : '-d', params.branch]);
}

/** Convenience: what's the status / dirtiness of a worktree? */
export async function worktreeStatus(path: string): Promise<{
  dirty: boolean;
  branch: string;
  ahead: number;
  behind: number;
  files: number;
}> {
  const git = simpleGit(path);
  const s = await git.status();
  return {
    dirty: !s.isClean(),
    branch: s.current ?? '(detached)',
    ahead: s.ahead,
    behind: s.behind,
    files: s.files.length,
  };
}

/**
 * Convenience: ensure the `projects/<slug>/` primary clone exists. If not,
 * clone from the given remote. Used by the project setup route.
 */
export async function ensureProjectClone(params: {
  projectSlug: string;
  repoRemoteUrl?: string | null;
  defaultBranch?: string;
}): Promise<string> {
  const clonePath = projectClonePath(params.projectSlug);
  if (existsSync(resolve(clonePath, '.git'))) return clonePath;

  ensureParentDir(dirname(clonePath));
  if (!params.repoRemoteUrl) {
    // Initialize an empty repo with a root commit so downstream worktree
    // operations have something to branch from.
    await execa('git', ['init', '-b', params.defaultBranch ?? 'main', clonePath]);
    await execa(
      'git',
      ['commit', '--allow-empty', '-m', 'chore: mandalore init'],
      { cwd: clonePath },
    );
    log.info({ clonePath }, 'worktree.project_init_empty');
    return clonePath;
  }

  await execa('git', ['clone', params.repoRemoteUrl, clonePath]);
  if (params.defaultBranch) {
    await execa('git', ['checkout', params.defaultBranch], { cwd: clonePath });
  }
  log.info({ clonePath, remote: params.repoRemoteUrl }, 'worktree.project_cloned');
  return clonePath;
}
