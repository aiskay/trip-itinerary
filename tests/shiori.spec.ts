import { expect, test, type Page, type Route } from "@playwright/test";
import { applyOp, EMPTY_EDITS, isOp } from "../src/lib/cost-edits.ts";

/*
 * Checks every trip must pass. They read dates from the page (data-date on the day tabs),
 * so they work for any trips/<repo>/<slug>/ without changes.
 * Screenshots go to artifacts/<width>-<view>.png for the visual review.
 */

const VIEWS = [
  { hash: "#plan/1", name: "plan" },
  { hash: "#map/all", name: "map" },
  { hash: "#bookings", name: "bookings" },
  { hash: "#guide", name: "guide" },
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

async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow, "horizontal scroll").toBeLessThanOrEqual(0);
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

    await expectNoHorizontalScroll(page);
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
      .locator('nav a, [role="tab"], button, a.inline-flex, a.hit, a.more, label:has(input)')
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

/**
 * Swipes across the day's plan with touch events (Playwright has no swipe). They are sent at
 * once, so whatever the page does with them has happened when this resolves.
 */
async function swipe(
  page: Page,
  dx: number,
  { dy = 0, from }: { dy?: number; from?: number } = {},
) {
  await page.locator("#day-panel").evaluate(
    (panel, [dx, dy, from]) => {
      const target = panel.querySelector("header") ?? panel;
      const x = from ?? window.innerWidth / 2 - dx / 2;
      const y = 200;
      const touch = (clientX: number, clientY: number) =>
        new Touch({ identifier: 1, target, clientX, clientY });
      const fire = (type: string, changed: Touch, touches: Touch[]) =>
        target.dispatchEvent(
          new TouchEvent(type, {
            bubbles: true,
            cancelable: true,
            touches,
            targetTouches: touches,
            changedTouches: [changed],
          }),
        );
      const a = touch(x, y);
      const b = touch(x + dx, y + dy);
      fire("touchstart", a, [a]);
      fire("touchmove", b, [b]);
      fire("touchend", b, []);
    },
    [dx, dy, from] as const,
  );
}

test("on phones, swiping the day's plan sideways moves to the next or previous day", async ({
  page,
}, info) => {
  test.skip(info.project.name === "1440", "PCs have no touch screen");
  await page.goto("./#plan/2");
  const panel = page.getByRole("tabpanel");
  await expect(panel).toContainText("2日目");

  if (info.project.name === "768") {
    // Tablets keep the page still; the day bar and the route map move between days.
    await swipe(page, -150);
    await expect(page).toHaveURL(/#plan\/2$/);
    return;
  }

  await swipe(page, -150);
  await expect(page).toHaveURL(/#plan\/3$/);
  await expect(panel).toContainText("3日目");
  await swipe(page, 150);
  await expect(page).toHaveURL(/#plan\/2$/);

  // Not a sideways swipe: mostly vertical, too short, or from the screen edge (Safari's back).
  await swipe(page, -150, { dy: 120 });
  await swipe(page, -40);
  await swipe(page, 150, { from: 10 });
  await expect(page).toHaveURL(/#plan\/2$/);

  // Nothing before the first day.
  await page.goto("./#plan/1");
  await swipe(page, 150);
  await expect(page).toHaveURL(/#plan\/1$/);
});

test("the day bar stays while stepping through days, with each day's top just below it", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "the bar is the same on phones and tablets");
  const days = (await tripDates(page)).length;
  test.skip(days < 3, "needs three days to step twice");
  await page.goto("./#plan/1");
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const next = page.getByRole("button", { name: "次の日" });
  const head = page.locator("#day-panel > header");
  for (const day of [2, 3]) {
    await expect(next).toBeInViewport();
    await next.click();
    await expect(page).toHaveURL(new RegExp(`#plan/${day}$`));
    await expect(head).toBeInViewport();
    const hidden = await head.evaluate((el) => {
      const box = el.getBoundingClientRect();
      return !el.contains(document.elementFromPoint(box.left + box.width / 2, box.top + 2));
    });
    expect(hidden, "the day's top is hidden behind the bar").toBe(false);
  }
});

test("opens on today's day during the trip", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "date logic does not depend on width");
  const dates = await tripDates(page);
  const index = Math.min(2, dates.length - 1);
  await page.clock.setFixedTime(noonUtc(dates[index]));
  await page.goto("./");
  const tab = page.getByRole("tab").nth(index);
  await expect(tab).toHaveAttribute("aria-selected", "true");
  await expect(tab).toContainText("Today");
  await expect(page.locator(".hero-today")).toContainText(`Day ${index + 1} of ${dates.length}`);
});

test("counts down before the trip", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "date logic does not depend on width");
  const [first] = await tripDates(page);
  const before = noonUtc(first);
  before.setUTCDate(before.getUTCDate() - 30);
  await page.clock.setFixedTime(before);
  await page.goto("./");
  await expect(page.getByText("30 days to go")).toBeVisible();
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

test("guides open from the list and link back to the day they are visited", async ({
  page,
}, info) => {
  const errors = collectErrors(page);
  await page.goto("./#guide");
  const cards = page.locator("main a[href^='#guide/']");
  test.skip((await cards.count()) === 0, "this trip has no guides");
  const count = await cards.count();
  for (let i = 0; i < count; i++) {
    await page.goto("./#guide");
    await cards.nth(i).click();
    await expect(page).toHaveURL(/#guide\/.+/);
    for (const name of ["背景と歴史", "見どころ", "回り方"]) {
      await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
    }
    await expectNoHorizontalScroll(page);
    await page.screenshot({
      path: `artifacts/${info.project.name}-guide-${i + 1}.png`,
      fullPage: true,
    });
  }
  // From a guide back to its day, where the stop links to the guide again.
  const day = page.locator("main a[href^='#plan/']").first();
  if ((await day.count()) > 0) {
    await day.click();
    await expect(page).toHaveURL(/#plan\/\d+/);
    await expect(page.getByRole("link", { name: "ガイドを読む" }).first()).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test("a flight that lands the next day is drawn again before the arrival", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "layout does not depend on width");
  const dates = await tripDates(page);
  // Find a day whose first row is a flight leg (the overnight flight carried over).
  for (let n = 2; n <= dates.length; n++) {
    await page.goto(`./#plan/${n}`);
    const first = page.locator("#day-panel ol > li").first();
    if ((await first.getAttribute("class"))?.includes("leg-air")) {
      await expect(first).toContainText("を出発");
      await expect(page.locator("#day-panel ol > li").nth(1)).toContainText("到着");
      return;
    }
  }
  test.skip(true, "this trip has no flight that lands on a later day");
});

test("packing list items can be added and removed, and stay after reload", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "the packing list does not depend on width");
  await page.goto("./#info");
  const items = page.locator("section[aria-labelledby=packing-heading] ul > li");
  test.skip((await items.count()) === 0, "this trip has no packing list");
  const before = await items.count();

  await page.getByRole("textbox", { name: "追加する持ち物" }).fill("テスト用の持ち物");
  await page
    .locator("section[aria-labelledby=packing-heading]")
    .getByRole("button", { name: "追加", exact: true })
    .click();
  await expect(items).toHaveCount(before + 1);
  await page.getByRole("checkbox", { name: "テスト用の持ち物" }).check();

  const first = (await items.first().innerText()).trim();
  await page.getByRole("button", { name: `「${first}」を削除` }).click();
  await expect(items).toHaveCount(before);

  await page.reload();
  await expect(page.getByRole("checkbox", { name: "テスト用の持ち物" })).toBeChecked();
  await expect(page.getByRole("checkbox", { name: first })).toHaveCount(0);

  await page.getByRole("button", { name: "初期の持ち物に戻す" }).click();
  await expect(page.getByRole("checkbox", { name: first })).toHaveCount(1);
});

test("packing and cost lists can be reordered with the handle", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "reordering does not depend on width");
  await page.goto("./#info");
  for (const heading of ["packing-heading", "costs-heading"]) {
    const section = page.locator(`section[aria-labelledby=${heading}]`);
    if ((await section.count()) === 0) continue;
    const handles = section.getByRole("button", { name: /を並び替え/ });
    test.skip((await handles.count()) < 2, "needs two items to reorder");
    const second = await handles.nth(1).getAttribute("aria-label");
    // Keyboard: the second item moves to the top, and the handle keeps focus.
    await handles.nth(1).focus();
    await page.keyboard.press("ArrowUp");
    await expect(handles.first()).toHaveAttribute("aria-label", second!);
    await expect(handles.first()).toBeFocused();
    await page.reload();
    await expect(handles.first()).toHaveAttribute("aria-label", second!);
  }
});

/** The cost list rows and its add form. */
function costs(page: Page) {
  const section = page.locator("section[aria-labelledby=costs-heading]");
  return {
    section,
    rows: section.locator("tbody > tr"),
    add: async (label: string, amount: string) => {
      await section.getByRole("textbox", { name: "追加する費用の項目" }).fill(label);
      await section.getByRole("textbox", { name: "金額" }).fill(amount);
      await section.getByRole("button", { name: "追加", exact: true }).click();
    },
  };
}

test("costs: without the Worker, edits stay on this device", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "the cost list does not depend on width");
  await page.goto("./#info");
  const { section, rows, add } = costs(page);
  test.skip((await section.count()) === 0, "this trip has no costs");
  await expect(section).toContainText("この端末にだけ保存");
  const before = await rows.count();

  await add("テスト用の費用", "1,200");
  await expect(rows).toHaveCount(before + 1);
  const first = (await rows.first().locator("th").innerText()).split("\n")[0];
  await section.getByRole("button", { name: `「${first}」を削除` }).click();
  await expect(rows).toHaveCount(before);

  await page.reload();
  await expect(section.getByRole("rowheader", { name: "テスト用の費用" })).toBeVisible();
  await section.getByRole("button", { name: "初期の費用に戻す" }).click();
  await expect(rows).toHaveCount(before + 1);
});

test("costs: with the Worker, everyone edits one list; offline it is read-only", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "the cost list does not depend on width");
  // Stand-in for worker/index.ts: one list held in the test, shared by every page load, edited
  // by the same applyOp as the Worker's.
  let shared = EMPTY_EDITS;
  let online = true;
  await page.route("**/api/costs", async (route) => {
    if (!online) return route.abort("internetdisconnected");
    const request = route.request();
    if (request.method() === "POST") {
      const op: unknown = request.postDataJSON();
      if (isOp(op)) shared = applyOp(shared, op);
    }
    await route.fulfill({ json: shared });
  });

  await page.goto("./#info");
  const { section, rows, add } = costs(page);
  test.skip((await section.count()) === 0, "this trip has no costs");
  await expect(section).toContainText("同行者全員に反映");
  const before = await rows.count();
  await add("みんなの費用", "50");
  await expect(rows).toHaveCount(before + 1);
  expect(JSON.stringify(shared)).toContain("みんなの費用");

  online = false;
  await page.reload();
  await expect(section).toContainText("最後に読み込んだ一覧");
  await expect(section.getByRole("rowheader", { name: "みんなの費用" })).toBeVisible();
  await expect(section.getByRole("button", { name: "追加", exact: true })).toHaveCount(0);
});

/** The smallest file browsers take as a PDF. */
const PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\ntrailer << /Root 1 0 R >>\n%%EOF\n",
);

test("vouchers: a link and a file stay on this device without the Worker", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "vouchers do not depend on width");
  await page.goto("./#bookings");
  const card = page.locator("li[id^='booking-']").first();
  await expect(page.locator("#bookings-heading + .note")).toContainText("この端末にだけ保存");

  const fileInput = card.locator("input[type=file]");
  const addVoucher = async (label: string, fill: () => Promise<void>) => {
    await card.getByRole("button", { name: /バウチャー・QR を追加/ }).click();
    await card.getByRole("textbox", { name: "名前" }).fill(label);
    await fill();
    await card.getByRole("button", { name: "追加", exact: true }).click();
    // 保存が終わってから次へ進む（reload で書き込みが途切れないように）。
    await expect(card.getByRole("status")).toHaveText(`「${label}」を追加した`);
  };
  await addVoucher("テストの QR", async () => {
    const png = await page.screenshot({ clip: { x: 0, y: 0, width: 120, height: 120 } });
    await fileInput.setInputFiles({ name: "qr.png", mimeType: "image/png", buffer: png });
  });
  await addVoucher("テストのリンク", () =>
    card.getByRole("textbox", { name: "リンク" }).fill("https://example.com/voucher"),
  );
  await addVoucher("テストの PDF", () =>
    fileInput.setInputFiles({ name: "voucher.pdf", mimeType: "application/pdf", buffer: PDF }),
  );

  await page.reload();
  await expect(card.getByRole("link", { name: /^テストのリンク/ })).toHaveAttribute(
    "href",
    "https://example.com/voucher",
  );
  await card.getByRole("button", { name: /^テストの QR/ }).click();
  await expect(page.locator("dialog[open] img")).toBeVisible();
  await page.keyboard.press("Escape");

  // PDF は先に読んだ blob へのリンクにする。タップのあとに window.open すると iPhone の Safari が止めるため。
  const pdf = card.getByRole("link", { name: /^テストの PDF/ });
  await expect(pdf).toHaveAttribute("href", /^blob:/);
  await expect(pdf).toHaveAttribute("target", "_blank");
  const href = await pdf.getAttribute("href");
  const type = await page.evaluate(async (url) => (await (await fetch(url!)).blob()).type, href);
  expect(type).toBe("application/pdf");
  // ヘッドレスの Chromium は PDF を表示せずにダウンロードするので、タブが開くことだけを確かめる。
  const [tab] = await Promise.all([page.waitForEvent("popup"), pdf.click()]);
  await tab.close();

  page.once("dialog", (d) => void d.accept());
  await card.getByRole("button", { name: "「テストの QR」を削除" }).click();
  await expect(card.getByRole("button", { name: /^テストの QR/ })).toHaveCount(0);
});

test("vouchers: the Worker without Access sign-in keeps them on the device", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "vouchers do not depend on width");
  await page.route("**/api/vouchers", (route) =>
    route.fulfill({ status: 403, json: { error: "access" } }),
  );
  await page.goto("./#bookings");
  await expect(page.locator("#bookings-heading + .note")).toContainText(
    "閲覧制限を設定すると全員で共有できる",
  );
});

/** Stand-in for worker/index.ts with one shared PDF on the first booking; returns that card. */
async function sharedPdf(page: Page, file: (route: Route) => Promise<void>) {
  await page.goto("./#bookings");
  const card = page.locator("li[id^='booking-']").first();
  const booking = (await card.getAttribute("id"))!.replace(/^booking-/, "");
  await page.route("**/api/vouchers", (route) =>
    route.fulfill({
      json: [
        {
          id: "shared-pdf",
          booking,
          label: "共有の PDF",
          addedAt: "2027-01-01T00:00:00.000Z",
          kind: "file",
          name: "voucher.pdf",
          type: "application/pdf",
          size: PDF.length,
        },
      ],
    }),
  );
  await page.route("**/api/vouchers/*/file", file);
  await page.reload();
  await expect(page.locator("#bookings-heading + .note")).toContainText("同行者全員で共有");
  return card;
}

test("vouchers: a shared PDF is downloaded once and opens as a link", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "vouchers do not depend on width");
  let downloads = 0;
  const card = await sharedPdf(page, async (route) => {
    downloads += 1;
    // 遅らせて、先読みと端末への控え（syncCache）の両方が、取得の途中に同じファイルを求めるようにする。
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.fulfill({ body: PDF, contentType: "application/pdf" });
  });

  // 2 つが同じファイルを別々に取りに行かないこと。
  await expect(card.getByRole("link", { name: /^共有の PDF/ })).toHaveAttribute("href", /^blob:/);
  expect(downloads).toBe(1);
});

test("vouchers: a PDF that could not be read first opens on the next press, keeping focus", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "vouchers do not depend on width");
  let downloads = 0;
  let failed = () => {};
  const firstFailed = new Promise<void>((resolve) => (failed = resolve));
  const card = await sharedPdf(page, async (route) => {
    downloads += 1;
    if (downloads > 1) return route.fulfill({ body: PDF, contentType: "application/pdf" });
    // 遅らせて、先読みと端末への控え（syncCache）の両方が、この失敗する 1 回目を待つようにする。
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.abort("internetdisconnected");
    failed();
  });
  await firstFailed;

  // 先読みが失敗した行はボタンのまま。押すと読み込み、リンクにして、フォーカスもリンクに移す。
  // 失敗がページに届く前に押すと、その 1 回目に合流して「読み込めなかった」になるので、押し直す。
  const button = card.getByRole("button", { name: /^共有の PDF/ });
  const status = card.getByRole("status");
  await expect(async () => {
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(status).toHaveText("「共有の PDF」を読み込んだ。もう一度押すと開く。", {
      timeout: 1_000,
    });
  }).toPass();
  const link = card.getByRole("link", { name: /^共有の PDF/ });
  await expect(link).toBeFocused();

  // 案内どおりもう一度押すと開き、案内は消える。
  const [tab] = await Promise.all([page.waitForEvent("popup"), page.keyboard.press("Enter")]);
  await tab.close();
  await expect(status).toHaveCount(0);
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
  await page.goto("./#plan/1");
  const light = await background();
  await page.emulateMedia({ colorScheme: "dark" });
  expect(await background()).not.toBe(light);
  await page.screenshot({ path: "artifacts/390-plan-dark.png" });
  // Paper is white whatever the device setting.
  await page.emulateMedia({ colorScheme: "dark", media: "print" });
  expect(await background()).toBe("rgb(255, 255, 255)");
});

test("reduced motion turns off the timeline's rise", async ({ page }, info) => {
  test.skip(info.project.name !== "390", "motion does not depend on width");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("./#plan/1");
  const animation = await page
    .locator(".rise > *")
    .first()
    .evaluate((el) => getComputedStyle(el).animationName);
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

test("pressing the shown day again brings its map back to how it opened", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "390", "map behaviour does not depend on width");
  await page.goto("./#map/all");
  await page.getByRole("link", { name: "Daily" }).click();
  await expect(page).toHaveURL(/#map\/.+\/\d+$/);
  await settleMap(page);
  const marker = page.locator(".maplibregl-marker").first();
  test.skip((await marker.count()) === 0, "this day has no stops on the map");
  const at = async () => {
    const box = await marker.boundingBox();
    return box ? [Math.round(box.x), Math.round(box.y)] : [];
  };
  const opened = await at();

  // Zoom in by hand, then press the day that is already shown.
  const canvas = (await page.locator(".maplibregl-canvas").boundingBox())!;
  await page.mouse.move(canvas.x + canvas.width / 3, canvas.y + 100);
  await page.mouse.wheel(0, -600);
  await expect.poll(at).not.toEqual(opened);
  const url = page.url();
  await page
    .getByRole("navigation", { name: "表示する日" })
    .locator('[aria-current="page"]')
    .click();
  await expect(page).toHaveURL(url);
  await expect.poll(at, { timeout: 5000 }).toEqual(opened);
});
