import { z } from "zod";
import { optionalDate, optionalText, optionalTime } from "./schemas";

const AREAS = ["education", "career", "programming", "fitness", "finance", "personal", "projects", "other"] as const;
export const AREA_LABELS: Record<(typeof AREAS)[number], string> = {
  education: "Education",
  career: "Career",
  programming: "Programming",
  fitness: "Fitness",
  finance: "Finance",
  personal: "Personal",
  projects: "Projects",
  other: "Other",
};
export { AREAS };

const optionalUuid = z
  .union([z.literal(""), z.uuid()])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

const optionalUrl = z
  .union([z.literal(""), z.url({ protocol: /^https?$/, message: "Use a full link starting with http:// or https://." }).max(500)])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

const optionalNumber = z
  .union([z.literal(""), z.coerce.number().finite().min(-1e12).max(1e12)])
  .nullable()
  .optional()
  .transform((v) => (v === "" || v == null ? null : v));

const color = z
  .union([z.literal(""), z.string().regex(/^#[0-9a-fA-F]{6}$/, "Pick a colour.")])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

const datesInOrder = (v: { start_date?: string | null; target_date?: string | null }) =>
  !v.start_date || !v.target_date || v.target_date >= v.start_date;

export const projectSchema = z
  .object({
    name: z.string().trim().min(1, "Give the project a name.").max(200),
    description: optionalText(5000),
    status: z.enum(["planning", "active", "paused", "completed", "archived"]).default("active"),
    area: z.enum(AREAS).default("personal"),
    goal_id: optionalUuid,
    color,
    repo_url: optionalUrl,
    live_url: optionalUrl,
    start_date: optionalDate,
    target_date: optionalDate,
  })
  .refine(datesInOrder, { message: "The target date must be on or after the start date.", path: ["target_date"] });

export const goalSchema = z
  .object({
    title: z.string().trim().min(1, "Give the goal a title.").max(200),
    description: optionalText(5000),
    why: optionalText(2000),
    category: z.enum(AREAS).default("personal"),
    horizon: z.enum(["short", "medium", "long"]).default("medium"),
    status: z.enum(["active", "paused", "completed", "abandoned"]).default("active"),
    progress_mode: z.enum(["milestones", "tasks", "metric", "manual"]).default("milestones"),
    metric_unit: optionalText(32),
    metric_start: optionalNumber,
    metric_target: optionalNumber,
    metric_current: optionalNumber,
    manual_progress: z
      .union([z.literal(""), z.coerce.number().int().min(0).max(100)])
      .nullable()
      .optional()
      .transform((v) => (v === "" || v == null ? null : v)),
    parent_goal_id: optionalUuid,
    start_date: optionalDate,
    target_date: optionalDate,
  })
  .refine(datesInOrder, { message: "The target date must be on or after the start date.", path: ["target_date"] })
  .refine((v) => v.progress_mode !== "metric" || v.metric_target != null, {
    message: "Set the number you're aiming for.",
    path: ["metric_target"],
  });

export const milestoneSchema = z
  .object({
    title: z.string().trim().min(1, "Name the milestone.").max(200),
    due_date: optionalDate,
    goal_id: optionalUuid,
    project_id: optionalUuid,
  })
  .refine((v) => v.goal_id || v.project_id, { message: "A milestone belongs to a goal or a project." });

export const checkinSchema = z
  .object({
    goal_id: z.uuid(),
    value: optionalNumber,
    progress: z
      .union([z.literal(""), z.coerce.number().int().min(0).max(100)])
      .nullable()
      .optional()
      .transform((v) => (v === "" || v == null ? null : v)),
    note: optionalText(1000),
  })
  .refine((v) => v.value != null || v.progress != null || v.note, { message: "Enter a value or a note.", path: ["value"] });

export const habitSchema = z.object({
  name: z.string().trim().min(1, "Name the habit.").max(120),
  description: optionalText(2000),
  cadence: z.enum(["daily", "weekly"]).default("daily"),
  target_count: z.coerce.number().int().min(1, "At least once.").max(50).default(1),
  weekdays: z
    .union([z.string(), z.array(z.string())])
    .optional()
    .transform((v) =>
      Array.from(
        new Set(
          (Array.isArray(v) ? v : (v ?? "").split(","))
            .map((d) => d.trim())
            .filter((d) => /^[0-6]$/.test(d))
            .map(Number),
        ),
      ).sort(),
    ),
  goal_id: optionalUuid,
  color,
  reminder_time: optionalTime,
});

const taskIdList = z.array(z.uuid()).max(5);

export const planSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  top_task_ids: taskIdList,
  intention: z
    .string()
    .trim()
    .max(300)
    .optional()
    .transform((v) => (v ? v : null)),
});

export const shutdownSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  wins: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
  reflection: z.string().trim().max(2000).optional().transform((v) => (v ? v : null)),
  energy: z.number().int().min(1).max(5).nullable(),
  mood: z.number().int().min(1).max(5).nullable(),
  moves: z
    .array(
      z.object({
        id: z.uuid(),
        action: z.enum(["tomorrow", "unplan", "keep"]),
      }),
    )
    .max(200),
});

export const weeklyReviewSchema = z.object({
  week_start: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  went_well: optionalText(3000),
  to_improve: optionalText(3000),
  next_focus: optionalText(1000),
});

export const passwordSchema = z
  .object({
    password: z.string().min(8, "Use at least 8 characters.").max(128),
    confirm: z.string(),
  })
  .refine((v) => v.password === v.confirm, { message: "The passwords don't match.", path: ["confirm"] });

export const emailSchema = z.object({
  email: z
    .string("Enter a valid email address.")
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.").max(254)),
});
