import { useRef, useState } from "react";
import Decimal from "decimal.js";
import { Button } from "./components/ui";
import { Scanner } from "./scanner";
import { cache, day, errorToast, request, Row, useData, write, useApp } from "./api";
import { Action, BarcodeRegistration } from "./forms";
import { toast } from "sonner";

type Item = {
  line_id: string;
  unit_id: string;
  barcode?: string;
  quantity: string;
  lot: string;
  expires_on: string;
};
const blank = (): Item => ({
  line_id: "",
  unit_id: "",
  quantity: "1",
  lot: "",
  expires_on: "",
});

export function BatchReceiving({
  purchase,
  lines,
  close,
}: {
  purchase: Row;
  lines: Row[];
  close: () => void;
}) {
  const { data: units } = useData("workspace/units");
  const [items, setItems] = useState<Item[]>([blank()]);
  const [documentNumber, setDocumentNumber] = useState(purchase.document_number??"");
  const [documentDate, setDocumentDate] = useState(purchase.document_date??day());
  const [reviewed, setReviewed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [spreadsheet, setSpreadsheet] = useState("");
  const [ocrFile, setOcrFile] = useState<File>();
  const [suggestions, setSuggestions] = useState<Row>();
  const { can } = useApp();
  const [unknown, setUnknown] = useState<{barcode:string;index:number}>();
  const [pricing,setPricing]=useState<string>();
  const lock = useRef(false);
  const key = useRef(crypto.randomUUID());
  const pending = lines.filter((l) => new Decimal(l.remaining).gt(0));
  function change(index: number, patch: Partial<Item>) {
    setItems((old) =>
      old.map((x, i) => (i === index ? { ...x, ...patch } : x)),
    );
    setReviewed(false);
  }
  function base(item: Item) {
    const unit = units?.find((u) => u.id === item.unit_id);
    try {
      return unit && /^\d+(\.\d+)?$/.test(item.quantity)
        ? new Decimal(item.quantity).mul(unit.factor).toFixed()
        : "";
    } catch {
      return "";
    }
  }
  async function scan(index: number, barcode: string) {
    const found = await request("products/scan", { barcode });
    if (!found.found) {
      if (!can("catalog")) throw Error("ไม่พบบาร์โค้ด กรุณาติดต่อผู้มีสิทธิ์จัดการสินค้า");
      setUnknown({barcode,index});
      return;
    }
    const product = found.product;
    const matches = pending.filter((l) => l.product_id === product.id);
    if (matches.length !== 1)
      throw Error(
        "ไม่พบรายการค้างรับที่ตรงกันเพียงรายการเดียว กรุณาเลือกรายการและหน่วยด้วยตนเอง",
      );
    change(index, {
      line_id: matches[0].id,
      unit_id: product.unit_id,
      barcode,
    });
  }
  async function importRows() {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const raw = spreadsheet.trim().split(/\r?\n/);
      if (raw.length > 100 || !spreadsheet.trim())
        throw Error("นำเข้าได้ 1–100 รายการ");
      const next: Item[] = [];
      const lookup = new Map<string, Row>();
      for (const row of raw) {
        const cols = row.split("\t").map((x) => x.trim());
        if (cols.length !== 4)
          throw Error("ต้องมี 4 คอลัมน์: บาร์โค้ด จำนวน LOT วันหมดอายุ");
        const [barcode, quantity, lot, expires_on] = cols;
        if (
          !barcode ||
          !lot ||
          !/^\d+(\.\d{1,6})?$/.test(quantity) ||
          !new Decimal(quantity).gt(0) ||
          !/^\d{4}-\d{2}-\d{2}$/.test(expires_on)
        )
          throw Error("กรุณาตรวจสอบจำนวน LOT และวันที่ในทุกแถว");
        const product =
          lookup.get(barcode) ??
          (await request("products/barcode", { barcode }));
        lookup.set(barcode, product);
        const matches = pending.filter((l) => l.product_id === product.id);
        if (matches.length !== 1)
          throw Error("จับคู่ใบสั่งซื้อไม่ได้อย่างชัดเจน: " + barcode);
        next.push({
          line_id: matches[0].id,
          unit_id: product.unit_id,
          barcode,
          quantity,
          lot,
          expires_on,
        });
      }
      setItems(next);
      setReviewed(false);
      toast.success("นำเข้าฉบับร่างแล้ว โปรดตรวจสอบก่อนรับสินค้า");
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function recognize() {
    if (!ocrFile || lock.current) return;
    lock.current = true;
    setBusy(true);
    setSuggestions(undefined);
    try {
      if (ocrFile.type !== "image/jpeg" || ocrFile.size > 63000)
        throw Error("ใช้ภาพ JPEG ครอปเฉพาะรายการที่อ่านชัดเจน ขนาดไม่เกิน 63 KB");
      const bytes = new Uint8Array(await ocrFile.arrayBuffer());
      const jpeg = btoa(
        Array.from(bytes, (x) => String.fromCharCode(x)).join(""),
      );
      const found = await write("purchases/recognize-document", {
        purchase_id: purchase.id,
        jpeg,
      });
      setSuggestions(found.suggestions);
      setReviewed(false);
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  async function submit() {
    if (lock.current || !reviewed) return;
    lock.current = true;
    setBusy(true);
    try {
      await write(
        "purchases/receive-batch",
        {
          purchase_id: purchase.id,
          document_number: documentNumber,
          document_date: documentDate,
          items,
        },
        "POST",
        key.current,
      );
      await cache.invalidateQueries();
      toast.success("บันทึกการตรวจรับสินค้าทั้งชุดแล้ว");
      close();
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }
  return (
    <>
    <form
      className="linebox"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <h3>ตรวจรับสินค้าหลายรายการ / หลายลัง</h3>
      <p>
        หนึ่งรายการต่อสินค้า หน่วยบรรจุ และ LOT ที่ตรวจนับจริง
        ระบบจะแปลงเป็นหน่วยฐานและบันทึกทั้งชุดพร้อมกัน
      </p>
      <fieldset disabled={busy}>
        <details>
          <summary>นำเข้ารายการจาก Excel / ตารางใบส่งสินค้า</summary>
          <p>
            คัดลอก 4 คอลัมน์ที่คั่นด้วย Tab ไม่มีหัวตาราง: บาร์โค้ด, จำนวนตามหน่วยบาร์โค้ด, LOT,
            วันหมดอายุ YYYY-MM-DD
          </p>
          <textarea
            aria-label="รายการจาก Excel"
            value={spreadsheet}
            onChange={(e) => setSpreadsheet(e.target.value)}
            rows={4}
          />
          <Button
            type="button"
            variant="outline"
            onClick={() => void importRows()}
          >
            จับคู่กับใบสั่งซื้อ (แทนที่รายการร่าง)
          </Button>
        </details>
        <details>
          <summary>AI อ่านภาพใบส่งสินค้า (ตัวช่วยร่าง)</summary>
          <p>
            การกดอ่านจะส่งภาพไปยังผู้ให้บริการ AI ที่ตั้งค่าไว้
            โปรดเลือกเฉพาะข้อมูลที่ได้รับอนุญาตให้ส่ง ตรวจสอบผลด้วยตนเองเสมอ
          </p>
          <input
            type="file"
            accept="image/jpeg"
            aria-label="ภาพใบส่งสินค้า JPEG"
            onChange={(e) => setOcrFile(e.target.files?.[0])}
          />
          <Button
            type="button"
            variant="outline"
            disabled={!ocrFile}
            onClick={() => void recognize()}
          >
            ส่งภาพให้อ่านข้อความ
          </Button>
          {suggestions && (
            <div className="linebox">
              <p>
                เลขที่ / วันที่ที่อ่านได้: {suggestions.document_number || "ไม่พบ"} /{" "}
                {suggestions.document_date || "ไม่พบ"}
              </p>
              <p>
                ข้อมูลที่ AI อ่านได้ยังไม่ถูกบันทึก
                โปรดตรวจเอกสารต้นฉบับและกรอกหรือคัดลอกรายการด้านล่าง
              </p>
              <pre style={{ whiteSpace: "pre-wrap" }}>
                {(suggestions.rows as Row[])
                  .map((x) =>
                    [
                      x.description,
                      x.barcode,
                      x.quantity,
                      x.unit,
                      x.lot,
                      x.expiry,
                    ]
                      .map((v) => v ?? "ไม่พบ")
                      .join(" | "),
                  )
                  .join("\n")}
              </pre>
            </div>
          )}
        </details>
        <label>
          เลขที่ใบส่งสินค้าจากผู้จำหน่าย
          <input
            required
            maxLength={160}
            value={documentNumber}
            onChange={(e) => {
              setDocumentNumber(e.target.value);
              setReviewed(false);
            }}
          />
        </label>
        <label>
          วันที่เอกสาร
          <input
            required
            type="date"
            value={documentDate}
            onChange={(e) => {
              setDocumentDate(e.target.value);
              setReviewed(false);
            }}
          />
        </label>
        {items.map((item, i) => {
          const line = pending.find((l) => l.id === item.line_id);
          const choices =
            units?.filter((u) => u.product_id === line?.product_id) ?? [];
          return (
            <div className="linebox" key={i}>
              <div className="between">
                <b>รายการ {i + 1}</b>
                <Button
                  type="button"
                  variant="outline"
                  disabled={items.length === 1}
                  onClick={() => {
                    setItems((old) => old.filter((_, j) => j !== i));
                    setReviewed(false);
                  }}
                >
                  ลบ
                </Button>
              </div>
              <Scanner
                label="สแกนบาร์โค้ดหน่วยบรรจุ"
                onCode={(code) => scan(i, code)}
              />
              <label>
                รายการค้างรับ
                <select
                  required
                  value={item.line_id}
                  onChange={(e) =>
                    change(i, {
                      line_id: e.target.value,
                      unit_id: "",
                      barcode: undefined,
                    })
                  }
                >
                  <option value="">เลือกสินค้าในใบสั่งซื้อ</option>
                  {pending.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.name} — ค้างรับ {l.remaining} หน่วยฐาน
                    </option>
                  ))}
                </select>
              </label>
              <label>
                หน่วยบรรจุ
                <select
                  required
                  value={item.unit_id}
                  onChange={(e) =>
                    change(i, { unit_id: e.target.value, barcode: undefined })
                  }
                >
                  <option value="">เลือกหน่วย</option>
                  {choices.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.unit} ({u.factor} หน่วยฐาน)
                    </option>
                  ))}
                </select>
              </label>
              <label>
                จำนวนหน่วยบรรจุ
                <input
                  required
                  inputMode="decimal"
                  pattern="[0-9]+(\.[0-9]{1,6})?"
                  value={item.quantity}
                  onChange={(e) => change(i, { quantity: e.target.value })}
                />
              </label>
              {base(item) && <p>รวม {base(item)} หน่วยฐาน</p>}
              {item.unit_id&&can("catalog")&&<Button type="button" variant="outline" onClick={()=>setPricing(item.unit_id)}>ตั้งราคาขายสำหรับสต็อกที่จะรับ</Button>}
              {item.barcode && <small>บาร์โค้ดที่ตรวจพบ: {item.barcode}</small>}
              <label>
                LOT
                <input
                  required
                  maxLength={160}
                  value={item.lot}
                  onChange={(e) => change(i, { lot: e.target.value })}
                />
              </label>
              <label>
                วันหมดอายุ
                <input
                  required
                  type="date"
                  value={item.expires_on}
                  onChange={(e) => change(i, { expires_on: e.target.value })}
                />
              </label>
            </div>
          );
        })}
        <Button
          type="button"
          variant="outline"
          disabled={items.length >= 100}
          onClick={() => {
            setItems((old) => [...old, blank()]);
            setReviewed(false);
          }}
        >
          + เพิ่มรายการหรือ LOT
        </Button>
        <label className="check">
          <input
            type="checkbox"
            checked={reviewed}
            onChange={(e) => setReviewed(e.target.checked)}
          />
          ตรวจนับสินค้าและตรวจสอบใบส่งสินค้า LOT และวันหมดอายุแล้ว
        </label>
      </fieldset>
      <Button type="submit" disabled={busy || !reviewed || !units}>
        {busy ? "กำลังบันทึก" : "ยืนยันรับสินค้าทั้งชุด"}
      </Button>
    </form>
    {pricing&&<Action job={{title:"กำหนดราคาขายสำหรับการรับเข้าใหม่",path:"prices",fields:"list_id price starts_at ends_at?",fixed:{unit_id:pricing}}} close={()=>setPricing(undefined)} onSaved={()=>setReviewed(false)}/>}
    {unknown && <BarcodeRegistration barcode={unknown.barcode} close={()=>setUnknown(undefined)}
      productId={pending.find(l=>l.id===items[unknown.index]?.line_id)?.product_id}
      onSaved={(row)=>{
        const matches=pending.filter(l=>l.product_id===row.id);
        if(matches.length===1)change(unknown.index,{line_id:matches[0].id,unit_id:row.unit_id,barcode:unknown.barcode});
        else toast.info("เชื่อมรหัสแล้ว แต่ต้องเลือกใบสั่งซื้อที่มีสินค้านี้ก่อนรับ");
      }}/>}

    </>
  );
}
