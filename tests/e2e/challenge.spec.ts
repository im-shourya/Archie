import { expect, test, type Page } from "@playwright/test";

/** "Fix this broken system" challenges: graded by the simulator, no AI call. */

const panel = (page: Page) => page.getByTestId("challenge");

async function open(page: Page, id: string, isMobile: boolean) {
  await page.goto(`/b/new?challenge=${id}`);
  await expect(page).toHaveURL(/\/b\/[0-9a-z]+$/);
  if (isMobile) await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(panel(page)).toBeVisible();
}

async function say(page: Page, text: string) {
  const bar = page.getByRole("textbox", { name: "Command" });
  await bar.fill(text);
  await bar.press("Enter");
}

test("pick, predict, take a hint, fix, and keep progress after a reload", async ({ page, isMobile }) => {
  await page.goto("/interview");
  await page.getByRole("link", { name: /Checkout stalls at lunchtime/ }).click();
  await expect(page).toHaveURL(/\/b\/[0-9a-z]+$/);
  if (isMobile) await page.getByRole("button", { name: "Expand panel" }).click();

  // Nothing gives the answer away before the guess.
  await expect(panel(page)).toContainText("what fails first?");
  await expect(page.getByTestId("slo-count")).toHaveCount(0);
  await panel(page).getByRole("button", { name: "Orders DB" }).click();
  await expect(page.getByTestId("prediction")).toContainText("You chose Orders DB. Shop API fails first");
  await expect(page.getByTestId("check-kept")).toHaveAttribute("data-state", "pass");
  await expect(page.getByTestId("check-availability")).toHaveAttribute("data-state", "fail");

  await panel(page).getByRole("button", { name: "Show a hint (3 left)" }).click();
  await expect(panel(page).getByRole("listitem").filter({ hasText: "Compare how much traffic" })).toBeFocused();

  await say(page, "seven replicas of the shop api");
  await expect(page.getByTestId("solved")).toContainText("Solved with 1 hint");

  // Board writes are debounced.
  await page.waitForTimeout(800);
  await page.reload();
  if (isMobile) await page.getByRole("button", { name: "Expand panel" }).click();
  await expect(page.getByTestId("solved")).toContainText("Solved with 1 hint");
  await expect(page.getByTestId("prediction")).toBeVisible();
});

test("undoing the fix makes it unsolved again", async ({ page, isMobile }) => {
  await open(page, "link-shortener", isMobile);
  // Nothing overloads here, so there is no guess to make.
  await expect(page.getByTestId("check-spof")).toHaveAttribute("data-state", "fail");
  await say(page, "two replicas of the load balancer");
  await expect(page.getByTestId("solved")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).first().click();
  await expect(page.getByTestId("solved")).toHaveCount(0);
  await expect(page.getByTestId("check-spof")).toHaveAttribute("data-state", "fail");
});

test("removing part of the system does not count as a fix", async ({ page, isMobile }) => {
  await open(page, "booking-site", isMobile);
  await say(page, "remove the bookings db");
  await expect(page.getByTestId("check-kept")).toContainText("Bookings DB was removed");
  await expect(page.getByTestId("solved")).toHaveCount(0);
});

test("an unknown challenge says so and links back", async ({ page }) => {
  await page.goto("/b/new?challenge=nope");
  await expect(page.getByText("There is no challenge with that name.")).toBeVisible();
  await expect(page.getByRole("link", { name: "See all problems and challenges" })).toHaveAttribute("href", "/interview");
});
