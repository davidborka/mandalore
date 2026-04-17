'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import {
  ActivityIcon,
  BookOpenIcon,
  FolderKanbanIcon,
  HomeIcon,
  KanbanIcon,
  ShieldIcon,
  SparklesIcon,
  WalletIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { ProjectSwitcher } from './project-switcher';
import { ThemeToggle } from './theme-toggle';

const NAV = [
  { href: '/', label: 'Dashboard', icon: HomeIcon },
  { href: '/projects', label: 'Projects', icon: FolderKanbanIcon },
  { href: '/backlog', label: 'Backlog', icon: KanbanIcon },
  { href: '/runs', label: 'Runs', icon: ActivityIcon },
  { href: '/wiki', label: 'Wiki', icon: BookOpenIcon },
  { href: '/skills', label: 'Skills', icon: SparklesIcon },
  { href: '/budget', label: 'Budget', icon: WalletIcon },
  { href: '/security', label: 'Security', icon: ShieldIcon },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();

  return (
    <div className="flex min-h-screen">
      <aside className="flex w-60 shrink-0 flex-col border-r bg-card/50">
        <div className="flex h-14 items-center gap-2 border-b px-4 font-semibold">
          <span className="inline-block h-2 w-2 rounded-full bg-[var(--color-status-running)]" />
          Mandalore
        </div>
        <div className="border-b p-3">
          <ProjectSwitcher />
        </div>
        <nav className="flex flex-1 flex-col gap-0.5 p-2">
          {NAV.map((item) => {
            const active =
              item.href === '/'
                ? pathname === '/'
                : pathname.startsWith(item.href);
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors',
                  'hover:bg-accent hover:text-accent-foreground',
                  active &&
                    'bg-accent text-accent-foreground font-medium',
                )}
              >
                <Icon className="h-4 w-4" />
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="flex items-center justify-between border-t p-3 text-xs text-muted-foreground">
          <span>Local · Max sub</span>
          <ThemeToggle />
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">{children}</main>
    </div>
  );
}
