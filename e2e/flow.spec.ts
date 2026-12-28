import JsBarcode from "jsbarcode";
import { test, expect } from "@playwright/test";
import { fork, ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
const password = randomBytes(18).toString("hex");
let server: ChildProcess;
test.beforeAll(async () => {
  server = fork("../dev.cjs", [], {
    env: {
      ...process.env,
      PHARMA_TEST: "1",
      VITE_API_BASE: "/api/v1",
      DEMO_PASSWORD: password,
    },
  });
  await Promise.race([
    once(server, "message"),
    once(server, "exit").then(() => {
      throw Error("demo failed");
    }),
  ]);
});
test.afterAll(async () => {
  if (server?.connected) {
    server.send("stop");
    await once(server, "exit");
  }
});
test("local pharmacy browser workflow", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  const text = (name: string) => page.getByText(name, { exact: true }).first();
  const button = (name: string) =>
    page.getByRole("button", { name, exact: true }).first();
  const go = (name: string) =>
    page.getByRole("link", { name, exact: true }).first().click();
  await page.getByPlaceholder("กรอกชื่อผู้ใช้").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "test-results/login.png" });
  await page.getByPlaceholder("กรอกชื่อผู้ใช้").fill("demo-1");
  await page.getByPlaceholder("กรอกรหัสผ่าน").fill(password);
  await button("เข้าสู่ระบบ").click();
  await expect(text("ภาพรวมร้านยา")).toBeVisible();
  await expect(text("สินค้าสมมติ 1")).toBeVisible();
  await page.waitForTimeout(900);
  await page.screenshot({ path: "test-results/dashboard.png" });
  await page.getByLabel("สาขา", { exact: true }).selectOption({ index: 1 });
  await expect(text("ภาพรวมร้านยา")).toBeVisible();
  await page.getByLabel("สาขา", { exact: true }).selectOption({ index: 0 });
  await page.reload();
  await go("สินค้าและยา");
  const camera = async (value: string) => {
    const encoded = { encodings: [] as { data: string }[] };
    JsBarcode(encoded as never, value, {
      format: value.startsWith("885") ? "EAN13" : "CODE128",
    });
    return page.evaluate(
      (bits) => {
        const c = document.createElement("canvas");
        c.width = (bits.length + 48) * 4;
        c.height = 240;
        const ctx = c.getContext("2d")!;
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = "black";
        for (let n = 0; n < bits.length; n++)
          if (bits[n] === "1") ctx.fillRect(96 + n * 4, 0, 4, 240);
        Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
          configurable: true,
          value: async () => {
            const stream = c.captureStream(10);
            Object.assign(window, { testCamera: stream });
            const timer = setInterval(() => {
              ctx.fillRect(96, 0, 4, 240);
              if (!stream.active) clearInterval(timer);
            }, 80);
            return stream;
          },
        });
        return c.toDataURL().split(",")[1];
      },
      encoded.encodings.map((x) => x.data).join(""),
    );
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await camera("8851234567898");
  await button("สแกนค้นหา / เพิ่มสินค้า").click();
  await page.getByRole("dialog",{name:"ไม่พบบาร์โค้ดในทะเบียน"}).getByRole("button",{name:"สินค้าใหม่",exact:true}).click({timeout:15000});
  await expect(page.getByLabel("บาร์โค้ด", { exact: true })).toHaveValue(
    "8851234567898",
    { timeout: 15000 },
  );
  await button("ยกเลิก").click();
  await camera("000WEB01");
  await button("สแกนค้นหา / เพิ่มสินค้า").click();
  await page.getByRole("dialog",{name:"ไม่พบบาร์โค้ดในทะเบียน"}).getByRole("button",{name:"สินค้าใหม่",exact:true}).click({timeout:15000});
  await expect(page.getByLabel("บาร์โค้ด", { exact: true })).toHaveValue(
    "000WEB01",
    { timeout: 15000 },
  );
  await expect
    .poll(() => page.evaluate(() => Reflect.get(window, "testCamera").active))
    .toBe(false);
  await page.setViewportSize({ width: 1440, height: 920 });
  const modal = page.getByRole("dialog");
  await modal.getByLabel("SKU").fill("WEB-01");
  await modal.getByLabel("ชื่อ").fill("สินค้าทดสอบเว็บ");
  await modal.locator("select").first().selectOption({ index: 1 });
  await modal.getByLabel("ขย.9").check();
  await modal.getByLabel("ขย.11").check();
  await modal.getByLabel("หน่วยฐาน").fill("ชิ้น");
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await page.getByLabel("ค้นหารายการ").fill("WEB-01");
  await expect(text("สินค้าทดสอบเว็บ")).toBeVisible();
  await expect(text("ขย.9, ขย.11")).toBeVisible();
  await button("แก้ไข").click();
  await expect(modal.getByLabel("ขย.9")).toBeChecked();
  await modal.getByLabel("ขย.11").uncheck();
  await button("ยืนยัน").click();
  await expect(text("ขย.9")).toBeVisible();
  await go("ประวัติการขาย");
  await button("เครื่องขาย").click();
  await button("เพิ่มเครื่องขาย").click();
  await modal.locator("select").selectOption({
    value: await page.getByLabel("สาขา", { exact: true }).first().inputValue(),
  });
  await modal.getByLabel("รหัส").fill("WEB-TILL");
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await button("กะเงินสด").click();
  await button("เพิ่มกะเงินสด").click();
  await modal.locator("select").selectOption({ label: "WEB-TILL" });
  await modal.getByLabel("เงินเปิดกะ").fill("100");
  await button("ยืนยัน").click();
  await expect(button("ปิดกะ")).toBeVisible();
  await go("ขายหน้าร้าน");
  const scan = async () => {
    const field = page.getByPlaceholder("สแกนบาร์โค้ด แล้วกด Enter");
    await field.fill("DEMO-1");
    await field.press("Enter");
    await expect(button("พักบิล")).toBeEnabled();
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await camera("DEMO-1");
  await button("สแกนเพิ่มลงตะกร้า").click();
  await expect(button("พักบิล")).toBeEnabled({ timeout: 12000 });
  await expect(modal).toHaveCount(0);
  await expect(
    page.getByRole("spinbutton", { name: "จำนวน", exact: true }),
  ).toHaveValue("1");
  await page.setViewportSize({ width: 1440, height: 920 });
  await page.screenshot({ path: "test-results/pos.png" });
  await button("เปิดหน้าต่างขาย").click();
  await expect(button("พักบิล")).toBeDisabled();
  const scan2 = page.locator('input[placeholder^="สแกน"]:visible');
  await scan2.fill("DEMO-1");
  await scan2.press("Enter");
  await button("เพิ่มจำนวน").click();
  await expect(
    page.getByRole("spinbutton", { name: "จำนวน", exact: true }),
  ).toHaveValue("2");
  await expect(button("ชำระเงินสด · F8")).toBeEnabled();
  await page.keyboard.press("F8");
  await expect(modal).toHaveCount(1);
  await modal.getByLabel("รับเงิน").fill("100");
  await button("ยืนยันรายการ").click();
  await expect(modal.getByText(/ใบเสร็จ/)).toBeVisible();
  await button("ปิด").click();
  await button("POS 1").click();
  await expect(
    page.getByRole("spinbutton", { name: "จำนวน", exact: true }),
  ).toHaveValue("1");
  await button("พักบิล").click();
  await expect(text("พักบิลแล้ว")).toBeVisible();
  await go("ประวัติการขาย");
  await button("รายละเอียด").click();
  await text("เปิดบิลพัก").click();
  await button("ชำระเงินสด · F8").click();
  await modal.getByLabel("รับเงิน").fill("20");
  await button("ยืนยันรายการ").click();
  await expect(modal.getByText(/ใบเสร็จ/)).toBeVisible();
  await button("ปิด").click();
  await go("ประวัติการขาย");
  await button("รายละเอียด").click();
  await modal.locator("input[type=checkbox]").first().check();
  await button("คืนรายการที่เลือก").click();
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await button("กะเงินสด").click();
  await button("ปิดกะ").click();
  // Opening 100 + 20 + 10 - 10 refund
  await modal.getByLabel("จำนวนที่นับได้").fill("120");
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await button("ประวัติปิดกะ").click();
  await expect(text("ส่วนต่าง")).toBeVisible();
  await button("กะเงินสด").click();
  await button("เพิ่มกะเงินสด").click();
  await modal.locator("select").selectOption({ label: "WEB-TILL" });
  await modal.getByLabel("เงินเปิดกะ").fill("100");
  await button("ยืนยัน").click();
  await expect(button("ปิดกะ")).toBeVisible();
  await go("คลังสินค้า");
  await camera("DEMO-1");
  await button("สแกนตรวจสต็อก").click();
  await expect(page.getByRole("button", { name: /ล้างตัวกรอง/ })).toBeVisible();
  await button("ปรับ").first().click();
  await modal.getByLabel("จำนวน").fill("1");
  await modal.getByLabel("เหตุผล").fill("qa");
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await go("รายงาน");
  await expect(text("ยอดสุทธิ")).toBeVisible();
  await go("จัดซื้อ");
  await button("เพิ่มใบสั่งซื้อ").click();
  await modal.locator("select").nth(0).selectOption({ index: 1 });
  await modal.locator("select").nth(1).selectOption({ label: "W0" });
  const unit = modal.locator("select").nth(2);
  await camera("000WEB01");
  await button("สแกนหน่วยซื้อ").click();
  await expect(unit.locator("option:checked")).toContainText("สินค้าทดสอบเว็บ");
  await modal.getByLabel("จำนวน").fill("10");
  await modal.getByLabel("ราคาต่อหน่วย").fill("5");
  await button("ยืนยัน").click();
  await button("อนุมัติ").click();
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await expect(button("อนุมัติ")).toHaveCount(0);
  await button("รายละเอียด").click();
  const png = await camera("000WEB01");
  await page.evaluate(() =>
    Object.defineProperty(navigator.mediaDevices, "getUserMedia", {
      configurable: true,
      value: async () => {
        throw new Error("denied");
      },
    }),
  );
  await button("สแกนรับสินค้าตามใบสั่งซื้อ").click();
  await page.locator("input[type=file]").setInputFiles({
    name: "barcode.png",
    mimeType: "image/png",
    buffer: Buffer.from(png, "base64"),
  });
  await expect(modal.getByLabel("จำนวน")).toHaveValue("1.000000");
  await modal.getByLabel("เลขล็อต").fill("BROWSER");
  await modal.getByLabel("หมดอายุ").fill("2080-01-01");
  await modal.getByLabel("จำนวน").fill("2");
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  // New batch receipt: paste a supplier sheet, verify one draft per LOT,
  // confirm physical count, and reopen the posted source-document record.
  await button("รายละเอียด").click();
  await button("รับสินค้ายกลัง / ลังรวมตามใบส่งสินค้า").click();
  await modal.getByText("นำเข้ารายการจาก Excel / ตารางใบส่งสินค้า").click();
  await modal.getByLabel("รายการจาก Excel").fill("000WEB01\t2\tBROWSER-BATCH-A\t2080-01-01\n000WEB01\t3\tBROWSER-BATCH-B\t2080-01-01");
  await button("จับคู่กับใบสั่งซื้อ (แทนที่รายการร่าง)").click();
  await expect(modal.getByLabel("LOT", { exact: true }).nth(1)).toHaveValue("BROWSER-BATCH-B");
  await modal.getByLabel("เลขที่ใบส่งสินค้าจากผู้จำหน่าย").fill("DN-BROWSER-TEST");
  await modal.getByLabel("ตรวจนับสินค้าและตรวจสอบใบส่งสินค้า LOT และวันหมดอายุแล้ว").check();
  await button("ยืนยันรับสินค้าทั้งชุด").click();
  await expect(modal).toHaveCount(0);
  await button("เอกสารตรวจรับสินค้า").click();
  await expect(text("DN-BROWSER-TEST")).toBeVisible();
  await button("รายละเอียด").click();
  await expect(text("BROWSER-BATCH-A")).toBeVisible();
  await expect(text("BROWSER-BATCH-B")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toHaveCount(0);
  await go("รายงาน");
  await button("ขย.9").click();
  await page.getByLabel("สถานที่ซื้อ").selectOption("central");
  await expect(button("พิมพ์ ขย.9")).toBeEnabled();
  await page.getByLabel("เดือนรายงาน").fill("2001-01");
  await expect(button("พิมพ์ ขย.9")).toBeDisabled();
  await page
    .getByLabel("เดือนรายงาน")
    .fill(
      new Date()
        .toLocaleDateString("sv-SE", { timeZone: "Asia/Bangkok" })
        .slice(0, 7),
    );
  await expect(button("พิมพ์ ขย.9")).toBeEnabled();
  await page.emulateMedia({ media: "print" });
  await expect(page.locator(".khay-print")).toBeVisible();
  await expect(page.locator(".khay-print")).toContainText("BROWSER");
  await page.emulateMedia({ media: "screen" });
  await go("คลังสินค้า");
  await button("โอนสินค้า").click();
  await button("เพิ่มโอนสินค้า").click();
  await modal.locator("select").nth(0).selectOption({ label: "W0" });
  await modal.locator("select").nth(1).selectOption({ label: "W1" });
  await modal.locator("select").nth(2).selectOption({ index: 1 });
  await modal.getByLabel("จำนวน").fill("1");
  await button("ยืนยัน").click();
  await button("อนุมัติโอน").click();
  await button("ยืนยัน").click();
  await button("รับโอน").click();
  await button("ยืนยัน").click();
  await expect(modal).toHaveCount(0);
  await expect(button("รับโอน")).toHaveCount(0);
  await page.getByLabel("พื้นที่ทำงาน").selectOption("central");
  await go("ขายส่ง");
  await text("เปิดขายส่ง").click();
  await page.getByLabel("ลูกค้า", { exact: true }).selectOption({ index: 1 });
  await scan();
  await button("ชำระเงินสด · F8").click();
  await modal.getByLabel("รับเงิน").fill("100");
  await button("ยืนยันรายการ").dblclick();
  await expect(modal.getByText(/ใบเสร็จ/)).toHaveCount(1);
  await button("ปิด").click();
  await button("เปลี่ยนธีม").click();
  await expect(page.locator("html")).toHaveClass("dark");
  await button("เปลี่ยนธีม").click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await expect(text("ภาพรวมร้านยา")).toBeVisible();
  await page.waitForTimeout(1000);
  await page.screenshot({ path: "test-results/mobile.png", fullPage: true });
  expect(
    await page.evaluate(() => document.body.scrollWidth <= innerWidth),
  ).toBeTruthy();
  await page.evaluate(() => {
    sessionStorage.refresh = "x".repeat(64);
  });
  await page.reload();
  await expect(page.getByPlaceholder("กรอกชื่อผู้ใช้")).toBeVisible();
  expect(errors).toEqual([]);
});
