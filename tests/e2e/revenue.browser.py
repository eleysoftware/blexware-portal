import asyncio, json, sys
from pathlib import Path
from playwright.async_api import async_playwright, expect

async def main():
    f = json.loads(Path(sys.argv[1]).read_text())
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        page = await (await browser.new_context(viewport={"width":1280,"height":1800})).new_page()
        page.on("pageerror", lambda e: print("PAGEERROR:", e))
        try:
            await page.goto("http://localhost:8080/auth", wait_until="domcontentloaded")
            await expect(page.get_by_test_id("signin-submit")).to_be_enabled()
            await page.get_by_test_id("signin-email").fill(f["admin"]["email"])
            await page.get_by_test_id("signin-password").fill(f["admin"]["password"])
            await page.get_by_test_id("signin-submit").click()
            await expect(page.get_by_role("heading",name="Quote queue",exact=True)).to_be_visible()
            nav = page.get_by_role("navigation",name="Team portal")
            await nav.get_by_role("link",name="Command Center",exact=True).click()
            await expect(page.get_by_test_id("metric-net")).to_contain_text("Net collections")
            await expect(page.get_by_test_id("metric-pipeline")).to_be_visible()
            await expect(page.get_by_test_id("campaign-progress")).to_contain_text("of $20,000 collected")
            await page.screenshot(path=str(Path(sys.argv[1]).parent/"dashboard.png"))
            print("PASS: admin opens the Revenue Command Center")
            await page.get_by_role("link",name="Add prospect",exact=True).click()
            form = page.get_by_role("form",name="Add prospect")
            await form.get_by_label("Name",exact=True).fill(f["name"])
            await form.get_by_label("Business name").fill("Harlow Dental")
            await form.get_by_label("Email").fill("owner@harlow.example")
            await form.get_by_label("Estimated value ($)").fill("12000")
            await form.get_by_label("Win probability (%)").fill("40")
            await form.get_by_role("button",name="Save prospect").click()
            card = page.locator("li[data-testid^='prospect-']").filter(has_text=f["name"])
            await expect(card).to_contain_text("$12,000")
            print("PASS: admin adds a prospect")
            await card.get_by_label("Stage").select_option("qualified")
            await expect(page.get_by_text("Stage updated.")).to_be_visible()
            await expect(card.get_by_label("Stage")).to_have_value("qualified")
            print("PASS: prospect moves through the pipeline")
            await card.get_by_label("Interaction type").select_option("meeting")
            await card.get_by_label("What happened").fill("Discovery call booked for Tuesday")
            await card.get_by_role("button",name="Record interaction").click()
            await expect(card.get_by_text("Discovery call booked for Tuesday")).to_be_visible()
            print("PASS: admin records an interaction")
            await nav.get_by_role("link",name="Command Center",exact=True).click()
            await expect(page.get_by_test_id("stage-qualified")).to_be_visible()
        except Exception:
            print(await page.locator("body").aria_snapshot()); raise
        finally:
            await browser.close()
asyncio.run(main())
