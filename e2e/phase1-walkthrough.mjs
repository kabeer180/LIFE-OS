// End-to-end walkthrough of Phase 1 in a real browser.
// Needs a running app (npm run build && npm start) backed by a Supabase project with
// email auto-confirm on, which is the default for `supabase start`.
// Run: npm i -D playwright && npx playwright install chromium && node e2e/phase1-walkthrough.mjs
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3000";
const OUT = process.env.E2E_SCREENSHOTS ?? new URL("./screenshots", import.meta.url).pathname;
fs.mkdirSync(OUT, { recursive: true });
const stamp = Date.now();
const email = `asha.${stamp}@example.com`;
const password = "correct-horse-42";

const results = [];
const check = (name, ok, detail = "") => {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, timezoneId: "Asia/Kolkata", acceptDownloads: true });
const page = await ctx.newPage();
const consoleErrors = [];
page.on("console", (m) => m.type() === "error" && consoleErrors.push(m.text()));
page.on("pageerror", (e) => consoleErrors.push(String(e)));

const shot = (name, p = page) => p.screenshot({ path: `${OUT}/${name}.png`, fullPage: true });
const mainHas = async (text, p = page) => {
  await p.locator("main:visible").getByText(text, { exact: false }).first().waitFor({ timeout: 10000 }).catch(() => {});
  return p.locator("main:visible").innerText();
};
const toast = async (text) => {
  const t = page.locator("[data-sonner-toast]").filter({ hasText: text }).first();
  await t.waitFor({ timeout: 10000 });
  return true;
};

try {
  // 1. Signed-out redirect
  await page.goto(`${BASE}/tasks`);
  check("signed-out visitor redirected to sign-in with next", page.url().includes("/sign-in?next=%2Ftasks"), page.url());

  // 2. Validation errors on sign-up
  await page.goto(`${BASE}/sign-up`);
  await page.fill("#display_name", "Asha Rao");
  await page.fill("#email", "not-an-email");
  await page.fill("#password", "short");
  await page.click("form:has(#email) button[type=submit]");
  await page.waitForTimeout(800);
  const errText = await page.locator("form:has(#email)").innerText();
  check("sign-up shows field validation errors", /email/i.test(errText) && /8/.test(errText));
  await shot("01-signup-errors");

  // 3. Sign up -> onboarding
  await page.fill("#display_name", "Asha Rao");
  await page.fill("#email", email);
  await page.fill("#password", password);
  await page.click("form:has(#email) button[type=submit]");
  await page.waitForURL("**/onboarding", { timeout: 15000 });
  check("sign-up lands on onboarding", true);
  const tzVal = await page.locator("#timezone").inputValue();
  check("onboarding preselects detected time zone", ["Asia/Kolkata", "Asia/Calcutta"].includes(tzVal), tzVal);
  await shot("02-onboarding");
  await page.selectOption("#currency", "INR");
  await page.getByRole("button", { name: "Open my LifeOS" }).click();
  await page.waitForURL("**/home", { timeout: 15000 });
  check("onboarding saves and opens home", true);

  // 4. Empty home
  await page.waitForSelector("text=Asha", { timeout: 10000 });
  const homeText = await page.locator("main:visible").innerText();
  check("home greets by first name", /Good (morning|afternoon|evening|night), Asha/.test(homeText) || homeText.includes("Asha"));
  check("home shows empty focus state", /no open tasks|capture a task/i.test(homeText));
  await shot("03-home-empty");

  // 5. Capture via keyboard shortcut "c"
  await page.locator("body").click({ position: { x: 5, y: 5 } });
  await page.keyboard.press("c");
  await page.waitForSelector("#task-title", { timeout: 5000 });
  check("pressing C opens quick capture", true);
  // Validation: empty title
  await page.getByRole("button", { name: "Add task" }).click();
  await page.waitForTimeout(600);
  const dialogText = await page.getByRole("dialog").innerText();
  check("empty task title is rejected", /required|title/i.test(dialogText));

  const today = await page.locator("#task-due").inputValue();
  const addDays = (d, n) => {
    const x = new Date(`${d}T00:00:00Z`);
    x.setUTCDate(x.getUTCDate() + n);
    return x.toISOString().slice(0, 10);
  };
  await page.fill("#task-title", "Finish DBMS normalization assignment");
  await page.selectOption("#task-priority", "4");
  await page.selectOption("#task-estimate", "60");
  await page.getByRole("button", { name: "Add task" }).click();
  await toast("Added");
  check("task created with toast", true);

  const createTask = async (title, due, prio) => {
    await page.keyboard.press("c");
    await page.waitForSelector("#task-title");
    await page.fill("#task-title", title);
    await page.fill("#task-due", due ?? "");
    await page.selectOption("#task-priority", String(prio));
    await page.getByRole("button", { name: "Add task" }).click();
    await toast("Added");
    await page.waitForTimeout(300);
  };
  await createTask("Revise OS scheduling notes", addDays(today, -2), 3);
  await createTask("Solve 3 graph problems", addDays(today, 1), 2);
  await createTask("Update portfolio README", null, 1);

  // Event
  await page.keyboard.press("c");
  await page.waitForSelector("[role=tab]");
  await page.getByRole("tab", { name: /Event/ }).click();
  await page.fill("#event-title", "Operating Systems lecture");
  await page.fill("#event-start", "23:00");
  await page.fill("#event-end", "22:00");
  await page.getByRole("button", { name: "Add event" }).click();
  await page.waitForTimeout(700);
  check("event with end before start is rejected", /after/i.test(await page.getByRole("dialog").innerText()));
  check("rejected form keeps what the user typed", (await page.inputValue("#event-title")) === "Operating Systems lecture");
  await page.fill("#event-start", "21:00");
  await page.fill("#event-end", "22:30");
  await page.selectOption("#event-category", "class");
  await page.fill("#event-location", "Room 204");
  await page.getByRole("button", { name: "Add event" }).click();
  await toast("to your calendar");
  check("event created", true);
  await page.waitForTimeout(300);

  // Exam tomorrow (all day)
  await page.keyboard.press("c");
  await page.getByRole("tab", { name: /Event/ }).click();
  await page.fill("#event-title", "DBMS mid-term exam");
  await page.fill("#event-date", addDays(today, 1));
  await page.locator("input[name=all_day]").check();
  await page.selectOption("#event-category", "exam");
  await page.getByRole("button", { name: "Add event" }).click();
  await toast("to your calendar");
  await page.waitForTimeout(300);

  // Note
  await page.keyboard.press("c");
  await page.getByRole("tab", { name: /Note/ }).click();
  await page.fill("#note-title", "How HNSW indexes work");
  await page.fill("#note-content", "Hierarchical navigable small world graphs give approximate nearest neighbour search in logarithmic time.");
  await page.fill("#note-url", "javascript:alert(1)");
  await page.getByRole("button", { name: "Save note" }).click();
  await page.waitForTimeout(700);
  check("non-http note link is rejected", /http/i.test(await page.getByRole("dialog").innerText()));
  await page.fill("#note-url", "https://arxiv.org/abs/1603.09320");
  await page.fill("#note-tags", "Databases, vector-search, databases");
  await page.getByRole("button", { name: "Save note" }).click();
  await toast("Saved");
  check("note created", true);
  await page.waitForTimeout(300);

  // 6. Populated home
  await page.goto(`${BASE}/home`);
  const home2 = await mainHas("How HNSW indexes work");
  check("all-day event tomorrow is not counted as today", /1 event today/.test(home2), (home2.match(/\d+ events? today/) ?? [""])[0]);
  check("focus engine picks a task", /Revise OS scheduling notes|Finish DBMS normalization assignment/.test(home2));
  check("overdue counted", /Overdue/.test(home2));
  check("upcoming shows exam", home2.includes("DBMS mid-term exam"));
  check("recent notes listed", home2.includes("How HNSW indexes work"));
  check("daily brief rendered", /brief/i.test(home2));
  await shot("04-home-populated");
  // viewport-only shot of the top
  await page.screenshot({ path: `${OUT}/04b-home-fold.png` });

  // 7. Focus session start/stop
  await page.getByRole("button", { name: /Start focus session/ }).click();
  await page.getByRole("button", { name: "Stop focus session" }).waitFor({ timeout: 10000 });
  check("focus session starts and timer pill appears", true);
  await page.waitForTimeout(1500);
  await shot("05-home-focus-running");
  await page.getByRole("button", { name: "Stop focus session" }).click();
  await page.waitForTimeout(1500);
  check("focus session stops", (await page.getByRole("button", { name: "Stop focus session" }).count()) === 0);

  // 8. Complete a task from the priorities list
  const checkbox = page.getByRole("checkbox", { name: /Mark “Finish DBMS normalization assignment” as done/ }).first();
  await checkbox.click();
  await page.waitForTimeout(1500);
  await page.reload();
  const home3 = await mainHas("done");
  check("completing a task updates progress", /1 of|1\/|25%|Completed/i.test(home3), home3.match(/\d+ of \d+/)?.[0] ?? "");

  // 9. Tasks page
  await page.goto(`${BASE}/tasks`);
  const tasksText = await mainHas("Completed this week");
  check("tasks page groups overdue/today/upcoming/no date", ["Overdue", "Upcoming", "No date", "Completed this week"].every((s) => tasksText.includes(s)));
  await shot("06-tasks");
  // delete with confirmation
  await page.getByRole("button", { name: /Delete task “Update portfolio README”/ }).click();
  await page.getByRole("alertdialog").waitFor();
  await page.getByRole("button", { name: "Keep it" }).click();
  await page.waitForTimeout(300);
  check("cancelling delete keeps the task", (await page.locator("main:visible").innerText()).includes("Update portfolio README"));
  await page.getByRole("button", { name: /Delete task “Update portfolio README”/ }).click();
  await page.getByRole("button", { name: "Delete task" }).click();
  await toast("Deleted");
  await page.waitForTimeout(800);
  check("confirmed delete removes the task", !(await page.locator("main:visible").innerText()).includes("Update portfolio README"));

  // 10. Calendar
  await page.goto(`${BASE}/calendar`);
  const cal = await mainHas("Operating Systems lecture");
  check("calendar agenda lists events", cal.includes("Operating Systems lecture") && cal.includes("DBMS mid-term exam") && cal.includes("Room 204"));
  check("calendar shows times in user zone", cal.includes("21:00") || cal.includes("9:00"), (cal.match(/\d{1,2}:\d{2}[^\n]*/) ?? [""])[0]);
  await shot("07-calendar");

  // 11. Second brain search
  await page.goto(`${BASE}/brain`);
  await page.fill("#vault-search", "nearest neighbour");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/brain?q=*");
  await page.waitForTimeout(500);
  const brain = await page.locator("main:visible").innerText();
  check("full-text search finds note by content", brain.includes("How HNSW indexes work") && /1 result/.test(brain));
  check("tags are cleaned and deduplicated", brain.includes("#databases") && brain.includes("#vector-search") && (brain.match(/#databases/g) ?? []).length === 1);
  await shot("08-brain-search");
  await page.goto(`${BASE}/brain?q=kubernetes`);
  check("search with no match shows empty state", (await mainHas("No notes match")).includes("No notes match"));

  // 12. Command palette
  await page.keyboard.press("Control+k");
  await page.getByRole("dialog").waitFor();
  await page.keyboard.type("calendar");
  await page.waitForTimeout(250);
  const selected = await page.locator("[cmdk-item][data-selected=true]").innerText();
  check("palette puts the matching module first", selected.includes("Calendar") && !selected.includes("New"), selected);
  await page.keyboard.press("Enter");
  await page.waitForURL("**/calendar", { timeout: 5000 });
  check("command palette navigates", true);

  // 13. Planned module page
  await page.goto(`${BASE}/assistant`);
  const planned = await mainHas("Arrives in phase");
  check("planned module page is honest about status", planned.includes("Arrives in phase 3") && planned.includes("ai_actions"));
  await shot("09-planned-jarvis");
  const nf = await page.goto(`${BASE}/definitely-not-a-module`);
  check("unknown route is not found", nf.status() === 404 || /doesn.t exist/i.test(await mainHas("exist")), String(nf.status()));

  // 14. Settings + export + activity log
  await page.goto(`${BASE}/settings`);
  const settings = await mainHas("Activity log");
  check("settings shows AI key status without values", settings.includes("Not configured") && !/sk-ant/.test(settings));
  check("activity log lists recent changes", /Deleted task “Update portfolio README”/.test(settings) && /Completed task “Finish DBMS/.test(settings) && /Started a focus session/.test(settings));
  await shot("10-settings");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("link", { name: /Export all data/ }).click()]);
  const file = await download.path();
  const data = JSON.parse(fs.readFileSync(file, "utf8"));
  check(
    "export contains the user's rows",
    data.tables.tasks.length === 3 && data.tables.notes.length === 1 && data.tables.calendar_events.length === 2,
    `tasks=${data.tables.tasks.length} notes=${data.tables.notes.length} events=${data.tables.calendar_events.length}`,
  );
  check("export excludes credentials table", !("integration_credentials" in data.tables));

  // Profile update from settings
  await page.fill("#display_name", "Asha R");
  await page.getByRole("button", { name: "Save changes" }).click();
  await toast("Profile saved");
  check("settings profile save works", true);

  // 15. Mobile layout
  const m = await browser.newContext({ ...{ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }, timezoneId: "Asia/Kolkata", storageState: await ctx.storageState() });
  const mp = await m.newPage();
  await mp.goto(`${BASE}/home`);
  await mp.waitForSelector("text=Asha");
  const overflow = await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check("mobile home has no horizontal page overflow", overflow <= 0, `overflow=${overflow}`);
  await mp.waitForTimeout(1500);
  // The ribbon scrolls so that "now" is in view; early in the day that means not scrolling at all.
  const nowVisible = await mp.evaluate(() => {
    const hand = document.querySelector("main [data-now-hand]");
    const box = hand?.closest(".overflow-x-auto");
    if (!hand || !box) return "no-hand";
    const h = hand.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return h.left >= b.left && h.left <= b.right ? "visible" : `off-screen (${Math.round(h.left)} vs ${Math.round(b.left)}–${Math.round(b.right)})`;
  });
  check("mobile ribbon shows the current time", nowVisible === "visible" || nowVisible === "no-hand", nowVisible);
  await shot("11-mobile-home", mp);
  await mp.getByRole("button", { name: "Open navigation" }).first().click();
  await mp.waitForTimeout(400);
  await shot("12-mobile-nav", mp);
  check("mobile navigation drawer opens", (await mp.getByRole("dialog").count()) > 0);
  await m.close();

  // 16. Sign out
  await page.goto(`${BASE}/settings`);
  await page.getByRole("button", { name: "Sign out" }).last().click();
  await page.waitForURL("**/sign-in", { timeout: 10000 });
  check("sign out returns to sign-in", true);
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(500);
  await shot("13-sign-in");

  // 17. Wrong password
  await page.fill("#email:visible", email);
  await page.fill("#password:visible", "wrong-password-1");
  await page.click("form:has(#email:visible) button[type=submit]");
  await page.waitForTimeout(1200);
  const wp = await page.locator("form:has(#email:visible)").innerText();
  await shot("14-wrong-password");
  check("wrong password shows a clear error", /incorrect|invalid|match/i.test(wp), JSON.stringify(wp).slice(0, 200) + " " + page.url());

  // 18. Second user sees none of the first user's data
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 900 }, timezoneId: "Europe/London" });
  const p2 = await ctx2.newPage();
  await p2.goto(`${BASE}/sign-up`);
  await p2.fill("#display_name", "Ben");
  await p2.fill("#email", `ben.${stamp}@example.com`);
  await p2.fill("#password", password);
  await p2.click("form:has(#email) button[type=submit]");
  await p2.waitForURL("**/onboarding");
  await p2.getByRole("button", { name: "Open my LifeOS" }).click();
  await p2.waitForURL("**/home");
  await p2.goto(`${BASE}/tasks`);
  const t2 = await mainHas("No tasks yet", p2);
  check("second user cannot see first user's tasks", t2.includes("No tasks yet") && !t2.includes("DBMS"));
  const exp2 = await p2.request.get(`${BASE}/api/export`);
  const d2 = await exp2.json();
  check("second user's export holds only their data", d2.tables.tasks.length === 0 && d2.tables.profiles.length === 1);
  await ctx2.close();

  // 19. Signed-out export is refused
  const anon = await browser.newContext();
  const r = await anon.request.get(`${BASE}/api/export`, { maxRedirects: 0 });
  check("signed-out export is refused", [307, 401].includes(r.status()), String(r.status()));
  await anon.close();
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
