/**
 * One-line task capture: "Gym tomorrow 7am p1 #health every mon wed fri ~45m +Fitness".
 *
 * Deterministic rules, no AI. Every recognised piece is returned as a token so
 * the interface can show what was understood and let the user switch any piece
 * off (its key goes in `ignore`), which keeps that text in the title instead.
 */

import { addDays, weekdayOf } from "@/lib/time/zone";
import { formatRule, type Recurrence } from "@/lib/recurrence";

export type TokenKind = "date" | "time" | "priority" | "tag" | "project" | "recurrence" | "estimate";

export type CaptureToken = { kind: TokenKind; text: string; label: string; key: string };

export type ParsedTask = {
  title: string;
  due_date: string | null;
  due_time: string | null;
  priority: number | null;
  tags: string[];
  project: { id: string; name: string } | null;
  recurrence: string | null;
  estimate_minutes: number | null;
  tokens: CaptureToken[];
};

type Options = {
  today: string;
  projects?: readonly { id: string; name: string }[];
  ignore?: ReadonlySet<string>;
};

const DAY_WORDS: [RegExp, number][] = [
  [/^sun(day)?$/, 0],
  [/^mon(day)?$/, 1],
  [/^tue(s|sday)?$/, 2],
  [/^wed(nesday)?$/, 3],
  [/^thu(r|rs|rsday)?$/, 4],
  [/^fri(day)?$/, 5],
  [/^sat(urday)?$/, 6],
];
const DAY = "(?:sunday|sun|monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat)";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const MONTH = "(?:january|jan|february|feb|march|mar|april|apr|may|june|jun|july|jul|august|aug|september|sept|sep|october|oct|november|nov|december|dec)";
const PREP = "(?<prep>(?:on|by|due|before)\\s+)?";
/** Start and end of a standalone word: no letters, digits or marker symbols touching it. */
const S = "(?<![\\p{L}\\p{N}#+~!@])";
const E = "(?![\\p{L}\\p{N}])";

const PRIORITY_LABEL: Record<number, string> = { 4: "Urgent", 3: "High priority", 2: "Medium priority", 1: "Low priority" };
const WEEKDAY_LABEL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

function dayIndex(word: string) {
  const w = word.toLowerCase();
  return DAY_WORDS.find(([re]) => re.test(w))?.[1] ?? -1;
}

function monthIndex(word: string) {
  return MONTHS.indexOf(word.toLowerCase().slice(0, 3));
}

const pad = (n: number) => String(n).padStart(2, "0");

/** Next date on or after `from` that falls on `weekday`. */
function onOrAfter(from: string, weekday: number) {
  return addDays(from, (weekday - weekdayOf(from) + 7) % 7);
}

function validDate(y: number, m: number, d: number) {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d ? `${y}-${pad(m)}-${pad(d)}` : null;
}

function monthDay(today: string, month: number, day: number, year?: number) {
  if (year !== undefined) return validDate(year, month + 1, day);
  const y = Number(today.slice(0, 4));
  const thisYear = validDate(y, month + 1, day);
  if (thisYear && thisYear >= today) return thisYear;
  return validDate(y + 1, month + 1, day);
}

function monthsLater(today: string, months: number) {
  const [y, m, d] = today.split("-").map(Number);
  const total = y * 12 + (m - 1) + months;
  const year = Math.floor(total / 12);
  const month = (total % 12) + 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return `${year}-${pad(month)}-${pad(Math.min(d, last))}`;
}

type Matcher = {
  kind: TokenKind;
  re: RegExp;
  /** Returns null when the match should not be treated as a token after all. */
  read: (m: RegExpExecArray, ctx: Options) => { label: string; value: unknown } | null;
};

function to24h(hour: number, minute: number, meridiem?: string) {
  if (minute > 59) return null;
  if (meridiem) {
    if (hour < 1 || hour > 12) return null;
    const h = (hour % 12) + (meridiem.toLowerCase() === "pm" ? 12 : 0);
    return `${pad(h)}:${pad(minute)}`;
  }
  if (hour > 23) return null;
  return `${pad(hour)}:${pad(minute)}`;
}

function buildMatchers(): Matcher[] {
  return [
  {
    kind: "recurrence",
    re: new RegExp(
      `${S}(?:every\\s+(?:other\\s+)?(?:day|weekday|weekend|week|month|year)|every\\s+\\d{1,3}\\s+(?:days?|weeks?|months?|years?)|every\\s+${DAY}(?:\\s*(?:,|and|&)?\\s*${DAY})*|daily|weekly|monthly|yearly|annually|weekdays)(?:\\s+after\\s+(?:completion|completing|done|finishing))?${E}`,
      "iu",
    ),
    read: (m) => {
      const text = m[0].toLowerCase().replace(/\s+/g, " ");
      const fromCompletion = / after /.test(text);
      const body = text.replace(/ after .*$/, "");
      let r: Recurrence | null = null;
      const base = { interval: 1, byDay: [] as number[], fromCompletion, until: null };
      const n = /every (\d{1,3}) (day|week|month|year)/.exec(body);
      if (n) {
        const interval = Number(n[1]);
        if (interval < 1 || interval > 365) return null;
        const freq = ({ day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" } as const)[n[2] as "day"];
        r = { ...base, freq, interval };
      } else if (/every other (day|week|month|year)/.test(body)) {
        const unit = /every other (\w+)/.exec(body)![1];
        if (unit === "weekday" || unit === "weekend") return null;
        r = { ...base, freq: ({ day: "DAILY", week: "WEEKLY", month: "MONTHLY", year: "YEARLY" } as const)[unit as "day"], interval: 2 };
      } else if (/^(every day|daily)$/.test(body)) r = { ...base, freq: "DAILY" };
      else if (/^(every weekday|weekdays)$/.test(body)) r = { ...base, freq: "WEEKLY", byDay: [1, 2, 3, 4, 5], fromCompletion: false };
      else if (/^every weekend$/.test(body)) r = { ...base, freq: "WEEKLY", byDay: [6, 0], fromCompletion: false };
      else if (/^(every week|weekly)$/.test(body)) r = { ...base, freq: "WEEKLY" };
      else if (/^(every month|monthly)$/.test(body)) r = { ...base, freq: "MONTHLY" };
      else if (/^(every year|yearly|annually)$/.test(body)) r = { ...base, freq: "YEARLY" };
      else if (body.startsWith("every ")) {
        const days = [...body.slice(6).matchAll(new RegExp(DAY, "giu"))].map((d) => dayIndex(d[0])).filter((d) => d >= 0);
        if (!days.length) return null;
        r = { ...base, freq: "WEEKLY", byDay: [...new Set(days)], fromCompletion: false };
      }
      if (!r) return null;
      return { label: m[0].trim().replace(/^\w/, (c) => c.toUpperCase()), value: r };
    },
  },
  {
    kind: "date",
    re: new RegExp(
      `${S}${PREP}(?:(?<iso>\\d{4}-\\d{2}-\\d{2})|(?<rel>today|tonight|tomorrow|tmrw|tmr|day after tomorrow|this weekend|next week|next month)|in\\s+(?<n>\\d{1,3}|a|an|one|two|three)\\s+(?<unit>days?|weeks?|months?)|(?<which>next\\s+|this\\s+)?(?<day>${DAY})|(?<d1>\\d{1,2})(?:st|nd|rd|th)?\\s+(?<m1>${MONTH})(?:\\s+(?<y1>\\d{4}))?|(?<m2>${MONTH})\\s+(?<d2>\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s+(?<y2>\\d{4}))?)${E}`,
      "iu",
    ),
    read: (m, { today }) => {
      const g = m.groups ?? {};
      let date: string | null = null;
      if (g.iso) {
        const [y, mo, d] = g.iso.split("-").map(Number);
        date = validDate(y, mo, d);
      } else if (g.rel) {
        const rel = g.rel.toLowerCase();
        date =
          rel === "today" || rel === "tonight"
            ? today
            : rel === "tomorrow" || rel === "tmrw" || rel === "tmr"
              ? addDays(today, 1)
              : rel === "day after tomorrow"
                ? addDays(today, 2)
                : rel === "this weekend"
                  ? onOrAfter(today, 6)
                  : rel === "next week"
                    ? onOrAfter(addDays(today, 1), 1)
                    : monthsLater(`${today.slice(0, 8)}01`, 1);
      } else if (g.unit) {
        const words: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3 };
        const n = words[g.n.toLowerCase()] ?? Number(g.n);
        const unit = g.unit.toLowerCase();
        date = unit.startsWith("day") ? addDays(today, n) : unit.startsWith("week") ? addDays(today, n * 7) : monthsLater(today, n);
      } else if (g.day) {
        const wd = dayIndex(g.day);
        if (wd < 0) return null;
        // Abbreviations alone ("sat", "sun") are too often ordinary words; they need "on", "by" or "next".
        if (!/day$/i.test(g.day) && !g.prep && !g.which) return null;
        date = g.which?.trim().toLowerCase() === "next" ? onOrAfter(addDays(today, 1), wd) : onOrAfter(today, wd);
      } else if (g.m1 || g.m2) {
        const month = monthIndex(g.m1 ?? g.m2);
        const day = Number(g.d1 ?? g.d2);
        const year = g.y1 ?? g.y2;
        date = monthDay(today, month, day, year ? Number(year) : undefined);
      }
      if (!date) return null;
      return { label: dateLabel(date, today), value: { date, tonight: g.rel?.toLowerCase() === "tonight" } };
    },
  },
  {
    kind: "time",
    re: new RegExp(
      `${S}(?:at\\s+|@\\s*)?(?:(?<h1>\\d{1,2}):(?<mi>\\d{2})\\s*(?<ap1>am|pm)?|(?<h4>\\d{1,2})\\.(?<mi4>\\d{2})\\s*(?<ap4>am|pm)|(?<h2>\\d{1,2})\\s*(?<ap2>am|pm)|(?<noon>noon|midday))${E}|${S}at\\s+(?<h3>\\d{1,2})(?=\\s*$|\\s*[,;!?)]|\\s+(?:on|today|tomorrow|tonight|every|next|this|in|by|p[1-4])${E}|\\s+[#+~!])`,
      "iu",
    ),
    read: (m) => {
      const g = m.groups ?? {};
      let time: string | null = null;
      if (g.noon) time = "12:00";
      else if (g.h1) time = to24h(Number(g.h1), Number(g.mi), g.ap1);
      else if (g.h4) time = to24h(Number(g.h4), Number(g.mi4), g.ap4);
      else if (g.h2) time = to24h(Number(g.h2), 0, g.ap2);
      else if (g.h3) time = to24h(Number(g.h3), 0);
      if (!time) return null;
      return { label: `at ${time}`, value: time };
    },
  },
  {
    kind: "priority",
    re: new RegExp(`${S}(?:p(?<p>[1-4])|!(?<b>urgent|high|medium|med|low|[1-4]))${E}`, "iu"),
    read: (m) => {
      const g = m.groups ?? {};
      const raw = (g.p ?? g.b).toLowerCase();
      const map: Record<string, number> = { "1": 4, "2": 3, "3": 2, "4": 1, urgent: 4, high: 3, medium: 2, med: 2, low: 1 };
      const priority = map[raw];
      return priority ? { label: PRIORITY_LABEL[priority], value: priority } : null;
    },
  },
  {
    kind: "estimate",
    re: new RegExp(
      `~\\s?(?:(?<h>\\d{1,2})\\s?h(?:rs?|ours?)?\\s?(?<hm>\\d{1,2})\\s?m(?:in(?:s|utes)?)?|(?<n>\\d{1,3}(?:\\.\\d{1,2})?)\\s?(?<u>hours?|hrs?|h|minutes?|mins?|m))${E}`,
      "iu",
    ),
    read: (m) => {
      const g = m.groups ?? {};
      let minutes: number;
      if (g.h) minutes = Number(g.h) * 60 + Number(g.hm);
      else minutes = g.u.toLowerCase().startsWith("h") ? Math.round(Number(g.n) * 60) : Math.round(Number(g.n));
      if (!Number.isFinite(minutes) || minutes < 1 || minutes > 10080) return null;
      return { label: minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${minutes % 60} min` : ""}`, value: minutes };
    },
  },
  {
    kind: "project",
    re: new RegExp("(?<![\\p{L}\\p{N}])\\+(?<name>[\\p{L}\\p{N}_-]{1,60})", "iu"),
    read: (m, { projects = [] }) => {
      const wanted = normalizeName(m.groups!.name);
      if (!wanted) return null;
      const candidates = projects
        .filter((p) => normalizeName(p.name) === wanted || normalizeName(p.name).startsWith(wanted))
        .sort((a, b) => Number(normalizeName(b.name) === wanted) - Number(normalizeName(a.name) === wanted) || a.name.length - b.name.length);
      const project = candidates[0];
      return project ? { label: project.name, value: project } : null;
    },
  },
  ];
}

/**
 * The patterns use lookbehind and Unicode classes. Very old browsers cannot
 * compile them; there the parser returns the text unchanged instead of failing.
 */
let compiled: { matchers: Matcher[]; tag: RegExp } | null | undefined;
function patterns() {
  if (compiled === undefined) {
    try {
      compiled = { matchers: buildMatchers(), tag: new RegExp("(?<![\\p{L}\\p{N}])#(?<tag>[\\p{L}\\p{N}_-]{1,40})", "giu") };
    } catch {
      compiled = null;
    }
  }
  return compiled;
}

function normalizeName(name: string) {
  return name.toLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
}

function dateLabel(date: string, today: string) {
  const diff = Math.round((Date.parse(date) - Date.parse(today)) / 86_400_000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  const [y, m, d] = date.split("-").map(Number);
  const label = new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(y === Number(today.slice(0, 4)) ? {} : { year: "numeric" }),
  }).format(new Date(Date.UTC(y, m - 1, d)));
  return diff > 0 && diff < 7 ? `${WEEKDAY_LABEL[weekdayOf(date)]}` : label;
}

export function tokenKey(kind: TokenKind, text: string) {
  return `${kind}:${text.trim().toLowerCase().replace(/\s+/g, " ")}`;
}

/** Finds the first match of `re` whose token is not ignored and that `read` accepts. */
function takeFirst(text: string, matcher: Matcher, ctx: Options) {
  const re = new RegExp(matcher.re.source, matcher.re.flags.includes("g") ? matcher.re.flags : `${matcher.re.flags}g`);
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const key = tokenKey(matcher.kind, m[0]);
    if (ctx.ignore?.has(key)) continue;
    const result = matcher.read(m, ctx);
    if (!result) continue;
    return {
      rest: `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length)}`,
      token: { kind: matcher.kind, text: m[0].trim(), label: result.label, key } satisfies CaptureToken,
      value: result.value,
    };
  }
  return null;
}

export function parseTaskInput(input: string, ctx: Options): ParsedTask {
  let rest = input;
  const tokens: CaptureToken[] = [];
  const out: ParsedTask = {
    title: "",
    due_date: null,
    due_time: null,
    priority: null,
    tags: [],
    project: null,
    recurrence: null,
    estimate_minutes: null,
    tokens,
  };
  let recurrence: Recurrence | null = null;
  let tonight = false;

  const compiledPatterns = patterns();
  if (!compiledPatterns) {
    out.title = input.trim();
    return out;
  }

  for (const matcher of compiledPatterns.matchers) {
    const hit = takeFirst(rest, matcher, ctx);
    if (!hit) continue;
    rest = hit.rest;
    tokens.push(hit.token);
    switch (matcher.kind) {
      case "recurrence":
        recurrence = hit.value as Recurrence;
        break;
      case "date": {
        const v = hit.value as { date: string; tonight: boolean };
        out.due_date = v.date;
        tonight = v.tonight;
        break;
      }
      case "time":
        out.due_time = hit.value as string;
        break;
      case "priority":
        out.priority = hit.value as number;
        break;
      case "estimate":
        out.estimate_minutes = hit.value as number;
        break;
      case "project":
        out.project = hit.value as { id: string; name: string };
        break;
    }
  }

  rest = rest.replace(compiledPatterns.tag, (whole, tag: string) => {
    const key = tokenKey("tag", whole);
    if (ctx.ignore?.has(key)) return whole;
    const t = tag.toLowerCase();
    if (!out.tags.includes(t) && out.tags.length < 20) {
      out.tags.push(t);
      tokens.push({ kind: "tag", text: whole, label: `#${t}`, key });
    }
    return " ";
  });

  if (tonight && !out.due_time) out.due_time = "20:00";
  if (out.due_time && !out.due_date) out.due_date = ctx.today;

  if (recurrence) {
    out.recurrence = formatRule(recurrence);
    if (!out.due_date) {
      out.due_date =
        recurrence.freq === "WEEKLY" && recurrence.byDay.length
          ? recurrence.byDay.map((d) => onOrAfter(ctx.today, d)).sort()[0]
          : ctx.today;
    }
  }

  out.title = rest
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\s+(?:on|by|at|due|before|for|from)$/i, "")
    .replace(/^[,;:\-–—\s]+|[,;:\-–—\s]+$/g, "")
    .trim();

  return out;
}
