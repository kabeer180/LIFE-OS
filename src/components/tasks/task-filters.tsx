"use client";

import * as React from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Columns3, List, Search, X } from "lucide-react";
import { Input, Select } from "@/components/ui/field";
import { cn } from "@/lib/utils";

/** Filters for the task list, kept in the URL so views can be bookmarked and shared between tabs. */
export function TaskFilters({ projects, tags }: { projects: { id: string; name: string }[]; tags: string[] }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, start] = React.useTransition();
  const [q, setQ] = React.useState(params.get("q") ?? "");

  const update = React.useCallback(
    (patch: Record<string, string | null>) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v) next.set(k, v);
        else next.delete(k);
      }
      const qs = next.toString();
      start(() => router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false }));
    },
    [params, pathname, router],
  );

  React.useEffect(() => {
    const current = params.get("q") ?? "";
    if (q.trim() === current) return;
    const t = window.setTimeout(() => update({ q: q.trim() || null }), 300);
    return () => window.clearTimeout(t);
  }, [q, params, update]);

  const view = params.get("view") === "board" ? "board" : "list";
  const active = ["status", "project", "tag", "priority", "q"].some((k) => params.get(k));

  return (
    <div className={cn("flex flex-wrap items-center gap-2 transition-opacity", pending && "opacity-70")}>
      <div className="relative min-w-[180px] flex-1 sm:max-w-[260px]">
        <Search aria-hidden className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-4" />
        <Input aria-label="Filter tasks by title" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Filter by title" className="h-9 pl-8" />
      </div>
      {view === "list" && (
        <Select aria-label="Status" value={params.get("status") ?? "open"} onChange={(e) => update({ status: e.target.value === "open" ? null : e.target.value })} className="w-auto">
          <option value="open">Open</option>
          <option value="done">Completed</option>
          <option value="all">All</option>
        </Select>
      )}
      <Select aria-label="Project" value={params.get("project") ?? ""} onChange={(e) => update({ project: e.target.value || null })} className="w-auto max-w-[180px]">
        <option value="">All projects</option>
        <option value="none">No project</option>
        {projects.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name}
          </option>
        ))}
      </Select>
      <Select aria-label="Priority" value={params.get("priority") ?? ""} onChange={(e) => update({ priority: e.target.value || null })} className="w-auto">
        <option value="">Any priority</option>
        <option value="4">Urgent</option>
        <option value="3">High</option>
        <option value="2">Medium</option>
        <option value="1">Low</option>
      </Select>
      {tags.length > 0 && (
        <Select aria-label="Tag" value={params.get("tag") ?? ""} onChange={(e) => update({ tag: e.target.value || null })} className="w-auto max-w-[160px]">
          <option value="">Any tag</option>
          {params.get("tag") && !tags.includes(params.get("tag")!) && <option value={params.get("tag")!}>#{params.get("tag")}</option>}
          {tags.map((t) => (
            <option key={t} value={t}>
              #{t}
            </option>
          ))}
        </Select>
      )}
      {active && (
        <button
          type="button"
          onClick={() => {
            setQ("");
            update({ status: null, project: null, tag: null, priority: null, q: null });
          }}
          className="inline-flex h-9 items-center gap-1 px-2 text-[13px] text-ink-3 hover:text-ink-1"
        >
          <X className="size-3.5" /> Clear
        </button>
      )}
      <div role="group" aria-label="Layout" className="ml-auto inline-flex rounded-[var(--radius-control)] border border-line bg-canvas p-0.5">
        {(
          [
            { key: "list", label: "List", icon: List },
            { key: "board", label: "Board", icon: Columns3 },
          ] as const
        ).map((v) => (
          <button
            key={v.key}
            type="button"
            aria-pressed={view === v.key}
            onClick={() => update({ view: v.key === "list" ? null : v.key, status: null })}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-[5px] px-3 text-sm transition-colors",
              view === v.key ? "bg-surface-3 text-ink-1" : "text-ink-3 hover:text-ink-1",
            )}
          >
            <v.icon className="size-3.5" /> {v.label}
          </button>
        ))}
      </div>
    </div>
  );
}
