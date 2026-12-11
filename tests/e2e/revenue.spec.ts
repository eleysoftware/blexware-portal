import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { ensureTestAdmin, newRunId, testDb } from "../helpers/db";

// Uses the preinstalled Python browser; touches no payment settings.
test("admin opens the Revenue Command Center, adds a prospect, moves it and records an interaction", async () => {
  const name = `Playwright Prospect ${newRunId()}`;
  const dir = `/tmp/browser/revenue-${newRunId()}`;
  mkdirSync(dir, { recursive: true });
  const db = testDb();
  try {
    const admin = await ensureTestAdmin();
    writeFileSync(`${dir}/fixture.json`, JSON.stringify({ admin, name }), { mode: 0o600 });
    copyFileSync("tests/e2e/revenue.browser.py", `${dir}/check.py`);
    console.log(execFileSync("python3", [`${dir}/check.py`, `${dir}/fixture.json`], { encoding: "utf8", timeout: 180_000 }));
    const { data } = await db.from("prospects").select("stage, prospect_interactions(kind, summary)").eq("name", name).single();
    expect(data?.stage).toBe("qualified");
    expect(data?.prospect_interactions).toEqual([{ kind: "meeting", summary: "Discovery call booked for Tuesday" }]);
  } finally {
    rmSync(`${dir}/fixture.json`, { force: true });
    await db.from("prospects").delete().eq("name", name);
  }
});
