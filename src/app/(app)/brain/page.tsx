import { Suspense } from "react";
import type { Metadata } from "next";
import { Search } from "lucide-react";
import { getOnboardedViewer } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, Skeleton } from "@/components/ui/misc";
import { Input } from "@/components/ui/field";
import { PageHeader } from "@/components/common/page-header";
import { DeleteButton } from "@/components/common/delete-button";
import { CaptureButton } from "@/components/home/capture-button";
import { pluralize } from "@/lib/utils";

export const metadata: Metadata = { title: "Second brain" };

export default function BrainPage({ searchParams }: PageProps<"/brain">) {
  return (
    <div className="mx-auto flex max-w-[960px] flex-col gap-8 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
      <PageHeader
        title="Second brain"
        description="Notes, ideas, links and research, searchable by title, content and tags. Collections, file uploads, summaries and semantic search arrive in phase 4."
        actions={<CaptureButton kind="note" label="New note" variant="primary" size="md" />}
      />
      <Suspense fallback={<Skeleton className="h-96" />}>
        <Vault searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Vault({ searchParams }: { searchParams: PageProps<"/brain">["searchParams"] }) {
  await getOnboardedViewer();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 200) : "";
  const supabase = await createClient();

  let query = supabase
    .from("notes")
    .select("id, title, kind, content, url, tags, updated_at")
    .is("archived_at", null)
    .order("updated_at", { ascending: false })
    .limit(100);
  if (q) query = query.textSearch("search", q, { type: "websearch", config: "english" });

  const { data, error } = await query;
  if (error) throw new Error(error.message);

  return (
    <div className="flex flex-col gap-6">
      <form role="search" action="/brain" className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-ink-3" />
        <label htmlFor="vault-search" className="sr-only">
          Search your notes
        </label>
        <Input id="vault-search" name="q" defaultValue={q} placeholder="Search titles, content and tags" className="h-10 pl-9" />
      </form>

      {q && (
        <p className="text-sm text-ink-3">
          {pluralize(data.length, "result")} for “{q}”
        </p>
      )}

      {data.length === 0 ? (
        q ? (
          <EmptyState title="No notes match that search." body="Full-text search matches whole words in titles, content and tags. Try a broader term." />
        ) : (
          <EmptyState
            title="Your vault is empty."
            body="Capture notes, ideas and links as you learn. Everything you save here becomes searchable, and in phase 3 Jarvis can answer questions from it with references."
            action={<CaptureButton kind="note" label="Save your first note" />}
          />
        )
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {data.map((n) => (
            <li key={n.id} className="flex flex-col gap-2 rounded-[var(--radius-panel)] border border-line bg-surface-1 p-4">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="text-[12px] capitalize text-iris">{n.kind}</p>
                  <h3 className="mt-0.5 text-[15px] font-medium leading-snug text-ink-1">{n.title}</h3>
                </div>
                <DeleteButton kind="note" id={n.id} title={n.title} />
              </div>
              {n.content && <p className="line-clamp-4 whitespace-pre-line text-sm leading-relaxed text-ink-2">{n.content}</p>}
              {n.url && (
                <a href={n.url} target="_blank" rel="noopener noreferrer" className="truncate text-[13px] text-sky hover:underline">
                  {n.url}
                </a>
              )}
              {n.tags.length > 0 && (
                <ul className="mt-auto flex flex-wrap gap-1.5 pt-1">
                  {n.tags.map((t) => (
                    <li key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-[12px] text-ink-3">
                      #{t}
                    </li>
                  ))}
                </ul>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
