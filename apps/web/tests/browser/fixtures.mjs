import { expect, request, test as base } from "@playwright/test";

import { API_PORT } from "./ports.mjs";

/** Every test also fails on a console error, a page crash or a request to another site. */
export const test = base.extend({
  page: async ({ page, baseURL }, use) => {
    const problems = [];
    page.on("console", (message) => {
      if (message.type() === "error") problems.push(`console: ${message.text()}`);
    });
    page.on("pageerror", (error) => problems.push(`page error: ${error.message}`));
    page.on("request", (sent) => {
      const url = new URL(sent.url());
      if (url.protocol.startsWith("http") && url.origin !== baseURL) problems.push(`outside request: ${url.origin}`);
    });
    await use(page);
    expect(problems).toEqual([]);
  },
});

export { expect };

/** Opens a page and waits until React has taken over, so taps reach real handlers. */
export async function open(page, path) {
  const response = await page.goto(path);
  await hydrated(page);
  return response;
}

export async function hydrated(page) {
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll("button")].find((node) => node.textContent.includes("Display"));
    return button && Object.keys(button).some((key) => key.startsWith("__reactProps"));
  });
}

/** A fixture-backed API answer, so expected numbers are never typed into a test. */
export async function api(path) {
  // The throwaway certificate is trusted by the web server only, not by this client.
  const client = await request.newContext({ ignoreHTTPSErrors: true });
  const response = await client.get(`https://127.0.0.1:${API_PORT}/v1/companies${path}`);
  expect(response.ok()).toBe(true);
  const body = await response.json();
  await client.dispose();
  return body;
}

/** The step-by-step chart that is showing at this screen size. */
export const chart = (page) => page.locator("[data-play]").filter({ visible: true });

export async function expectStep(page, status, step) {
  await expect(chart(page)).toHaveAttribute("data-play", status);
  await expect(chart(page)).toHaveAttribute("data-step", String(step));
}

/** In view → step 1 starts → Next to the end → Replay goes back to step 1. */
export async function playThroughAndReplay(page, steps = 3) {
  const next = page.getByRole("button", { name: "Next", exact: true });

  await chart(page).evaluate((node) => node.scrollIntoView({ block: "center" }));
  await expectStep(page, "playing", 1);
  for (let step = 2; step <= steps; step += 1) {
    await next.tap();
    await expectStep(page, step === steps ? "done" : "playing", step);
  }
  await expect(next).toHaveCount(0);

  await page.getByRole("button", { name: "Replay the animation" }).filter({ visible: true }).tap();
  await expectStep(page, "playing", 1);
  await expect(next).toBeVisible();
}
