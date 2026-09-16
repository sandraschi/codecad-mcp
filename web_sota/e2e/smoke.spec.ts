import { expect, test } from "@playwright/test";

const BACKEND = "http://127.0.0.1:11082";

/** Every route the sidebar exposes - keep in sync with src/App.tsx. */
const ROUTES: [string, string][] = [
  ["/", "dashboard"],
  ["/parts", "parts-page"],
  ["/create", "create-page"],
  ["/export", "export-page"],
  ["/render", "render-page"],
  ["/library", "library-page"],
  ["/tools", "tools-page"],
  ["/skills", "skills-page"],
  ["/inbox", "inbox-page"],
  ["/apps", "apps-page"],
  ["/chat", "chat-page"],
  ["/settings", "settings-page"],
  ["/help", "help-page"],
  ["/logs", "logs-page"],
];

test.describe("codecad-mcp webapp", () => {
  test("backend health and capabilities", async ({ request }) => {
    const health = await request.get(`${BACKEND}/api/health`);
    expect(health.status()).toBe(200);
    const hb = await health.json();
    expect(hb.status).toBe("ok");
    expect(hb.tool_count).toBeGreaterThanOrEqual(8);

    const caps = await request.get(`${BACKEND}/api/capabilities`);
    expect(caps.status()).toBe(200);
    const cb = await caps.json();
    expect(cb.tool_surface.total).toBeGreaterThanOrEqual(8);
    expect(cb.tool_surface.portmanteau_tools).toContain("codecad_admin");
    expect(cb.runtime.transport).toBe("dual");
  });

  test("frontend loads without console errors", async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    page.on("pageerror", (e) => errors.push(String(e)));

    await page.goto("/", { timeout: 30000 });
    await expect(page.getByTestId("dashboard")).toBeVisible({ timeout: 30000 });
    expect(errors).toEqual([]);
  });

  test("dashboard shows real KPIs (not MOCK) once the backend answers", async ({
    page,
  }) => {
    await page.goto("/");
    await expect(page.getByTestId("kpi-tools")).toBeVisible();
    await expect(page.getByTestId("kpi-parts")).toBeVisible();
    await expect(page.getByTestId("kpi-server")).toBeVisible();
    // MOCK badges must clear when /api/capabilities succeeds
    await expect(page.getByTestId("mock-badge")).toHaveCount(0, {
      timeout: 15000,
    });
  });

  test("every sidebar route renders its page", async ({ page }) => {
    for (const [route, testId] of ROUTES) {
      await page.goto(route);
      await expect(page.getByTestId(testId)).toBeVisible({ timeout: 20000 });
    }
  });

  test("help page exposes horizontal tabs", async ({ page }) => {
    await page.goto("/help");
    await expect(page.getByTestId("help-tabs")).toBeVisible();
    for (const tab of [
      "overview",
      "getting-started",
      "tools",
      "depot",
      "build123d",
      "troubleshooting",
      "docs",
    ]) {
      await expect(page.getByTestId(`help-tab-${tab}`)).toBeVisible();
    }
    await page.getByTestId("help-tab-build123d").click();
    await expect(page.getByTestId("build123d-card")).toBeVisible();
  });

  test("chat page exposes the required controls", async ({ page }) => {
    await page.goto("/chat");
    for (const id of [
      "chat-page",
      "chat-controls",
      "chat-messages",
      "chat-input",
      "chat-send",
      "chat-export",
      "chat-clear",
      "personality-select",
      "example-prompts",
    ]) {
      await expect(page.getByTestId(id)).toBeVisible();
    }
  });

  test("library exposes templates, not a parts catalogue", async ({ page }) => {
    await page.goto("/library");
    await expect(page.getByTestId("library-tab-templates")).toBeVisible();
    await expect(page.getByTestId("library-pane-templates")).toBeVisible();

    // The list arrives asynchronously from /api/mcp-call; allow for a cold backend.
    await expect(page.getByTestId("template-mounting_plate")).toBeVisible({
      timeout: 30000,
    });
    await expect(page.getByTestId("template-corner_bracket")).toBeVisible();
    await expect(page.getByTestId("template-t_slot_profile")).toBeVisible();

    // commodity hardware must not be offered
    await expect(page.getByTestId("template-hex_bolt_iso4017")).toHaveCount(0);
    await expect(page.getByTestId("template-bearing_608")).toHaveCount(0);
  });

  test("create a box end to end via the UI", async ({ page }) => {
    await page.goto("/create");
    await page
      .getByTestId("input-source")
      .fill("from build123d import *\nresult = Box(20, 10, 5)");
    await page.getByTestId("run-create").click();
    await expect(page.getByTestId("create-success")).toBeVisible({
      timeout: 90000,
    });
    await expect(page.getByTestId("create-success")).toContainText(
      "watertight",
    );
  });

  test("logs page filters", async ({ page }) => {
    await page.goto("/logs");
    await expect(page.getByTestId("logs-page")).toBeVisible();
    await page.getByTestId("logs-search").fill("zzz-no-such-token");
    await expect(page.getByTestId("logs-empty")).toBeVisible({
      timeout: 15000,
    });
  });
});
