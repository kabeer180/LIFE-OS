// End-to-end walkthrough of Phase 2 in a real browser: planning loop, smart capture,
// task detail, projects, goals, habits, calendar views, search, shortcuts,
// notifications and account settings.
//
// Needs a running app backed by a LOCAL Supabase with email auto-confirm on. Never run
// it against the live project: it signs up throwaway accounts.
//   E2E_BASE_URL=http://localhost:3000 node e2e/phase2-walkthrough.mjs
// Optional, for the notification and password-reset steps:
//   E2E_DB_URL=postgres://postgres:postgres@127.0.0.1:54322/postgres   (psql on PATH)
//   E2E_SUPABASE_URL=http://127.0.0.1:54321 E2E_SERVICE_ROLE_KEY=...    (local keys only)
import { chromium } from "playwright";
import { execFileSync } from "node:child_process";
import fs from "node:fs";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const OUT = process.env.E2E_SCREENSHOTS ?? new URL("./screenshots/phase2", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now();
const email = `kiran.${stamp}@example.com`;
let password = "correct-horse-42";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, timezoneId: "Asia/Kolkata" });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const shot = (name, p = page) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const main = (p = page) => p.locator("main:visible").innerText();
const mainHas = async (text, p = page) => {
  await p.locator("main:visible").getByText(text, { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => {});
  return main(p);
};
const toast = async (text) => {
  await page.locator("[data-sonner-toast]").filter({ hasText: text }).first().waitFor({ timeout: 10000 });
  return true;
};
const addDays = (d, n) => {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + n);
  return x.toISOString().slice(0, 10);
};
const capture = async (kind = "Task") => {
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("c");
  await page.getByRole("dialog").waitFor();
  if (kind !== "Task") await page.getByRole("tab", { name: kind }).click();
};

try {
  // 1. Account
  await page.goto(`${BASE}/sign-up`);
  await page.fill("#display_name", "Kiran Mehta");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("form:has(#email) button[type=submit]");
  await page.waitForURL("**/onboarding", { timeout: 15000 });
  await page.getByRole("button", { name: "Open my LifeOS" }).click();
  await page.waitForURL("**/home", { timeout: 15000 });
  const home0 = await mainHas("Today’s plan");
  check("home invites you to plan the day", /Plan your day|Shut down the day/.test(home0));
  const today = await page.evaluate(() => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date()));

  // 2. Smart capture
  await capture();
  await page.fill("#task-title", "Submit lab report tomorrow 5pm !high #college every week");
  await page.waitForTimeout(300);
  const chips = await page.getByRole("dialog").innerText();
  check("capture understands date, time, priority, tag and repeat", /Understood/.test(chips) && /Title: Submit lab report/.test(chips) && /High priority/.test(chips) && /#college/.test(chips), chips.replace(/\s+/g, " ").slice(0, 160));
  await shot("01-smart-capture", page);
  await page.getByRole("button", { name: "Add task" }).click();
  await toast("Added");

  for (const t of ["Read chapter 4 p1", "Practice SQL joins", "Clean up notes"]) {
    await capture();
    await page.fill("#task-title", t);
    await page.getByRole("button", { name: "Add task" }).click();
    await toast("Added");
  }

  await page.goto(`${BASE}/tasks`);
  const tasks = await mainHas("Submit lab report");
  check("captured task is saved with its cleaned title", tasks.includes("Submit lab report") && !tasks.includes("!high"));
  check("captured task shows its tag", tasks.includes("#college") || tasks.includes("college"));

  // 3. Task detail: edit, subtask, checklist, history
  await page.getByRole("link", { name: "Submit lab report" }).first().click();
  await page.waitForURL("**/tasks/*");
  const taskUrl = page.url();
  const detail = await mainHas("History");
  const rule = await page.locator('form input[name="recurrence_rule"]').first().inputValue();
  check("task keeps the weekly repeat rule", /^FREQ=WEEKLY/.test(rule) && !/BYDAY=MO,TU,WE,TH,FR/.test(rule), rule);
  check("task detail page loads its history", detail.includes("History"));
  await page.fill('[aria-label="New subtask"]', "Write the results section");
  await page.getByRole("button", { name: "Add subtask" }).click();
  await page.getByText("Write the results section").waitFor({ timeout: 10000 });
  check("subtask added", true);
  await page.fill('[aria-label="New checklist step"]', "Attach graphs");
  await page.getByRole("button", { name: "Add step" }).click();
  await page.getByRole("checkbox", { name: "Attach graphs" }).waitFor({ timeout: 10000 });
  await page.getByRole("checkbox", { name: "Attach graphs" }).click();
  await page.waitForTimeout(800);
  check("checklist step ticks", await page.getByRole("checkbox", { name: "Attach graphs" }).isChecked());
  await page.fill("#edit-title", "Submit physics lab report");
  await page.getByRole("button", { name: "Save changes" }).click();
  await toast("Saved");
  await page.reload();
  check("task edit persists", (await page.inputValue("#edit-title")) === "Submit physics lab report");
  await shot("02-task-detail");

  // 4. Recurring completion rolls forward
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.waitForTimeout(1500);
  await page.goto(`${BASE}/tasks?status=all`);
  const all = await mainHas("Submit physics lab report");
  const occurrences = (all.match(/Submit physics lab report/g) ?? []).length;
  check("completing a repeating task schedules the next one", occurrences >= 2, `${occurrences} rows`);

  // 5. Board view
  await page.goto(`${BASE}/tasks?view=board`);
  await page.getByRole("button", { name: /Move “Practice SQL joins” to In progress/ }).click();
  await page.waitForTimeout(1200);
  await page.reload();
  // A card in the middle column can move back to "To do".
  const movedBack = page.getByRole("button", { name: "Move “Practice SQL joins” to To do" });
  check("board moves a card between columns", await movedBack.waitFor({ timeout: 10000 }).then(() => true, () => false));
  await shot("03-task-board");

  // 6. Project with milestones and tasks
  await page.goto(`${BASE}/projects`);
  check("projects empty state", (await mainHas("No projects yet")).includes("No projects yet"));
  await page.getByRole("button", { name: "New project" }).click();
  await page.fill("#project-name", "Portfolio website");
  await page.fill("#project-target", addDays(today, 30));
  await page.fill("#project-repo", "javascript:alert(1)");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForTimeout(800);
  check("project rejects a non-http link", /http/i.test(await page.getByRole("dialog").innerText()));
  await page.fill("#project-repo", "https://github.com/kiran/portfolio");
  await page.getByRole("button", { name: "Create project" }).click();
  await page.waitForURL("**/projects/*", { timeout: 15000 });
  const projectUrl = page.url();
  await page.fill('[aria-label="New milestone"]', "Design done");
  await page.getByRole("button", { name: "Add milestone" }).click();
  await page.getByRole("checkbox", { name: "Design done" }).waitFor({ timeout: 10000 });
  await page.fill('[aria-label="New milestone"]', "Site live");
  await page.getByRole("button", { name: "Add milestone" }).click();
  await page.getByRole("checkbox", { name: "Site live" }).waitFor({ timeout: 10000 });
  await page.getByRole("checkbox", { name: "Design done" }).click();
  await page.waitForTimeout(1200);
  await page.reload();
  const proj = await mainHas("Progress");
  check("milestones drive project progress", proj.includes("50%") && proj.includes("1 of 2 milestones"), (proj.match(/\d+%/) ?? [""])[0]);
  await page.getByRole("button", { name: "Add task" }).click();
  await page.fill("#task-title", "Write the about page");
  await page.getByRole("button", { name: "Add task" }).last().click();
  await toast("Added");
  await page.reload();
  check("task added from a project belongs to it", (await mainHas("Write the about page")).includes("Write the about page"));
  await shot("04-project");

  // 7. Goal measured by a number, with check-ins and a weekly action
  await page.goto(`${BASE}/goals`);
  await page.getByRole("button", { name: "New goal" }).click();
  await page.fill("#goal-title", "Run 100 km this quarter");
  await page.fill("#goal-why", "Energy for everything else");
  await page.getByText("A number", { exact: true }).click();
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.waitForTimeout(800);
  check("number goal needs a target", /aiming for/i.test(await page.getByRole("dialog").innerText()));
  await page.fill("#goal-unit", "km");
  await page.fill("#goal-target-value", "100");
  await page.getByRole("button", { name: "Create goal" }).click();
  await page.waitForURL("**/goals/*", { timeout: 15000 });
  await page.fill("#checkin-value", "12.5");
  await page.fill("#checkin-note", "Two easy runs");
  await page.getByRole("button", { name: "Log check-in" }).click();
  await toast("Progress logged");
  await page.reload();
  const goal = await mainHas("Check-in history");
  check("check-in updates goal progress", goal.includes("13%") && goal.includes("12.5 km"), (goal.match(/\d+%/) ?? [""])[0]);
  check("check-in history lists the note", goal.includes("Two easy runs"));
  await page.fill('[aria-label="Action for this week"]', "Long run on Sunday");
  await page.getByRole("button", { name: "Add action for this week" }).click();
  await toast("for this week");
  await page.reload();
  check("weekly action becomes a task on the goal", (await mainHas("Long run on Sunday")).includes("Long run on Sunday"));
  await shot("05-goal");

  // 8. Habits: done today, a rest day, archive and restore
  await page.goto(`${BASE}/habits`);
  await page.getByRole("button", { name: "New habit" }).click();
  await page.fill("#habit-name", "Read 20 pages");
  await page.getByRole("button", { name: "Add habit" }).click();
  await toast("Added");
  await page.getByRole("button", { name: "Mark done" }).click();
  await page.waitForTimeout(1500);
  await page.reload();
  const habits = await mainHas("Read 20 pages");
  check("habit marked done today", await page.getByRole("button", { name: "Done today" }).waitFor({ timeout: 10000 }).then(() => true, () => false));
  check("streak counts today", /Streak\s*1\s*day/.test(habits.replace(/\s+/g, " ")), (habits.replace(/\s+/g, " ").match(/Streak[^B]*/) ?? [""])[0]);
  await shot("06-habits");
  await page.getByRole("button", { name: /More for “Read 20 pages”/ }).click();
  await page.getByRole("menuitem", { name: "Archive" }).click();
  await toast("Archived");
  await page.waitForTimeout(800);
  check("archived habit leaves the list", !(await main()).includes("Read 20 pages"));
  await page.goto(`${BASE}/habits?show=archived`);
  await page.getByRole("button", { name: /More for “Read 20 pages”/ }).click();
  await page.getByRole("menuitem", { name: "Restore" }).click();
  await toast("Restored");

  // 9. Plan the day and block time
  await page.goto(`${BASE}/plan`);
  await mainHas("Planned work");
  for (const t of ["Read chapter 4", "Clean up notes"]) {
    await page.getByRole("button", { name: `Add “${t}” to the plan` }).click();
  }
  await page.fill("#plan-intention", "Finish what I start");
  await page.getByRole("button", { name: "Save plan" }).click();
  await toast("plan");
  await page.getByRole("button", { name: "Block time in calendar" }).click();
  await page.locator("[data-sonner-toast]").first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(1200);
  await page.reload();
  const plan = await mainHas("Read chapter 4");
  check("plan saved with intention", (await page.inputValue("#plan-intention")) === "Finish what I start");
  check("time blocks appear on the day timeline", (plan.match(/Read chapter 4/g) ?? []).length >= 2, `${(plan.match(/Read chapter 4/g) ?? []).length} mentions`);
  await shot("07-plan");
  await page.goto(`${BASE}/home`);
  const home1 = await mainHas("Finish what I start");
  check("home shows today's plan", home1.includes("Finish what I start") && home1.includes("Read chapter 4"));

  // 10. Calendar: repeating event, week and month views, delete one date
  await capture("Event");
  await page.fill("#event-title", "Weekly sync");
  await page.fill("#event-date", today);
  await page.fill("#event-start", "18:00");
  await page.fill("#event-end", "19:00");
  await page.getByText("Repeat, reminder and description").click();
  await page.selectOption("#event-repeat", "weekly");
  await page.getByRole("button", { name: "Add event" }).click();
  await toast("calendar");
  await page.goto(`${BASE}/calendar?view=month&date=${today}`);
  const month = await mainHas("Weekly sync");
  const syncs = (month.match(/Weekly sync/g) ?? []).length;
  check("repeating event shows on every week of the month view", syncs >= 4, `${syncs} occurrences`);
  await shot("08-calendar-month");
  await page.goto(`${BASE}/calendar?view=week&date=${today}`);
  const week = await mainHas("Weekly sync");
  check("week view shows events and focus blocks", week.includes("Weekly sync") && week.includes("Read chapter 4"));
  await shot("09-calendar-week");
  await page.goto(`${BASE}/calendar?view=agenda&date=${addDays(today, 7)}`);
  await page.getByText("Weekly sync").first().click();
  await page.getByRole("button", { name: "Delete this date" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: /Delete/ }).last().click().catch(() => {});
  await page.waitForTimeout(1500);
  await page.goto(`${BASE}/calendar?view=month&date=${today}`);
  const month2 = await mainHas("Weekly sync");
  check("deleting one date of a series keeps the rest", (month2.match(/Weekly sync/g) ?? []).length === syncs - 1, `${(month2.match(/Weekly sync/g) ?? []).length}`);

  // 11. Shutdown: move an unfinished task to tomorrow
  await page.goto(`${BASE}/plan/shutdown`);
  await mainHas("Reflect");
  const choice = page.getByRole("radiogroup", { name: "What to do with “Clean up notes”" });
  if (await choice.count()) await choice.getByRole("radio", { name: "Tomorrow" }).click();
  await page.fill("#shutdown-wins", "Finished the reading");
  await page.getByRole("button", { name: "Close the day" }).click();
  await page.locator("[data-sonner-toast]").first().waitFor({ timeout: 10000 });
  await page.waitForTimeout(800);
  await page.goto(`${BASE}/tasks`);
  const afterShutdown = await mainHas("Clean up notes");
  check("shutdown moves the task to tomorrow", /Tomorrow[\s\S]*Clean up notes|Clean up notes[\s\S]{0,120}Tomorrow/.test(afterShutdown));
  await shot("10-after-shutdown");

  // 12. Weekly review
  await page.goto(`${BASE}/review`);
  await mainHas("Where the work went");
  await page.fill("#review-well", "Kept the plan most days");
  await page.fill("#review-focus", "Portfolio site");
  await page.getByRole("button", { name: "Save review" }).click();
  await toast("review");
  await page.reload();
  check("weekly review saved", (await page.inputValue("#review-focus")) === "Portfolio site");
  await shot("11-review");

  // 13. Search and keyboard shortcuts
  await page.goto(`${BASE}/home`);
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.type("portfolio");
  await page.locator("[cmdk-item]").filter({ hasText: "Portfolio website" }).first().waitFor({ timeout: 10000 });
  check("palette search finds projects", true);
  await page.locator("[cmdk-item]").filter({ hasText: "Portfolio website" }).first().click();
  await page.waitForURL(projectUrl, { timeout: 10000 });
  check("search result opens the project", true);
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("Shift+?");
  await page.getByRole("dialog").filter({ hasText: "Keyboard shortcuts" }).waitFor({ timeout: 5000 });
  check("? opens the shortcuts sheet", true);
  await page.keyboard.press("Escape");
  await page.keyboard.press("g");
  await page.keyboard.press("o");
  await page.waitForURL("**/goals", { timeout: 5000 });
  check("g then o goes to goals", true);

  // 14. Notifications (needs local database access)
  if (process.env.E2E_DB_URL) {
    execFileSync("psql", [
      process.env.E2E_DB_URL,
      "-v",
      "ON_ERROR_STOP=1",
      "-c",
      `insert into public.notifications (user_id, kind, title, body, link)
         select id, 'reminder', 'Test reminder', 'From the walkthrough', '${new URL(taskUrl).pathname}' from auth.users where email = '${email}'`,
    ]);
    await page.goto(`${BASE}/home`);
    // While the app is open, a new reminder also pops up as a toast.
    await page.locator("[data-sonner-toast]").filter({ hasText: "Test reminder" }).first().waitFor({ timeout: 15000 }).catch(() => {});
    await page.getByRole("button", { name: /^Notifications/ }).click();
    const item = page.getByRole("button", { name: /Test reminder/ });
    await item.waitFor({ timeout: 10000 });
    check("notification appears in the bell", true);
    await item.click();
    await page.waitForURL(taskUrl, { timeout: 10000 });
    check("clicking a notification opens its page", true);
  }

  // 15. Settings: week start, nudges, password
  await page.goto(`${BASE}/settings`);
  await page.selectOption("#week_starts_on", "0");
  await page.getByRole("button", { name: "Save changes" }).click();
  await toast("Profile saved");
  await page.getByRole("switch", { name: /Evening shutdown nudge/ }).click();
  await toast("Notification settings saved");
  await page.reload();
  check("week start saved", (await page.inputValue("#week_starts_on")) === "0");
  check("nudge preference saved", (await page.getByRole("switch", { name: /Evening shutdown nudge/ }).getAttribute("aria-checked")) === "false");
  await page.fill("#current-password", "not-my-password");
  await page.fill("#new-password", "brand-new-pass-1");
  await page.fill("#confirm-password", "brand-new-pass-1");
  await page.getByRole("button", { name: "Change password" }).click();
  await page.waitForTimeout(1500);
  check("wrong current password is refused", /isn.t your current password/.test(await main()));
  await page.fill("#current-password", password);
  await page.fill("#new-password", "brand-new-pass-1");
  await page.fill("#confirm-password", "brand-new-pass-1");
  await page.getByRole("button", { name: "Change password" }).click();
  await toast("Password changed");
  password = "brand-new-pass-1";
  await shot("12-settings");

  // 16. Activity log records Phase 2 actions
  const log = await mainHas("Activity log");
  check("activity log records Phase 2 changes", /plan|habit|goal|project|milestone/i.test(log));

  // 17. Sign out, sign in with the new password, forgot-password page
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await page.waitForURL("**/sign-in", { timeout: 10000 });
  await page.fill("#email:visible", email);
  await page.fill("#password:visible", password);
  await page.click("form:has(#email:visible) button[type=submit]");
  await page.waitForURL("**/home", { timeout: 15000 });
  check("new password signs in", true);
  let currentPassword = password;

  const anon = await browser.newContext({ timezoneId: "Asia/Kolkata" });
  const ap = await anon.newPage();
  await ap.goto(`${BASE}/sign-in`);
  await ap.getByRole("link", { name: "Forgot your password?" }).click();
  await ap.waitForURL("**/forgot-password");
  await ap.fill("#email", "nobody@example.com");
  await ap.getByRole("button", { name: "Send reset link" }).click();
  await ap.waitForTimeout(2000);
  const fp = await ap.locator("main, body").first().innerText();
  check("forgot password answers without revealing accounts", /If an account uses that email|email service|Too many emails/.test(fp), fp.replace(/\s+/g, " ").slice(0, 120));
  await shot("13-forgot-password", ap);

  // Reset flow with a recovery link (local admin API only)
  if (process.env.E2E_SERVICE_ROLE_KEY && process.env.E2E_SUPABASE_URL) {
    const r = await fetch(`${process.env.E2E_SUPABASE_URL}/auth/v1/admin/generate_link`, {
      method: "POST",
      headers: { apikey: process.env.E2E_SERVICE_ROLE_KEY, Authorization: `Bearer ${process.env.E2E_SERVICE_ROLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ type: "recovery", email }),
    });
    const link = await r.json();
    const hashed = link.hashed_token ?? link.properties?.hashed_token;
    await ap.goto(`${BASE}/auth/callback?token_hash=${hashed}&type=recovery&next=/reset-password`);
    await ap.waitForURL("**/reset-password", { timeout: 10000 });
    await ap.locator("#new-password").waitFor({ timeout: 10000 });
    check("recovery link signs in and opens the reset page", (await ap.locator("#current-password").count()) === 0);
    await ap.fill("#new-password", "reset-pass-77");
    await ap.fill("#confirm-password", "reset-pass-77");
    await ap.getByRole("button", { name: "Set new password" }).click();
    await ap.waitForURL("**/home*", { timeout: 15000 });
    await ap.locator("[data-sonner-toast]").filter({ hasText: "Password changed" }).first().waitFor({ timeout: 10000 });
    check("password reset completes and confirms", true);
    currentPassword = "reset-pass-77";
  }
  await anon.close();

  // 18. Unsafe redirect targets are ignored
  const evil = await page.request.get(`${BASE}/auth/callback?next=//evil.example/x`, { maxRedirects: 0 });
  check("auth callback never redirects off-site", !String(evil.headers()["location"] ?? "").includes("evil.example"), evil.headers()["location"]);

  // 19. Another user can't open this user's records by id
  const ctx2 = await browser.newContext({ timezoneId: "Europe/London" });
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/sign-up`);
  await p2.fill("#display_name", "Other");
  await p2.fill("#email", `other.${stamp}@example.com`);
  await p2.fill("#password", "correct-horse-42");
  await p2.click("form:has(#email) button[type=submit]");
  await p2.waitForURL("**/onboarding");
  await p2.getByRole("button", { name: "Open my LifeOS" }).click();
  await p2.waitForURL("**/home");
  for (const [url, secret] of [[projectUrl, "Portfolio website"], [taskUrl, "Submit lab report"]]) {
    const res = await p2.goto(url);
    // The not-found screen streams in after the shell, so wait for it before reading.
    const shown = await p2.getByText(/doesn.t exist/).first().waitFor({ timeout: 10000 }).then(() => true, () => false);
    const body = await p2.locator("body").innerText();
    check(
      `another user gets not-found for ${new URL(url).pathname.split("/")[1]}`,
      (res.status() === 404 || shown) && !body.includes(secret),
      `${res.status()}${body.includes(secret) ? ", record visible" : ""}`,
    );
  }
  await ctx2.close();

  // 20. Mobile layout of the new pages
  // A password reset ends every other session, so sign in afresh rather than reuse cookies.
  const m = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, timezoneId: "Asia/Kolkata" });
  const mp = await m.newPage();
  await mp.goto(`${BASE}/sign-in`);
  await mp.fill("#email:visible", email);
  await mp.fill("#password:visible", currentPassword);
  await mp.click("form:has(#email:visible) button[type=submit]");
  await mp.waitForURL("**/home", { timeout: 15000 });
  for (const path of ["/plan", "/projects", "/goals", "/habits", "/calendar?view=week", "/review"]) {
    await mp.goto(`${BASE}${path}`);
    await mp.waitForLoadState("networkidle").catch(() => {});
    const onPage = new URL(mp.url()).pathname === path.split("?")[0];
    const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`mobile ${path} has no horizontal overflow`, onPage && overflow <= 0, onPage ? `overflow=${overflow}` : `landed on ${mp.url()}`);
  }
  await mp.goto(`${BASE}/habits`);
  await mp.getByRole("button", { name: "New habit" }).first().waitFor({ timeout: 10000 });
  await shot("14-mobile-habits", mp);
  await m.close();
} catch (e) {
  check("unexpected error", false, String(e).slice(0, 500));
  await shot("zz-failure").catch(() => {});
} finally {
  console.log("\nConsole errors:", consoleErrors.length ? consoleErrors.slice(0, 10) : "none");
  const failed = results.filter((r) => !r.ok);
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
  await browser.close();
}
