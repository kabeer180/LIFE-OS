import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { relativeDayLabel, todayInZone } from "@/lib/time/zone";
import { localDate } from "@/lib/calendar/expand";
import { scheduleHealth } from "@/lib/goals/progress";
import { AREA_LABELS } from "@/lib/validation/planning";
import { cn, pluralize } from "@/lib/utils";
import { EmptyState, Panel, Skeleton } from "@/components/ui/misc";
import { PageHeader } from "@/components/common/page-header";
import { HealthBadge, ProgressBar, healthTone } from "@/components/common/progress-bar";
import { ProjectDialog } from "@/components/projects/project-form";
import { projectProgress } from "@/server/queries/projects";

export const metadata: Metadata = { title: "Projects" };

export default function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  return (
    <div className="mx-auto flex max-w-[1080px] flex-col gap-6 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <Suspense fallback={<Skeleton className="h-[480px]" />}>
        <Projects searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const GROUPS = [
  { key: "active", title: "Active", statuses: ["active"] },
  { key: "planning", title: "Planning", statuses: ["planning"] },
  { key: "paused", title: "Paused", statuses: ["paused"] },
  { key: "completed", title: "Completed", statuses: ["completed"] },
  { key: "archived", title: "Archived", statuses: ["archived"] },
] as const;

async function Projects({ searchParams }: { searchParams: PageProps<"/projects">["searchParams"] }) {
  const params = await searchParams;
  const showArchived = params.show === "archived";
  const viewer = await getOnboardedViewer();
  const supabase = await createClient();
  const today = todayInZone(viewer.timeZone);

  const [projectsRes, goalsRes] = await Promise.all([
    supabase
      .from("projects")
      .select("id, name, description, status, area, color, repo_url, live_url, start_date, target_date, created_at, goal:goals(id, title)")
      .order("position"),
    supabase.from("goals").select("id, title").in("status", ["active", "paused"]).order("title"),
  ]);
  if (projectsRes.error) throw new Error(`Couldn't load projects: ${projectsRes.error.message}`);
  const projects = projectsRes.data ?? [];
  const progress = await projectProgress(
    supabase,
    projects.map((p) => p.id),
  );

  const archivedCount = projects.filter((p) => p.status === "archived").length;
  const visible = projects.filter((p) => showArchived || p.status !== "archived");

  return (
    <>
      <PageHeader
        title="Projects"
        description="Bigger pieces of work with milestones and tasks. Progress comes from milestones you reach, or from tasks you finish when a project has no milestones."
        actions={<ProjectDialog goals={goalsRes.data ?? []} />}
      />

      {projects.length === 0 ? (
        <Panel className="px-5">
          <EmptyState
            title="No projects yet"
            body="Create one for anything that takes more than a few sessions: a course, an app, a job search. Then add milestones and tasks to it."
          />
        </Panel>
      ) : (
        GROUPS.filter((g) => showArchived || g.key !== "archived").map((group) => {
          const items = visible.filter((p) => (group.statuses as readonly string[]).includes(p.status));
          if (items.length === 0) return null;
          return (
            <section key={group.key} aria-labelledby={`group-${group.key}`} className="flex flex-col gap-3">
              <h2 id={`group-${group.key}`} className="text-[13px] font-medium text-ink-3">
                {group.title} <span className="font-numeric text-ink-4">{items.length}</span>
              </h2>
              <ul className="grid gap-3 md:grid-cols-2">
                {items.map((p) => {
                  const stats = progress.get(p.id)!;
                  const health = scheduleHealth(
                    { start_date: p.start_date, target_date: p.target_date, created_on: localDate(Date.parse(p.created_at), viewer.timeZone) },
                    stats.value,
                    today,
                    p.status === "completed",
                  );
                  const goal = p.goal as { id: string; title: string } | null;
                  return (
                    <li key={p.id}>
                      <Panel className="flex h-full flex-col gap-3 p-4 transition-colors hover:border-ink-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2">
                            <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: p.color ?? "var(--color-ink-4)" }} />
                            <Link href={`/projects/${p.id}`} className="truncate text-[15px] font-semibold text-ink-1 hover:underline">
                              {p.name}
                            </Link>
                          </div>
                          <HealthBadge health={health} />
                        </div>
                        {p.description && <p className="line-clamp-2 text-[13px] leading-relaxed text-ink-3">{p.description}</p>}
                        <div className="mt-auto flex flex-col gap-2">
                          <ProgressBar value={stats.value} expected={health.expected} tone={healthTone(health)} label={`${p.name} progress`} />
                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-ink-3">
                            <span className="font-numeric text-ink-2">{stats.value == null ? "Not started" : `${Math.round(stats.value * 100)}%`}</span>
                            <span>{stats.basis}</span>
                            <span>{pluralize(stats.openTasks, "open task")}</span>
                            {p.target_date && (
                              <span className={cn(health.status === "overdue" && "text-signal")}>Target {relativeDayLabel(p.target_date, today).toLowerCase()}</span>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 text-[12px] text-ink-4">
                            <span>{AREA_LABELS[p.area as keyof typeof AREA_LABELS] ?? p.area}</span>
                            {goal && (
                              <Link href={`/goals/${goal.id}`} className="truncate hover:text-ink-2">
                                Goal: {goal.title}
                              </Link>
                            )}
                            {p.live_url && (
                              <a href={p.live_url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-ink-2">
                                Live <ExternalLink className="size-3" />
                              </a>
                            )}
                          </div>
                        </div>
                      </Panel>
                    </li>
                  );
                })}
              </ul>
            </section>
          );
        })
      )}

      {archivedCount > 0 && (
        <Link href={showArchived ? "/projects" : "/projects?show=archived"} className="w-fit text-[13px] text-ink-3 hover:text-ink-1">
          {showArchived ? "Hide archived projects" : `Show ${pluralize(archivedCount, "archived project")}`}
        </Link>
      )}
    </>
  );
}
