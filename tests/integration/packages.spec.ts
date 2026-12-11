import { createClient } from "@supabase/supabase-js";
import { expect, test } from "@playwright/test";

import { newRunId, testDb } from "../helpers/db";
import { requiredEnv } from "../helpers/env";

// Visitors may read active packages only, and can never change the catalog.
test("visitors see active packages only and cannot write the catalog", async () => {
  const slug = `pw-hidden-${newRunId()}`;
  const { data: hidden, error } = await testDb()
    .from("service_packages")
    .insert({ slug, name: "Hidden test package", active: false, base_price_cents: 100 })
    .select("id")
    .single();
  expect(error).toBeNull();
  try {
    const anon = createClient(requiredEnv("SUPABASE_URL"), process.env["SUPABASE_PUBLISHABLE_KEY"] ?? requiredEnv("VITE_SUPABASE_PUBLISHABLE_KEY"), {
      auth: { persistSession: false },
    });
    const { data: visible } = await anon.from("service_packages").select("slug, active");
    expect(visible?.length ?? 0).toBeGreaterThan(0);
    expect(visible?.every((p) => p.active)).toBe(true);
    expect(visible?.some((p) => p.slug === slug)).toBe(false);

    const insert = await anon.from("service_packages").insert({ slug: `${slug}-anon`, name: "Nope" });
    expect(insert.error).not.toBeNull();
    const update = await anon.from("service_packages").update({ base_price_cents: 1 }).eq("slug", "website-digital-presence").select();
    expect(update.data ?? []).toHaveLength(0);
  } finally {
    await testDb().from("service_packages").delete().eq("id", hidden!.id);
  }
});

test("the Packages page lists the active catalog from the database", async ({ page }) => {
  await page.goto("/packages");
  await expect(page.getByTestId("package-website-digital-presence")).toBeVisible();
  await expect(page.getByTestId("package-website-digital-presence")).toContainText("$1,500");
});
