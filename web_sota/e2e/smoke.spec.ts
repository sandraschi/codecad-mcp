import { test, expect } from "@playwright/test";

test.describe("Fleet Audit", () => {
  test("Backend health", async ({ request }) => {
    const resp = await request.get(`${"http://127.0.0.1:11082"}/api/health`);
    expect(resp.status()).toBe(200);
    const body = await resp.json();
    expect(body.status).toBe("ok");
    expect(body.tool_count).toBeGreaterThanOrEqual(5);
  });

  test("Frontend loads without console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto("/", { timeout: 30000 });
    await page.waitForTimeout(3000);
    await expect(page.locator("#root")).toBeAttached();
    expect(errors).toEqual([]);
  });

  test("Dashboard shows KPIs", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-tools")).toBeVisible();
    await expect(page.getByTestId("kpi-server")).toBeVisible();
  });

  test("Domain pages render", async ({ page }) => {
    for (const route of ["/parts", "/create", "/export", "/render", "/library", "/tools", "/chat", "/settings", "/help", "/logs"]) {
      await page.goto(route);
      await expect(page.locator("#root")).toBeAttached();
    }
  });

  test("Create a box via the bridge", async ({ page }) => {
    await page.goto("/create");
    await page.getByTestId("input-source").fill("from build123d import *\nresult = Box(20, 10, 5)");
    await page.getByTestId("run-create").click();
    await expect(page.locator("pre")).toContainText("watertight", { timeout: 90000 });
  });
});
