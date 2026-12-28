// Local-only checks against an isolated database and production build.
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { chromium } from "playwright-core";
import { PrismaClient } from "@prisma/client";

const dbUrl = new URL(process.env.DATABASE_URL);
assert.equal(process.env.RATE_LIMIT_TEST_DB, "1", "Use a disposable local database");
assert.ok(["localhost", "127.0.0.1"].includes(dbUrl.hostname));
const db = new PrismaClient();
const baseURL = "http://localhost:3137";
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", "3137", "-H", "127.0.0.1"], {
  stdio: "inherit", windowsHide: true, env: { ...process.env, MAIL_FROM: "", RESEND_API_KEY: "", APP_URL: baseURL },
});
let browser;
const suffix = randomUUID();
const password = randomUUID();
try {
  for (let retry = 0; retry < 60; retry++) {
    assert.equal(server.exitCode, null);
    if (await fetch(baseURL).then((r) => r.ok).catch(() => false)) break;
    await delay(500);
  }
  browser = await chromium.launch({ channel: "chrome", headless: true });
  const lead = await browser.newContext({ baseURL, timezoneId: "Asia/Kolkata" });
  const member = await browser.newContext({ baseURL, timezoneId: "America/Los_Angeles" });
  const page = await lead.newPage();
  page.on("pageerror", (e) => console.error(e.message));
  await page.goto("/signup", { waitUntil: "networkidle" });
  await page.getByLabel("Email", { exact: true }).fill("lead-" + suffix + "@example.test");
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign up", exact: true }).click();
  await page.waitForURL(/\/(home|teams)$/);
  await page.goto("/teams", { waitUntil: "networkidle" });
  await page.getByLabel("Team name").fill("Release group");
  await page.getByRole("button", { name: "Create team", exact: true }).click();
  await page.waitForURL(/\/teams\/[^/]+$/);
  await page.getByRole("heading", { name: "Release group" }).waitFor();
  const teamId = new URL(page.url()).pathname.split("/").at(-1);
  const root = "/api/teams/" + teamId;
  const email = "member-" + suffix + "@example.test";
  const signup = await member.request.post("/api/auth/signup", { data: { email, password } });
  assert.equal(signup.status(), 201);
  const { user } = await signup.json();
  assert.equal((await member.request.get(root + "/snapshot")).status(), 404);
  const personal = await lead.request.post("/api/tasks", { data: { title: "Draft" } });
  assert.equal(personal.status(), 201);
  const { task } = await personal.json();
  assert.equal((await member.request.get("/api/tasks/" + task.id)).status(), 404);
  const invite = await lead.request.post(root + "/invitations", { data: { email } });
  assert.equal(invite.status(), 201);
  const invitation = (await invite.json()).invitation.id;
  const invitationUrl = "/api/invitations/" + invitation + "/accept";
  assert.equal((await member.request.post(invitationUrl)).status(), 403);
  // Seed the mailbox challenge without sending any mail in CI.
  const code = randomUUID().replaceAll("-", "").slice(0, 16);
  await db.user.update({
    where: { id: user.id },
    data: { verificationHash: createHash("sha256").update(code).digest("hex"), verificationExpiresAt: new Date(Date.now() + 60000) },
  });
  assert.equal((await member.request.post("/api/invitations/verify", { data: { code } })).status(), 200);
  assert.equal((await member.request.post(invitationUrl)).status(), 200);
  assert.equal((await member.request.post(invitationUrl)).status(), 409);
  const created = await lead.request.post(root + "/tasks", { data: { title: "Shared release", assigneeId: user.id } });
  assert.equal(created.status(), 201);
  const url = root + "/tasks/" + (await created.json()).task.id;
  const change = { data: { progress: 100 } };
  assert.equal((await lead.request.patch(url, change)).status(), 403);
  assert.equal((await member.request.patch(url, change)).status(), 200);
  const snapshot = await (await lead.request.get(root + "/snapshot")).json();
  assert.equal(snapshot.tasks[0].progress, 100);
  assert.equal((await lead.request.get(root + "/snapshot?version=" + snapshot.version)).status(), 204);
  const dueAt = "2026-02-28T18:30:00.000Z";
  const repeating = await member.request.post("/api/tasks", { data: {
    title: "Monthly review", timeZone: "Asia/Kolkata", recurrence: "monthly", dueAt,
    checklist: [{ title: "Read notes", done: true }],
  } });
  const original = (await repeating.json()).task;
  const item = "/api/tasks/" + original.id;
  const completed = await member.request.post(item + "/checkpoints", { data: { progress: 100, note: "Done" } });
  const rolled = (await completed.json()).task;
  assert.equal(rolled.dueAt, "2026-03-31T18:30:00.000Z");
  assert.equal(rolled.checklist[0].done, false);
  const history = () => db.taskOccurrence.count({ where: { taskId: original.id } });
  assert.equal(await history(), 1);
  assert.equal((await member.request.patch(item, { data: {
    undoOccurrence: rolled.updatedAt, dueAt, progress: 0, checklist: original.checklist,
  } })).status(), 200);
  assert.equal(await history(), 0);
  const reminderAt = new Date(Date.now() - 60000).toISOString();
  await member.request.patch(item, { data: { reminderAt } });
  const poll = async () => (await member.request.post("/api/reminders/due")).json();
  const batches = await Promise.all([poll(), poll()]);
  assert.equal(batches.flatMap((batch) => batch.tasks).length, 1);
  const { lease } = batches.find((batch) => batch.tasks.length);
  assert.equal((await member.request.patch("/api/reminders/due", { data: { lease, ids: [original.id] } })).status(), 200);
  await member.request.patch(item, { data: { title: "New title", reminderAt } });
  assert.equal((await poll()).tasks.length, 0);

  const csv = await member.request.post("/api/import", { multipart: {
    file: { name: "check.csv", mimeType: "text/csv", buffer: Buffer.from("title,due,status\nImported,2026-12-28,done") },
    action: "import", roles: JSON.stringify(["title","dueDate","status"]), timeZone: "America/Los_Angeles",
  } });
  assert.equal((await csv.json()).created, 1);
  const imported = await db.task.findFirstOrThrow({ where: { userId: user.id, title: "Imported" } });
  assert.equal(imported.progress, 100);
  assert.equal(imported.dueAt.toISOString(), "2026-12-28T08:00:00.000Z");

  await db.task.createMany({ data: Array.from({length: 1001}, (_,i) => ({
    userId: user.id, title: "Batch " + i, priority: i === 1000 ? "high" : "medium", position: i + 1,
  })) });
  const list = await (await member.request.get("/api/tasks?q=Batch&sort=priority")).json();
  assert.equal(list.tasks[0].title, "Batch 1000");
  assert.equal(list.truncated, true);
  const ids = list.tasks.map((t) => t.id).reverse();
  assert.equal((await member.request.post("/api/tasks/reorder", { data: { ids } })).status(), 200);
  console.log("Passed verified invitations, snapshots, recurring checkpoints, Undo, reminders, imports and 1000-row reorder");
  await page.reload();
  await page.getByText("Shared release", { exact: true }).first().waitFor();
  if (process.env.REVIEW_OUTPUT) {
    for (const theme of ["light", "dark"]) {
      await page.evaluate((mode) => document.documentElement.classList.toggle("dark", mode === "dark"), theme);
      await page.screenshot({ path: process.env.REVIEW_OUTPUT + "/workspace-" + theme + ".png", fullPage: true, animations: "disabled" });
    }
  }
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    if (process.env.REVIEW_OUTPUT && width === 390) {
      await page.screenshot({ path: process.env.REVIEW_OUTPUT + "/workspace-mobile.png", fullPage: true, animations: "disabled" });
    }
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
      "The team page overflows horizontally at width " + width);
  }
  console.log("Passed signup, team creation, cross-account isolation, assignment, completion and shared display");
} finally {
  await browser?.close();
  server.kill();
  await db.$disconnect();
}
