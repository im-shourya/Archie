import { expect, test, type Page } from "@playwright/test";

/** Traffic sliders and the breaking point. */

async function open(page: Page, isMobile: boolean) {
  await page.goto("/b/new?template=three-tier");
  await expect(page.locator(".react-flow__node")).toHaveCount(7);
  if (isMobile) await page.getByRole("button", { name: "Expand panel" }).click();
}

test("one drag of a slider is one change, and one undo restores it", async ({ page, isMobile }) => {
  await open(page, isMobile);
  const slider = page.getByRole("slider", { name: "Reads" });
  const text = () => slider.getAttribute("aria-valuetext");
  await slider.scrollIntoViewIfNeeded();
  const before = await text();
  const box = (await slider.boundingBox())!;
  await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2, { steps: 5 });
  await page.mouse.move(box.x + box.width * 0.3, box.y + box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(text).not.toBe(before);

  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect.poll(text).toBe(before);
  // Nothing left to undo: the whole drag was one step.
  await expect(page.getByRole("button", { name: "Undo" }).first()).toBeDisabled();
});

test("the breaking point names the first component to give way", async ({ page, isMobile }) => {
  await open(page, isMobile);
  await expect(page.getByTestId("breaking-point")).toContainText("First to fail: Postgres");
});

test("follow one request shows each step with its time", async ({ page, isMobile }) => {
  await open(page, isMobile);
  await page.getByRole("button", { name: "Follow one request" }).click();
  const steps = page.getByTestId("trace").getByRole("listitem");
  await expect(steps.first()).toContainText("ms");
  await page.getByRole("combobox", { name: "Request" }).selectOption("write");
  await expect(steps.filter({ hasText: "Postgres" })).toHaveCount(1);
});
