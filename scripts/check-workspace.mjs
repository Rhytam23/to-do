// Local-only checks against an isolated database and production build.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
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
  await db.teamMembership.create({ data: { teamId, userId: user.id, role: "member" } });
  const created = await lead.request.post(root + "/tasks", { data: { title: "Shared release", assigneeId: user.id } });
  assert.equal(created.status(), 201);
  const url = root + "/tasks/" + (await created.json()).task.id;
  const change = { data: { progress: 100 } };
  assert.equal((await lead.request.patch(url, change)).status(), 403);
  assert.equal((await member.request.patch(url, change)).status(), 200);
  const snapshot = await (await lead.request.get(root + "/snapshot")).json();
  assert.equal(snapshot.tasks[0].progress, 100);
  await page.reload();
  await page.getByText("Shared release", { exact: true }).first().waitFor();
  if (process.env.REVIEW_OUTPUT) {
    for (const theme of ["light", "dark"]) {
      await page.evaluate((mode) => document.documentElement.classList.toggle("dark", mode === "dark"), theme);
      await page.screenshot({ path: process.env.REVIEW_OUTPUT + "/workspace-" + theme + ".png", fullPage: true });
    }
  }
  console.log("Passed signup, team creation, cross-account isolation, assignment, completion and shared display");
} finally {
  await browser?.close();
  server.kill();
  await db.$disconnect();
}
