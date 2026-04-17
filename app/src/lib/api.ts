/**
 * Typed client for the worker HTTP API.
 *
 * The worker serves on NEXT_PUBLIC_WORKER_URL (defaults to http://localhost:3200).
 * We keep this small and hand-rolled — the surface area is narrow enough that
 * a dependency like tRPC would be overkill at Phase 0.
 */

const WORKER_URL =
  process.env.NEXT_PUBLIC_WORKER_URL ?? 'http://localhost:3200';

export class WorkerApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly path: string,
    message: string,
  ) {
    super(message);
    this.name = 'WorkerApiError';
  }
}

async function request<T>(
  path: string,
  init?: RequestInit & { signal?: AbortSignal },
): Promise<T> {
  const url = `${WORKER_URL}${path}`;
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    // Never cache worker reads; this is a live-updating control surface.
    cache: 'no-store',
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new WorkerApiError(res.status, path, text || res.statusText);
  }
  // Some endpoints (202 accepted, 204 no content) won't have a JSON body.
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  health: () => request<{ ok: boolean; version: string }>('/api/health'),
  projects: {
    list: () => request<ProjectSummary[]>('/api/projects'),
    get: (id: string) => request<ProjectDetail>(`/api/projects/${id}`),
    create: (body: CreateProjectInput) =>
      request<ProjectDetail>('/api/projects', {
        method: 'POST',
        body: JSON.stringify(body),
      }),
  },
  backlog: {
    list: (projectId: string) =>
      request<BacklogItemSummary[]>(`/api/projects/${projectId}/backlog`),
    create: (projectId: string, body: CreateBacklogItemInput) =>
      request<BacklogItemSummary>(`/api/projects/${projectId}/backlog`, {
        method: 'POST',
        body: JSON.stringify(body),
      }),
    move: (id: string, status: string) =>
      request<BacklogItemSummary>(`/api/backlog/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      }),
  },
  runs: {
    list: (projectId?: string) =>
      request<RunSummary[]>(
        projectId ? `/api/runs?projectId=${projectId}` : '/api/runs',
      ),
    get: (id: string) => request<RunDetail>(`/api/runs/${id}`),
  },
};

// ─── Types (mirrored from @mandalore/shared; kept here to avoid leaking server
// types into bundled client code — revisit once the shared package stabilizes).

export interface ProjectSummary {
  id: string;
  name: string;
  slug: string;
  githubRepo: string | null;
  defaultBranch: string;
  language: string | null;
  activeBacklogCount: number;
}

export interface ProjectDetail extends ProjectSummary {
  vercelProjectId: string | null;
  wikiScope: 'global' | 'dedicated';
  budgetTokensPerRun: number;
  budgetTokensPerBacklogItem: number;
  maxParallelWorkers: number;
  createdAt: string;
}

export interface CreateProjectInput {
  name: string;
  slug: string;
  githubRepo?: string;
  language?: string;
  wikiScope?: 'global' | 'dedicated';
}

export interface BacklogItemSummary {
  id: string;
  projectId: string;
  title: string;
  status: string;
  priority: string;
  labels: string[];
  createdAt: string;
}

export interface CreateBacklogItemInput {
  title: string;
  description: string;
  priority?: 'low' | 'normal' | 'high' | 'urgent';
  labels?: string[];
}

export interface RunSummary {
  id: string;
  projectId: string;
  taskId: string;
  attempt: number;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  model: string;
  tokens: number | null;
}

export interface RunDetail extends RunSummary {
  provider: string;
  transportMode: string;
  toolCallCount: number;
  bashCallCount: number;
  fileWriteCount: number;
  linesChanged: number;
  lastError: string | null;
}
