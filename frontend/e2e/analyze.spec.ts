import { expect, test } from "@playwright/test";
import { analyzeSample, expectNoHorizontalScroll, openFromMenu, watchErrors } from "./helpers";

test("analyzes the sample text", async ({ page, isMobile }) => {
  const noErrors = watchErrors(page);
  await analyzeSample(page);

  await expect(page.locator(".verdict-figure")).toContainText(/[+−]\d\.\d\d/);     // tone balance leads the record
  await expect(page.getByTestId("metric-tone_balance")).toHaveCount(0);            // so the strip leaves it out
  // the sample is under 500 words: warned about, and not ranked by its word rates
  await expect(page.getByText(/A short text \(/)).toBeVisible();
  await expect(page.getByTestId("baseline-sentence")).toContainText(/too short to compare/);
  await expect(page.getByTestId("highlighted-text").locator("mark.hostile").first()).toBeVisible();
  await expect(page.getByTestId("highlighted-text").locator("mark.cooperative").first()).toBeVisible();
  await page.getByRole("tab", { name: "Sentences" }).click();
  const sentences = page.locator(".sentence-table");
  await expect(sentences.locator("tbody tr")).toHaveCount(10);
  await expect(sentences.locator("tbody tr").first().locator("mark").first()).toBeVisible();   // the counted words
  // sort by the column heading; a phone shows each row as a block, without headings, and sorts with the menu
  if (isMobile) await page.getByLabel("Sort by").selectOption("negative");
  else await sentences.getByRole("button", { name: "VADER" }).click();
  await expect(sentences.locator("tbody tr").first()).toContainText("−0.");    // a real minus sign
  await expectNoHorizontalScroll(page);
  noErrors();
});

test("reads an uploaded .txt file", async ({ page }) => {
  await page.goto("/");
  await page.locator('input[type="file"]').setInputFiles({
    name: "statement.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("We condemn the illegal blockade. We welcome dialogue and cooperation with all partners."),
  });
  await expect(page.getByRole("textbox", { name: "Text" })).toHaveValue(/illegal blockade/);
  await expect(page.getByText(/Loaded statement\.txt/)).toBeVisible();
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByTestId("metric-hostility")).toBeVisible();
});

test("explains a text that is too short", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Text" }).fill("Thank you.");
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByRole("alert")).toContainText("too short");
});

test("custom dictionaries change the scores and switch off the UN comparison", async ({ page }) => {
  await page.goto("/dictionaries");
  await page.getByRole("textbox", { name: /Hostile terms/ }).fill("sanction*");
  await page.getByRole("button", { name: "Save dictionaries" }).click();
  await expect(page.getByText("Saved in this browser.")).toBeVisible();

  await openFromMenu(page, /^Analyze/);
  await page.getByRole("button", { name: "Use sample text" }).click();
  await page.getByRole("button", { name: "Analyze" }).click();
  await expect(page.getByText(/Custom dictionaries are in use/)).toBeVisible();
  await expect(page.getByText(/1 hostile and \d+ cooperative words/)).toBeVisible();
  await expect(page.getByTestId("baseline-sentence")).toHaveCount(0);

  await page.goto("/dictionaries");
  await page.getByRole("button", { name: "Reset to default" }).click();
  await expect(page.getByText("You are using the default dictionaries.")).toBeVisible();
});
