import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ActivityIcon, BookOpenIcon, KanbanIcon, ShieldIcon } from 'lucide-react';

/**
 * Factory dashboard landing page.
 *
 * This is intentionally static for Phase 0; the real project switcher,
 * live-run feed, and budget counters will plug in as the worker API lights up.
 */
export default function DashboardPage() {
  return (
    <div className="flex flex-col gap-6 p-6 md:p-10">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Mandalore</h1>
        <p className="text-muted-foreground">
          Local autonomous coding factory. Multi-project, strict gates, LLM wiki,
          Claude Max subscription transport.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        <DashCard
          title="Backlog"
          description="Per-project Kanban, spec/plan review, approvals."
          href="/backlog"
          icon={<KanbanIcon className="h-5 w-5" />}
        />
        <DashCard
          title="Runs"
          description="Live autonomous runs, gates, worktree diffs, cost."
          href="/runs"
          icon={<ActivityIcon className="h-5 w-5" />}
        />
        <DashCard
          title="Wiki"
          description="LLM-maintained knowledge base. ADRs, features, research."
          href="/wiki"
          icon={<BookOpenIcon className="h-5 w-5" />}
        />
        <DashCard
          title="Security"
          description="Audit log, secret references, blocked actions."
          href="/security"
          icon={<ShieldIcon className="h-5 w-5" />}
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Getting started</CardTitle>
          <CardDescription>
            First-time setup checklist. Run these once before the factory can do
            autonomous work.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          <ol className="list-decimal space-y-1 pl-5">
            <li>
              Run <code className="rounded bg-muted px-1">pnpm setup</code> — starts
              Docker, LiteLLM, pulls Ollama models, migrates the DB.
            </li>
            <li>
              Sign into Claude Code CLI:{' '}
              <code className="rounded bg-muted px-1">claude auth login</code>{' '}
              with your Max subscription.
            </li>
            <li>
              Register your first project at <Link className="underline" href="/projects/new">/projects/new</Link>.
            </li>
            <li>
              Add a backlog item and watch the factory pick it up.
            </li>
          </ol>
        </CardContent>
      </Card>
    </div>
  );
}

function DashCard({
  title,
  description,
  href,
  icon,
}: {
  title: string;
  description: string;
  href: string;
  icon: React.ReactNode;
}) {
  return (
    <Card className="flex flex-col justify-between">
      <CardHeader className="flex flex-row items-center gap-2 space-y-0 pb-2">
        {icon}
        <CardTitle className="text-base">{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="text-sm text-muted-foreground">{description}</p>
        <Button asChild size="sm" variant="outline">
          <Link href={href}>Open</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
