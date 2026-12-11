import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ALL_MODULES } from "@/lib/navigation";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/common/page-header";
import { Skeleton } from "@/components/ui/misc";

const PLANNED = ALL_MODULES.filter((m) => m.status === "planned");

export function generateStaticParams() {
  return PLANNED.map((m) => ({ module: m.key }));
}

function findPlanned(key: string) {
  return PLANNED.find((m) => m.key === key);
}

export async function generateMetadata({ params }: PageProps<"/[module]">): Promise<Metadata> {
  const m = findPlanned((await params).module);
  return { title: m?.label ?? "Not found" };
}

/**
 * Modules on the roadmap. The page states plainly what is not built yet and
 * which tables are already in place. It has no buttons that pretend to work.
 */
export default function PlannedModulePage({ params }: PageProps<"/[module]">) {
  return (
    <Suspense fallback={<Skeleton className="mx-auto mt-8 h-96 max-w-[760px]" />}>
      <PlannedModule params={params} />
    </Suspense>
  );
}

async function PlannedModule({ params }: { params: PageProps<"/[module]">["params"] }) {
  const m = findPlanned((await params).module);
  if (!m) notFound();
  const Icon = m.icon;

  return (
    <div className="mx-auto flex max-w-[760px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-10">
      <PageHeader title={m.label} description={m.summary} />

      <div className="flex items-start gap-4 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-5">
        <span className="grid size-10 shrink-0 place-items-center rounded-[var(--radius-control)] bg-surface-2 text-brass">
          <Icon className="size-5" aria-hidden />
        </span>
        <div className="space-y-1.5">
          <p className="text-[15px] font-medium text-ink-1">Arrives in phase {m.phase}</p>
          <p className="max-w-[60ch] text-sm leading-relaxed text-ink-3">
            This module is not built yet, so there is nothing to show or edit here. Its database tables already exist with
            row-level security, so data you add later will live alongside your tasks, events and notes.
          </p>
        </div>
      </div>

      {m.capabilities && (
        <section aria-labelledby="planned-capabilities" className="space-y-3">
          <h3 id="planned-capabilities" className="text-[15px] font-semibold">
            What it will do
          </h3>
          <ul className="space-y-2">
            {m.capabilities.map((c) => (
              <li key={c} className="flex gap-3 text-sm leading-relaxed text-ink-2">
                <span aria-hidden className="mt-2 h-px w-3 shrink-0 bg-ink-4" />
                {c}
              </li>
            ))}
          </ul>
        </section>
      )}

      {m.tables && (
        <section aria-labelledby="planned-tables" className="space-y-3">
          <h3 id="planned-tables" className="text-[15px] font-semibold">
            Tables already in your database
          </h3>
          <ul className="flex flex-wrap gap-1.5">
            {m.tables.map((t) => (
              <li key={t} className="rounded-full border border-line px-2.5 py-0.5 text-[13px] text-ink-3">
                {t}
              </li>
            ))}
          </ul>
        </section>
      )}

      <div>
        <Button asChild variant="secondary">
          <Link href="/home">Back to Home</Link>
        </Button>
      </div>
    </div>
  );
}
