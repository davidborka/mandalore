'use client';

import { useEffect, useState } from 'react';
import { FolderKanbanIcon, PlusIcon } from 'lucide-react';
import Link from 'next/link';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useQuery } from '@tanstack/react-query';
import { api } from '@/lib/api';

/**
 * Client-side project switcher. Stores the active project id in localStorage
 * so that refreshes preserve the selection.
 */
export function ProjectSwitcher() {
  const [activeId, setActiveId] = useState<string | null>(null);

  // Restore from localStorage on mount.
  useEffect(() => {
    const saved =
      typeof window === 'undefined'
        ? null
        : window.localStorage.getItem('factory:activeProject');
    if (saved) setActiveId(saved);
  }, []);

  const { data: projects, isPending } = useQuery({
    queryKey: ['projects'],
    queryFn: () => api.projects.list(),
    // Don't hammer the worker — projects change rarely.
    staleTime: 30_000,
  });

  const empty = !isPending && (!projects || projects.length === 0);

  if (empty) {
    return (
      <Link
        href="/projects/new"
        className="flex items-center gap-2 rounded-md border border-dashed px-3 py-2 text-sm text-muted-foreground hover:bg-accent"
      >
        <PlusIcon className="h-4 w-4" />
        Add your first project
      </Link>
    );
  }

  return (
    <Select
      value={activeId ?? undefined}
      onValueChange={(v) => {
        setActiveId(v);
        if (typeof window !== 'undefined') {
          window.localStorage.setItem('factory:activeProject', v);
        }
      }}
    >
      <SelectTrigger className="w-full">
        <FolderKanbanIcon className="mr-2 h-4 w-4 opacity-60" />
        <SelectValue placeholder={isPending ? 'Loading…' : 'Select project'} />
      </SelectTrigger>
      <SelectContent>
        {projects?.map((p) => (
          <SelectItem key={p.id} value={p.id}>
            <div className="flex flex-col">
              <span className="font-medium">{p.name}</span>
              <span className="text-xs text-muted-foreground">
                {p.githubRepo ?? p.slug}
              </span>
            </div>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
