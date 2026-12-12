"use client";

import * as React from "react";
import { useActionState } from "react";
import { Pencil, Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTrigger } from "@/components/ui/dialog";
import { Field, Input, Select, Textarea } from "@/components/ui/field";
import { keepValuesOnSubmit } from "@/lib/hooks/keep-values-on-submit";
import { initialActionState } from "@/lib/validation/schemas";
import { AREA_LABELS, AREAS } from "@/lib/validation/planning";
import { cn } from "@/lib/utils";
import { createProject, updateProject } from "@/server/actions/projects";
import { ColorPicker } from "@/components/forms/color-picker";

export type ProjectValues = {
  id: string;
  name: string;
  description: string | null;
  status: string;
  area: string;
  goal_id: string | null;
  color: string | null;
  repo_url: string | null;
  live_url: string | null;
  start_date: string | null;
  target_date: string | null;
};

/** Create or edit a project in a dialog. */
export function ProjectDialog({ project, goals }: { project?: ProjectValues; goals: { id: string; title: string }[] }) {
  const [open, setOpen] = React.useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {project ? (
          <Button variant="secondary" size="sm">
            <Pencil /> Edit
          </Button>
        ) : (
          <Button variant="primary">
            <Plus /> New project
          </Button>
        )}
      </DialogTrigger>
      <DialogContent title={project ? "Edit project" : "New project"} className="max-w-xl">
        <ProjectForm project={project} goals={goals} onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm({ project, goals, onDone }: { project?: ProjectValues; goals: { id: string; title: string }[]; onDone: () => void }) {
  const [state, formAction, pending] = useActionState(project ? updateProject : createProject, initialActionState);
  const e = state.fieldErrors ?? {};
  React.useEffect(() => {
    if (state.ok) {
      if (state.message) toast.success(state.message);
      onDone();
    }
  }, [state, onDone]);

  return (
    <form action={formAction} onSubmit={keepValuesOnSubmit(formAction)} className="grid max-h-[70vh] gap-4 overflow-y-auto px-5 pb-5 pt-4" noValidate>
      {project && <input type="hidden" name="id" value={project.id} />}
      <Field label="Name" htmlFor="project-name" errors={e.name}>
        <Input id="project-name" name="name" defaultValue={project?.name} required autoFocus aria-invalid={!!e.name} placeholder="e.g. Portfolio website" />
      </Field>
      <Field label="Description" htmlFor="project-description" errors={e.description}>
        <Textarea id="project-description" name="description" defaultValue={project?.description ?? ""} rows={3} className="min-h-20" />
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Status" htmlFor="project-status" errors={e.status}>
          <Select id="project-status" name="status" defaultValue={project?.status ?? "active"}>
            <option value="planning">Planning</option>
            <option value="active">Active</option>
            <option value="paused">Paused</option>
            <option value="completed">Completed</option>
            <option value="archived">Archived</option>
          </Select>
        </Field>
        <Field label="Area" htmlFor="project-area" errors={e.area}>
          <Select id="project-area" name="area" defaultValue={project?.area ?? "personal"}>
            {AREAS.map((a) => (
              <option key={a} value={a}>
                {AREA_LABELS[a]}
              </option>
            ))}
          </Select>
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Start date" htmlFor="project-start" errors={e.start_date}>
          <Input id="project-start" name="start_date" type="date" defaultValue={project?.start_date ?? ""} />
        </Field>
        <Field label="Target date" htmlFor="project-target" errors={e.target_date}>
          <Input id="project-target" name="target_date" type="date" defaultValue={project?.target_date ?? ""} aria-invalid={!!e.target_date} />
        </Field>
      </div>
      <Field label="Serves goal" htmlFor="project-goal" errors={e.goal_id}>
        <Select id="project-goal" name="goal_id" defaultValue={project?.goal_id ?? ""}>
          <option value="">No goal</option>
          {goals.map((g) => (
            <option key={g.id} value={g.id}>
              {g.title}
            </option>
          ))}
        </Select>
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Repository link" htmlFor="project-repo" errors={e.repo_url}>
          <Input id="project-repo" name="repo_url" type="url" defaultValue={project?.repo_url ?? ""} placeholder="https://github.com/…" aria-invalid={!!e.repo_url} />
        </Field>
        <Field label="Live link" htmlFor="project-live" errors={e.live_url}>
          <Input id="project-live" name="live_url" type="url" defaultValue={project?.live_url ?? ""} placeholder="https://" aria-invalid={!!e.live_url} />
        </Field>
      </div>
      <ColorPicker defaultValue={project?.color} />
      <div className="flex items-center justify-between gap-3 pt-1">
        <p role="status" className={cn("text-[13px]", state.message && !state.ok ? "text-signal" : "text-transparent")}>
          {state.message && !state.ok ? state.message : "."}
        </p>
        <Button type="submit" variant="primary" disabled={pending}>
          {pending ? "Saving…" : project ? "Save" : "Create project"}
        </Button>
      </div>
    </form>
  );
}
