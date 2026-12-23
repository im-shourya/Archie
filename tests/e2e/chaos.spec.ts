import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** The chaos panel: break things, see the effect, put them back. */

async function openChaos(page: Page, isMobile: boolean) {
  await page.goto("/b/new?template=three-tier");
  await expect(page.locator(".react-flow__node")).toHaveCount(7);
  if (isMobile) await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole(isMobile ? "menuitem" : "button", { name: "Chaos" }).click();
  await expect(page.getByRole("heading", { name: "Chaos" })).toBeFocused();
}

test("slow, fail and cut, then clear everything", async ({ page, isMobile }) => {
  await openChaos(page, isMobile);
  const component = page.getByRole("group", { name: "Component" });
  await component.getByLabel("Which").selectOption({ label: "API" });
  await component.getByLabel("Slowed").selectOption("2");
  await component.getByLabel("Failing").selectOption("0.1");
  await expect(page.getByTestId("node-api")).toContainText("slowed ×2");
  await expect(page.getByTestId("node-api")).toContainText("fails 10%");

  await page.getByRole("button", { name: "Cut connection" }).click();
  await expect(page.locator(".react-flow").getByText("✕ Cut")).toHaveCount(1);
  await expect(page.getByRole("button", { name: "Reconnect" })).toBeVisible();

  await page.getByRole("button", { name: "Clear all faults" }).click();
  await expect(page.getByText("Nothing is broken.")).toBeVisible();
  await expect(page.getByTestId("node-api")).not.toContainText("slowed");
  await expect(page.locator(".react-flow").getByText("✕ Cut")).toHaveCount(0);
});

for (const scheme of ["light", "dark"] as const) {
  test(`axe: chaos panel with faults, ${scheme}`, async ({ page, isMobile }) => {
    await page.addInitScript((theme) => localStorage.setItem("archie.theme", theme), scheme);
    await openChaos(page, isMobile);
    await page.getByRole("button", { name: "Cut connection" }).click();
    await page.getByRole("button", { name: /^Kill / }).click();
    // The half-open sheet clips the form; audit it fully shown.
    if (isMobile) {
      await page.getByRole("button", { name: "Expand panel" }).click();
      await page.waitForTimeout(500); // the sheet's slide
      await page.getByRole("heading", { name: "Chaos" }).scrollIntoViewIfNeeded();
    }
    const axe = new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .exclude(".react-flow__handle");
    // The fully open sheet covers the canvas and its controls on purpose.
    if (isMobile) axe.exclude(".react-flow__controls");
    const results = await axe.analyze();
    const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
    expect(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  });
}

test("assign zones in the Inspector, then kill one", async ({ page, isMobile }) => {
  await openChaos(page, isMobile);
  await expect(page.getByText("No component has a zone yet.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "Close chaos" }).click();

  await page.getByTestId("node-api").click();
  if (isMobile) await page.getByRole("button", { name: "Expand panel" }).click();
  await page.getByRole("group", { name: "Zone or region" }).getByLabel("A").check();
  await expect(page.getByTestId("node-api")).toContainText("zone A");

  if (isMobile) await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole(isMobile ? "menuitem" : "button", { name: "Chaos" }).click();
  await page.getByRole("button", { name: "Kill zone A" }).click();
  await expect(page.getByTestId("node-api")).toContainText("down");
  await page.getByRole("button", { name: "Restore zone A" }).click();
  await expect(page.getByTestId("node-api")).not.toContainText("down");
});
