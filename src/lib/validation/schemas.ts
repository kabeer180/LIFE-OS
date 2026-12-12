import { z } from "zod";
import { isValidTimeZone } from "@/lib/time/zone";
import { normalizeRule } from "@/lib/recurrence";

export const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .optional();

export const optionalDate = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .refine((v) => v == null || /^\d{4}-\d{2}-\d{2}$/.test(v), "Use the date picker format YYYY-MM-DD.");

export const optionalTime = z
  .string()
  .trim()
  .transform((v) => (v === "" ? null : v))
  .nullable()
  .optional()
  .refine((v) => v == null || /^\d{2}:\d{2}(:\d{2})?$/.test(v), "Use a time like 14:30.");

const optionalUuid = z
  .union([z.literal(""), z.uuid()])
  .nullable()
  .optional()
  .transform((v) => (v ? v : null));

const optionalMinutes = (max: number) =>
  z
    .union([z.literal(""), z.coerce.number().int().min(0).max(max)])
    .nullable()
    .optional()
    .transform((v) => (v === "" || v == null ? null : v));

/** Comma- or space-separated tags, lower-cased, without '#', unique, at most 20. */
export const tagsField = z
  .union([z.string(), z.array(z.string())])
  .optional()
  .transform((v) =>
    Array.from(
      new Set(
        (Array.isArray(v) ? v : (v ?? "").split(/[,\s]+/))
          .map((t) => t.trim().toLowerCase().replace(/^#+/, ""))
          .filter(Boolean)
          .map((t) => t.slice(0, 40)),
      ),
    ).slice(0, 20),
  );

/** A recurrence rule from the repeat picker; empty means "does not repeat". */
export const ruleField = z
  .string()
  .trim()
  .max(200)
  .optional()
  .nullable()
  .transform((v, ctx) => {
    if (!v) return null;
    const normalized = normalizeRule(v);
    if (!normalized) {
      ctx.addIssue({ code: "custom", message: "That repeat pattern isn't supported." });
      return z.NEVER;
    }
    return normalized;
  });

export const taskCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Give the task a title.").max(500),
    notes: optionalText(20000),
    priority: z.coerce.number().int().min(1).max(4).default(2),
    status: z.enum(["todo", "in_progress"]).optional(),
    due_date: optionalDate,
    due_time: optionalTime,
    scheduled_date: optionalDate,
    estimate_minutes: z
      .union([z.literal(""), z.coerce.number().int().min(1).max(10080)])
      .nullable()
      .optional()
      .transform((v) => (v === "" || v == null ? null : v)),
    project_id: optionalUuid,
    goal_id: optionalUuid,
    parent_task_id: optionalUuid,
    tags: tagsField,
    recurrence_rule: ruleField,
    /** Minutes before the deadline to send a reminder; empty for none. */
    remind: optionalMinutes(40320),
  })
  .refine((v) => !v.due_time || v.due_date, { message: "Add a due date for the due time.", path: ["due_time"] })
  .refine((v) => !v.recurrence_rule || v.due_date || v.scheduled_date, {
    message: "A repeating task needs a due date or a planned date.",
    path: ["recurrence_rule"],
  })
  .refine((v) => v.remind == null || v.due_date, { message: "Add a due date to get a reminder.", path: ["remind"] });

export type TaskInput = z.infer<typeof taskCreateSchema>;

export const taskUpdateSchema = z.intersection(z.object({ id: z.uuid() }), taskCreateSchema);

export const eventCreateSchema = z
  .object({
    title: z.string().trim().min(1, "Give the event a title.").max(300),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Pick a date."),
    end_date: optionalDate,
    all_day: z
      .union([z.literal("on"), z.literal("true"), z.literal("false"), z.literal(""), z.boolean()])
      .optional()
      .transform((v) => v === true || v === "on" || v === "true"),
    start_time: optionalTime,
    end_time: optionalTime,
    category: z.enum(["class", "exam", "meeting", "focus", "personal", "deadline", "workout", "other"]).default("other"),
    location: optionalText(300),
    description: optionalText(5000),
    recurrence_rule: ruleField,
    remind: optionalMinutes(40320),
    task_id: optionalUuid,
  })
  .superRefine((v, ctx) => {
    if (v.all_day) {
      if (v.end_date && v.end_date < v.date) ctx.addIssue({ code: "custom", message: "The last day can't be before the first.", path: ["end_date"] });
      return;
    }
    if (!v.start_time) ctx.addIssue({ code: "custom", message: "Add a start time or mark it all-day.", path: ["start_time"] });
    if (!v.end_time) ctx.addIssue({ code: "custom", message: "Add an end time.", path: ["end_time"] });
    if (v.start_time && v.end_time && v.end_time.slice(0, 5) <= v.start_time.slice(0, 5)) {
      ctx.addIssue({ code: "custom", message: "End time must be after the start time.", path: ["end_time"] });
    }
  });

export type EventInput = z.infer<typeof eventCreateSchema>;

export const noteCreateSchema = z.object({
  title: z.string().trim().min(1, "Give the note a title.").max(300),
  content: z.string().max(200000).default(""),
  kind: z.enum(["note", "idea", "link", "video", "research", "snippet"]).default("note"),
  url: z
    .union([z.literal(""), z.url({ protocol: /^https?$/, message: "Use a full link starting with http:// or https://." })])
    .nullable()
    .optional()
    .transform((v) => (v ? v : null)),
  tags: z
    .string()
    .optional()
    .transform((v) =>
      Array.from(
        new Set(
          (v ?? "")
            .split(",")
            .map((t) => t.trim().toLowerCase().replace(/^#/, ""))
            .filter(Boolean)
            .map((t) => t.slice(0, 40)),
        ),
      ).slice(0, 30),
    ),
});

export const profileSchema = z
  .object({
    display_name: z.string().trim().min(1, "Tell LifeOS what to call you.").max(80),
    timezone: z.string().refine(isValidTimeZone, "Choose a valid time zone."),
    currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, "Use a 3-letter currency code such as INR, USD or EUR."),
    day_starts_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use a time like 07:00."),
    day_ends_at: z.string().regex(/^\d{2}:\d{2}(:\d{2})?$/, "Use a time like 23:00."),
    week_starts_on: z.coerce.number().int().min(0).max(6).optional(),
  })
  .refine((v) => v.day_ends_at.slice(0, 5) > v.day_starts_at.slice(0, 5), {
    message: "Your day must end after it starts.",
    path: ["day_ends_at"],
  });

export const credentialsSchema = z.object({
  email: z
    .string("Enter a valid email address.")
    .trim()
    .toLowerCase()
    .pipe(z.email("Enter a valid email address.").max(254)),
  password: z.string().min(8, "Use at least 8 characters.").max(128),
});

export const signUpSchema = credentialsSchema.extend({
  display_name: z.string().trim().min(1, "Tell LifeOS what to call you.").max(80),
});

export type FieldErrors = Record<string, string[] | undefined>;

export type ActionState = {
  ok: boolean;
  message?: string;
  fieldErrors?: FieldErrors;
};

export const initialActionState: ActionState = { ok: false };

export function fieldErrorsOf(error: z.ZodError): FieldErrors {
  return z.flattenError(error).fieldErrors as FieldErrors;
}
