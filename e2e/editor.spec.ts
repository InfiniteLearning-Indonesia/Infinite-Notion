import {
  type Browser,
  type BrowserContext,
  expect,
  type Page,
  test,
  type WebSocketRoute,
} from "@playwright/test";
import { E2E_COLLAB_PORT, E2E_WEB_URL } from "../playwright.config";
import { createPages, loginAs, purpleTextElements, resetPages } from "./helpers";

// Berbagi workspace dengan pages.spec.ts dan mengosongkan halamannya, jadi dijalankan
// bergantian; proyek "editor" di playwright.config.ts menunggu proyek "halaman" selesai.
test.describe.configure({ mode: "default" });

const editor = (page: Page) => page.locator(".bn-editor");
const titleBox = (page: Page) => page.getByRole("textbox", { name: "Judul halaman" });
const syncStatus = (page: Page) => page.locator("[data-sync-status]");
const collaborators = (page: Page) =>
  page.getByRole("list", { name: "Sedang membuka halaman ini" });

/** Editor terpasang, sudah tersambung, dan tidak ada perubahan yang menunggu dikirim. */
async function expectSaved(page: Page) {
  await expect(syncStatus(page)).toHaveAttribute("data-sync-status", "saved");
}

async function typeInEditor(page: Page, text: string) {
  await editor(page).click();
  await page.keyboard.type(text);
}

/**
 * Menaruh kursor di akhir paragraf yang berisi `text`, lalu memastikan kursornya memang di
 * sana. Label cursor kolaborator bisa muncul dan menggeser tata letak tepat saat klik, jadi
 * kliknya diulang sampai kursor berada di paragraf yang benar.
 */
async function caretAtEndOf(page: Page, text: string) {
  await expect(async () => {
    await editor(page).getByText(text).click();
    await page.keyboard.press("End");
    const inParagraph = await page.evaluate((expected) => {
      const node = window.getSelection()?.anchorNode;
      const block = (node instanceof Element ? node : node?.parentElement)?.closest(
        ".bn-inline-content",
      );
      return block?.textContent?.startsWith(expected) ?? false;
    }, text);
    expect(inParagraph, `kursor di paragraf "${text}"`).toBe(true);
  }).toPass({ timeout: 5000 });
}

/** Browser kedua dengan user lain, sudah login. */
async function secondUser(browser: Browser, name: string) {
  const context = await browser.newContext({ baseURL: E2E_WEB_URL });
  const page = await context.newPage();
  await loginAs(page, name);
  return { context, page };
}

/**
 * Sakelar sambungan ke server collab untuk satu halaman browser. Harus dipasang sebelum
 * halaman dibuka. API tetap terjangkau; hanya WebSocket kolaborasi yang diputus.
 */
async function collabSwitch(page: Page) {
  let online = true;
  const sockets = new Set<WebSocketRoute>();
  await page.routeWebSocket(new RegExp(`localhost:${E2E_COLLAB_PORT}`), (ws) => {
    if (!online) {
      void ws.close();
      return;
    }
    ws.connectToServer();
    sockets.add(ws);
  });
  return {
    async disconnect() {
      online = false;
      for (const ws of sockets) await ws.close();
      sockets.clear();
    },
    reconnect() {
      online = true;
    },
  };
}

/** Error di konsol browser selama satu test; dicetak jika test itu gagal. */
let browserErrors: string[] = [];

test.beforeEach(async ({ page }) => {
  browserErrors = [];
  page.on("pageerror", (error) => browserErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") browserErrors.push(`console: ${message.text()}`);
  });
  page.on("requestfailed", (request) => {
    browserErrors.push(`gagal: ${request.url()} (${request.failure()?.errorText})`);
  });
  await loginAs(page, "Citra Dewi");
  await resetPages(page);
});

test.afterEach(async ({ page }, testInfo) => {
  if (testInfo.status === testInfo.expectedStatus) return;
  const state = await page
    .evaluate(() => ({
      url: location.pathname,
      editor: document.querySelectorAll(".bn-editor").length,
      status: document.querySelector("[data-sync-status]")?.getAttribute("data-sync-status"),
      main: document.querySelector("main")?.textContent?.slice(0, 200),
    }))
    .catch(() => null);
  console.log(`[diagnosa] ${testInfo.title}\n  keadaan: ${JSON.stringify(state)}`);
  for (const error of browserErrors.slice(0, 12)) console.log(`  ${error.slice(0, 400)}`);
});

test.describe("menulis", () => {
  test("isi yang diketik tersimpan dan muncul lagi di browser lain", async ({ page, browser }) => {
    const ids = await createPages(page, "Catatan");
    await page.goto(`/p/${ids.Catatan}`);
    await expectSaved(page);

    await typeInEditor(page, "Paragraf pertama.");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Paragraf kedua.");
    await expect(editor(page)).toContainText("Paragraf pertama.");
    await expectSaved(page);

    // Browser lain tidak punya salinan lokal: isinya pasti datang dari server.
    const other = await secondUser(browser, "Bima Sakti");
    try {
      await other.page.goto(`/p/${ids.Catatan}`);
      await expect(editor(other.page)).toContainText("Paragraf pertama.");
      await expect(editor(other.page)).toContainText("Paragraf kedua.");
    } finally {
      await other.context.close();
    }

    await page.reload();
    await expect(editor(page)).toContainText("Paragraf kedua.");
  });

  test("Enter di judul memindahkan kursor ke isi dokumen", async ({ page }) => {
    await page.goto("/");
    await page
      .getByRole("complementary", { name: "Navigasi" })
      .getByRole("button", { name: "Halaman baru" })
      .click();
    await expect(titleBox(page)).toBeFocused();
    await page.keyboard.type("Rapat senin");
    await expectSaved(page);

    await page.keyboard.press("Enter");
    await page.keyboard.type("Agenda hari ini");
    await expect(editor(page)).toContainText("Agenda hari ini");
    // Judul tidak ikut berubah.
    await expect(titleBox(page)).toHaveValue("Rapat senin");
  });

  test("menu perintah dan petunjuk berbahasa Indonesia", async ({ page }) => {
    const ids = await createPages(page, "Kosong");
    await page.goto(`/p/${ids.Kosong}`);
    await expectSaved(page);

    await editor(page).click();
    // Petunjuk di blok kosong (dipasang BlockNote sebagai aturan CSS) berasal dari kamus
    // Indonesia, bukan bawaan bahasa Inggris.
    const placeholderRules = () =>
      page.evaluate(() =>
        Array.from(document.styleSheets)
          .flatMap((sheet) => {
            try {
              return Array.from(sheet.cssRules).map((rule) => rule.cssText);
            } catch {
              return [];
            }
          })
          .filter((rule) => rule.includes("placeholder-selector"))
          .join("\n"),
      );
    await expect.poll(placeholderRules).toContain("Tulis sesuatu, atau ketik '/' untuk perintah");
    expect(await placeholderRules()).not.toContain("Enter text or type");

    await page.keyboard.type("/");
    const menu = page.locator(".bn-suggestion-menu");
    await expect(menu).toBeVisible();
    await expect(menu).toContainText("Judul 1");
    await expect(menu).toContainText("Daftar centang");
    await expect(menu).not.toContainText("Heading");

    await page.keyboard.type("judul");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Ringkasan");
    const heading = editor(page).locator('[data-content-type="heading"]');
    await expect(heading).toHaveText("Ringkasan");
    // Judul tingkat 1 di dalam dokumen: 30px, tebal (skala design system).
    expect(
      await heading.evaluate((el) => {
        const style = getComputedStyle(el);
        return { size: style.fontSize, weight: style.fontWeight };
      }),
    ).toEqual({ size: "30px", weight: "700" });
  });

  test("tampilan mengikuti design system di tema terang dan gelap, tanpa teks ungu", async ({
    page,
  }) => {
    const ids = await createPages(page, "Tampilan");
    await page.goto(`/p/${ids.Tampilan}`);
    await expectSaved(page);
    await typeInEditor(page, "Teks biasa");

    const look = () =>
      editor(page).evaluate((el) => {
        const style = getComputedStyle(el);
        const body = getComputedStyle(document.body);
        const title = document.querySelector("textarea")?.getBoundingClientRect().left;
        return {
          font: style.fontFamily.includes("Inter"),
          sameColorAsPage: style.color === body.color,
          transparent: style.backgroundColor === "rgba(0, 0, 0, 0)",
          alignedWithTitle: Math.abs(el.getBoundingClientRect().left - (title ?? -99)) < 1,
        };
      });
    const expected = {
      font: true,
      sameColorAsPage: true,
      transparent: true,
      alignedWithTitle: true,
    };
    expect(await look()).toEqual(expected);
    expect(await purpleTextElements(page)).toEqual([]);

    await page.emulateMedia({ colorScheme: "dark" });
    await expect(page.locator("html")).toHaveClass(/dark/);
    await expect(page.locator(".bn-container")).toHaveAttribute("data-color-scheme", "dark");
    expect(await look()).toEqual(expected);
    expect(await purpleTextElements(page)).toEqual([]);
  });
});

test.describe("layar sempit", () => {
  test.use({ viewport: { width: 360, height: 740 } });

  test("halaman dan editor muat di lebar 360px tanpa gulir mendatar", async ({ page }) => {
    const ids = await createPages(page, "Catatan lapangan");
    await page.goto(`/p/${ids["Catatan lapangan"]}`);
    await expectSaved(page);
    await typeInEditor(page, "Kunjungan ke klien berjalan lancar. Tindak lanjut minggu depan.");

    const layout = await page.evaluate(() => {
      const editor = document.querySelector(".bn-editor")?.getBoundingClientRect();
      const title = document.querySelector("textarea")?.getBoundingClientRect();
      return {
        overflow: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        editorLeft: editor?.left,
        editorRight: editor?.right,
        titleLeft: title?.left,
      };
    });
    expect(layout.overflow).toBe(0);
    expect(layout.editorLeft).toBe(24);
    expect(layout.titleLeft).toBe(24);
    expect(layout.editorRight).toBe(360 - 24);
  });
});

test.describe("mengedit bersama", () => {
  let other: { context: BrowserContext; page: Page };

  test.beforeEach(async ({ browser }) => {
    other = await secondUser(browser, "Bima Sakti");
  });

  test.afterEach(async () => {
    await other.context.close();
  });

  test("ketikan, cursor bernama, dan avatar saling terlihat", async ({ page }) => {
    const ids = await createPages(page, "Bersama");
    await page.goto(`/p/${ids.Bersama}`);
    await other.page.goto(`/p/${ids.Bersama}`);
    await expectSaved(page);
    await expectSaved(other.page);

    // Masing-masing melihat siapa yang sedang membuka halaman ini.
    await expect(collaborators(page).getByLabel("Bima Sakti")).toBeVisible();
    await expect(collaborators(other.page).getByLabel("Citra Dewi")).toBeVisible();

    await typeInEditor(page, "Ditulis Citra.");
    await expect(editor(other.page)).toContainText("Ditulis Citra.");

    // Cursor Citra tampil di browser Bima lengkap dengan namanya, berteks putih.
    const cursor = other.page.locator(".bn-collaboration-cursor__label");
    await expect(cursor).toHaveText("Citra Dewi");
    await expect
      .poll(() => cursor.evaluate((el) => getComputedStyle(el).color))
      .toBe("rgb(255, 255, 255)");

    // Bima melanjutkan di baris baru; keduanya berakhir dengan isi yang sama.
    await editor(other.page).click();
    await other.page.keyboard.press("Control+End");
    await other.page.keyboard.press("Enter");
    await other.page.keyboard.type("Ditulis Bima.");
    await expect(editor(page)).toContainText("Ditulis Bima.");
    await expect(page.locator(".bn-collaboration-cursor__label")).toHaveText("Bima Sakti");

    await expectSaved(page);
    await expectSaved(other.page);
    // Isi dokumen saja: label cursor orang lain bukan bagian dari isi.
    const text = (p: Page) =>
      editor(p).evaluate((el) => {
        const copy = el.cloneNode(true) as HTMLElement;
        for (const cursor of copy.querySelectorAll(".bn-collaboration-cursor__base")) {
          cursor.remove();
        }
        return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
      });
    expect(await text(page)).toBe("Ditulis Citra.Ditulis Bima.");
    expect(await text(other.page)).toBe(await text(page));

    // Setelah Bima pergi, avatarnya hilang dari browser Citra.
    await other.page.goto("/");
    await expect(collaborators(page)).toHaveCount(0);
  });

  test("mengetik bersamaan di paragraf berbeda tidak saling menimpa", async ({ page }) => {
    const ids = await createPages(page, "Serentak");
    await page.goto(`/p/${ids.Serentak}`);
    await typeInEditor(page, "Baris A");
    await page.keyboard.press("Enter");
    await page.keyboard.type("Baris B");
    await expectSaved(page);

    await other.page.goto(`/p/${ids.Serentak}`);
    await expect(editor(other.page)).toContainText("Baris B");

    // Citra di akhir baris pertama, Bima di akhir baris kedua; keduanya mengetik serentak.
    await caretAtEndOf(page, "Baris A");
    await caretAtEndOf(other.page, "Baris B");
    await Promise.all([
      page.keyboard.type(" dari Citra", { delay: 15 }),
      other.page.keyboard.type(" dari Bima", { delay: 15 }),
    ]);

    for (const p of [page, other.page]) {
      await expect(editor(p)).toContainText("Baris A dari Citra");
      await expect(editor(p)).toContainText("Baris B dari Bima");
    }
  });
});

test.describe("koneksi putus", () => {
  test("ketikan saat offline tidak hilang dan terkirim setelah tersambung lagi", async ({
    page,
    browser,
  }) => {
    const collab = await collabSwitch(page);
    const ids = await createPages(page, "Offline");
    await page.goto(`/p/${ids.Offline}`);
    await typeInEditor(page, "Sebelum putus.");
    await expectSaved(page);

    const other = await secondUser(browser, "Bima Sakti");
    try {
      await other.page.goto(`/p/${ids.Offline}`);
      await expect(editor(other.page)).toContainText("Sebelum putus.");

      await collab.disconnect();
      await expect(syncStatus(page)).toHaveAttribute("data-sync-status", "offline");
      await expect(syncStatus(page)).toContainText("Offline");

      await page.keyboard.press("Enter");
      await page.keyboard.type("Ditulis saat offline.");
      await expect(editor(page)).toContainText("Ditulis saat offline.");
      // Belum sampai ke orang lain.
      await other.page.waitForTimeout(500);
      await expect(editor(other.page)).not.toContainText("Ditulis saat offline.");

      collab.reconnect();
      await expectSaved(page);
      await expect(editor(other.page)).toContainText("Ditulis saat offline.");
    } finally {
      await other.context.close();
    }
  });

  test("halaman yang pernah dibuka tampil dari salinan lokal walau server collab mati", async ({
    page,
  }) => {
    const collab = await collabSwitch(page);
    const ids = await createPages(page, "Tersimpan lokal");
    await page.goto(`/p/${ids["Tersimpan lokal"]}`);
    await typeInEditor(page, "Isi yang sudah pernah dimuat.");
    await expectSaved(page);

    await collab.disconnect();
    await page.reload();
    // Isi muncul tanpa server collab, dan tetap bisa ditulis.
    await expect(editor(page)).toContainText("Isi yang sudah pernah dimuat.");
    await expect(syncStatus(page)).toHaveAttribute("data-sync-status", "offline");
    await editor(page).click();
    await page.keyboard.press("Control+End");
    await page.keyboard.type(" Tambahan offline.");

    // Reload lagi saat masih offline: tambahan tadi bertahan di perangkat. Penulisan ke
    // IndexedDB tidak seketika, jadi beri jeda sejenak seperti orang sungguhan.
    await page.waitForTimeout(400);
    await page.reload();
    await expect(editor(page)).toContainText("Tambahan offline.");

    collab.reconnect();
    await expectSaved(page);
  });

  test("keluar menghapus salinan lokal dokumen dari perangkat", async ({ page }) => {
    const ids = await createPages(page, "Rahasia kantor");
    await page.goto(`/p/${ids["Rahasia kantor"]}`);
    await typeInEditor(page, "Jangan tertinggal di browser.");
    await expectSaved(page);

    const localDocuments = () =>
      page.evaluate(async () =>
        (await indexedDB.databases())
          .map((db) => db.name ?? "")
          .filter((name) => name.startsWith("infinite-notion:doc:")),
      );
    expect(await localDocuments()).toHaveLength(1);

    await page.getByRole("button", { name: "Menu akun" }).click();
    await page.getByRole("menuitem", { name: "Keluar" }).click();
    await expect(page).toHaveURL(/\/login$/);
    await expect.poll(localDocuments).toEqual([]);
  });
});

test.describe("pemuatan", () => {
  test("kode editor baru diunduh saat link halaman disentuh, bukan saat beranda dibuka", async ({
    page,
  }) => {
    await createPages(page, "Belum dibuka");
    const editorRequests: string[] = [];
    page.on("request", (request) => {
      if (/page-editor|blocknote/i.test(request.url())) editorRequests.push(request.url());
    });

    await page.goto("/");
    const link = page
      .getByRole("complementary", { name: "Navigasi" })
      .getByRole("link", { name: "Belum dibuka" });
    await expect(link).toBeVisible();
    await page.waitForLoadState("networkidle");
    expect(editorRequests).toEqual([]);

    // Menyentuh link sudah cukup untuk mulai mengunduh, sebelum diklik.
    await link.hover();
    await expect.poll(() => editorRequests.length).toBeGreaterThan(0);
    await expect(page).toHaveURL(`${E2E_WEB_URL}/`);
  });
});
