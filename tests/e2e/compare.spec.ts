import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Save a design and compare later edits against it. */

const section = (page: Page) => page.getByTestId("compare");

async function expand(page: Page, isMobile: boolean) {
  if (isMobile) await page.getByRole("region", { name: "Details" }).getByRole("button", { name: "Expand panel" }).click();
}

async function say(page: Page, text: string) {
  const bar = page.getByRole("textbox", { name: "Command" });
  await bar.fill(text);
  await bar.press("Enter");
}

test("save, change, compare, reload, stop", async ({ page, isMobile }) => {
  await page.goto("/b/new?template=three-tier");
  await expect(page.locator(".react-flow__node")).toHaveCount(7);
  await expand(page, isMobile);
  await section(page).getByRole("button", { name: "Save this design to compare" }).click();
  await expect(section(page).getByRole("heading", { name: "Compare" })).toBeFocused();
  await expect(section(page)).toContainText("No changes since you saved this design.");

  // Traffic is not a design change.
  await say(page, "send 40k requests a second");
  await expect(section(page)).toContainText("No changes since you saved this design.");

  await say(page, "Shard Postgres into two.");
  await expect(page.getByTestId("compare-success")).toContainText("better");
  await expect(page.getByTestId("compare-cost")).toContainText("worse");
  await expect(section(page)).toContainText("Changed: Postgres (primary)");

  const results = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .exclude(".react-flow__handle")
    .analyze();
  const blocking = results.violations.filter((v) => v.impact === "serious" || v.impact === "critical");
  expect(blocking.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);

  // Board writes are debounced.
  await page.waitForTimeout(800);
  await page.reload();
  await expand(page, isMobile);
  await expect(page.getByTestId("compare-success")).toContainText("better");

  await section(page).getByRole("button", { name: "Stop comparing" }).click();
  await expect(section(page).getByRole("button", { name: "Save this design to compare" })).toBeVisible();
});
