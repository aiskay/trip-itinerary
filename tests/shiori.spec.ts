import { expect, test, type Page } from "@playwright/test";

/*
 * Checks every trip must pass. They read dates from the page (data-date on the day tabs),
 * so they work for any trips/<slug>/ without changes.
 * Screenshots go to artifacts/<width>-<view>.png for the visual review.
 */

const VIEWS = [
  { hash: "#plan/1", name: "plan" },
  { hash: "#map/all", name: "map" },
  { hash: "#bookings", name: "bookings" },
  { hash: "#info", name: "info" },
];

/** The map draws on a canvas after its tiles arrive; give it a moment before judging. */
async function settleMap(page: Page) {
  const canvas = page.locator(".maplibregl-canvas");
  if ((await canvas.count()) === 0) return;
  await expect(canvas.first()).toBeVisible();
  await page.waitForTimeout(2500);
}

/** Noon UTC on a trip date is the same calendar date in any zone between UTC−11 and UTC+11. */
function noonUtc(date: string) {
  return new Date(`${date}T12:00:00Z`);
}

async function tripDates(page: Page) {
  await page.goto("./");
  return page.getByRole("tab").evaluateAll((tabs) => tabs.map((t) => t.getAttribute("data-date")!));
}

function collectErrors(page: Page) {
  const errors: string[] = [];
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

for (const view of VIEWS) {
  test(`${view.name}: no overflow, no console errors`, async ({ page }, info) => {
    const errors = collectErrors(page);
    await page.goto(`./${view.hash}`);
    await expect(page.locator("main")).toBeVisible();
    // Load every lazy image so the full-page screenshot shows the real layout.
    await page.evaluate(() =>
      document.querySelectorAll("img").forEach((img) => (img.loading = "eager")),
    );
    await page.waitForLoadState("networkidle");
    await settleMap(page);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, "horizontal scroll").toBeLessThanOrEqual(0);
    expect(errors).toEqual([]);

    await page.screenshot({
      path: `artifacts/${info.project.name}-${view.name}.png`,
      fullPage: true,
    });
  });
}

test("controls are at least 44px for touch", async ({ page }, info) => {
  test.skip(info.project.name === "1440", "touch sizes matter on phones and tablets");
  for (const view of VIEWS) {
    await page.goto(`./${view.hash}`);
    const small = await page
      .locator('nav a, [role="tab"], button, a.inline-flex, a.hit, label:has(input)')
      .evaluateAll((els) =>
        els
          .filter((el) => el.checkVisibility())
          .map((el) => {
            // `.hit` keeps the chip small and widens the touch area with its ::before.
            const r = el.getBoundingClientRect();
            if (!el.classList.contains("hit")) return { el, r };
            const before = getComputedStyle(el, "::before");
            return {
              el,
              r: {
                width: Math.max(r.width, parseFloat(before.width) || 0),
                height: Math.max(r.height, parseFloat(before.height) || 0),
              },
            };
          })
          .filter(({ r }) => r.width < 44 || r.height < 44)
          .map(
            ({ el, r }) =>
              `${el.textContent?.trim()} (${Math.round(r.width)}×${Math.round(r.height)})`,
          ),
      );
    expect(small, `small targets in ${view.name}`).toEqual([]);
  }
});

test("day tabs work with the keyboard and keep the day in the URL", async ({ page }, info) => {
  test.skip(info.project.name !== "1440", "keyboard behaviour does not depend on width");
  await page.goto("./#plan/1");
  const tabs = page.getByRole("tab");
  await tabs.first().focus();
  await page.keyboard.press("ArrowDown");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toBeFocused();
  await expect(page).toHaveURL(/#plan\/2$/);
  await page.keyboard.press("End");
  await expect(tabs.last()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Home");
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(page.getByRole("tabpanel")).toBeVisible();
});

test("opens on today's day during the trip", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "date logic does not depend on width");
  const dates = await tripDates(page);
  const index = Math.min(2, dates.length - 1);
  await page.clock.setFixedTime(noonUtc(dates[index]));
  await page.goto("./");
  const tab = page.getByRole("tab").nth(index);
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(tab).toContainText("今日");
  await expect(page.getByText(`今日は${index + 1}日目`)).toBeVisible();
});

test("counts down before the trip", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "date logic does not depend on width");
  const [first] = await tripDates(page);
  const before = noonUtc(first);
  before.setUTCDate(before.getUTCDate() - 30);
  await page.clock.setFixedTime(before);
  await page.goto("./");
  await expect(page.getByText("出発まであと30日")).toBeVisible();
  await expect(page.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
});

test("timeline links open the matching booking", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "navigation does not depend on width");
  await page.goto("./#plan/1");
  const link = page.getByRole("link", { name: /予約詳細/ }).first();
  test.skip((await link.count()) === 0, "this trip has no linked bookings on day 1");
  await link.click();
  await expect(page).toHaveURL(/#bookings\/.+/);
  await expect(page.locator("li[id^='booking-']:focus")).toBeVisible();
});

test("works offline after one visit", async ({ page, context }, info) => {
  test.skip(info.project.name !== "1440", "service worker does not depend on width");
  await page.goto("./");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((resolve) =>
        navigator.serviceWorker.addEventListener("controllerchange", resolve, { once: true }),
      );
    }
  });
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.getByRole("tabpanel")).toBeVisible();
  await context.setOffline(false);
});

test("print shows every day and hides controls", async ({ page }, info) => {
  test.skip(info.project.name !== "1440", "print layout does not depend on width");
  await page.goto("./#plan/1");
  const dayCount = await page.getByRole("tab").count();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator('[data-print="day"]:visible')).toHaveCount(dayCount);
  await expect(page.getByRole("navigation")).toBeHidden();
  await page.pdf({ path: "artifacts/print.pdf", format: "A4", printBackground: true });
});

test("follows the device's dark mode, and prints light", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "color scheme does not depend on width");
  const background = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("./#plan/1");
  const dark = await background();
  expect(dark).not.toBe("rgb(255, 255, 255)");
  await page.screenshot({ path: "artifacts/390-plan-dark.png" });
  await page.emulateMedia({ colorScheme: "dark", media: "print" });
  expect(await background()).toBe("rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "light", media: "screen" });
  expect(await background()).toBe("rgb(255, 255, 255)");
});

test("reduced motion turns off the route animation", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "motion does not depend on width");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#plan/1");
  const animation = await page
    .locator(".track")
    .first()
    .evaluate((el) => getComputedStyle(el, "::before").animationName);
  expect(animation).toBe("none");
});

test("map switches areas and opens a stop's bubble", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "map behaviour does not depend on width");
  await page.goto("./#map/all");
  const areas = page.getByRole("navigation", { name: "表示エリア" }).getByRole("link");
  test.skip((await areas.count()) < 2, "this trip has no map areas");
  await areas.nth(1).click();
  await expect(page).toHaveURL(/#map\/(?!all).+$/);
  await expect(areas.nth(1)).toHaveAttribute("aria-current", "page");
  await settleMap(page);
  const stop = page.locator("[aria-labelledby^='map-day-'] button").first();
  await stop.click();
  await expect(stop).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator(".maplibregl-popup").getByRole("link").first()).toBeVisible();
});
