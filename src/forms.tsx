import { Scanner } from "./scanner";
import { useRef, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button, Modal } from "./components/ui";
import { labels, sources } from "./registry";
import { request, Row, useData, write, cache, errorToast, useApp } from "./api";
export type Job = {
  title: string;
  path: string;
  fields?: string;
  initial?: Row;
  fixed?: Row;
  method?: string;
  detail?: string;
};
function Select({
  field,
  value,
  set,
  required,
}: {
  field: string;
  value: string;
  set: (x: string) => void;
  required: boolean;
}) {
  const { me, can } = useApp();
  const path = field === "unit_id" ? "workspace/units" : sources[field];
  const [q, search] = useState("");
  const [scanned, setScanned] = useState<{ id: string; name: string }>();
  const searchable =
    !!path &&
    ![
      "admin/branches",
      "cash/sessions",
      "medicine",
      "workspace/units",
    ].includes(path);
  const data = useData(
    path,
    searchable
      ? {
          limit: path === "products" ? 100 : 500,
          q:
            field === "batch_id" && scanned
              ? scanned.id
              : q.trim() || undefined,
        }
      : undefined,
    field !== "branch_id" || can("admin"),
  );
  const products = useData(
    "products",
    { limit: 100 },
    ["units", "batches", "medicine"].includes(path),
  );
  const options =
    field === "branch_id" && !can("admin") ? me.branches : data.data;
  const filtered =
    field === "batch_id" && scanned
      ? options?.filter(
          (r: Row) =>
            r.product_id === scanned.id &&
            (!q.trim() ||
              String(r.lot).toLowerCase().includes(q.trim().toLowerCase())),
        )
      : options;
  return (
    <>
      {["batch_id", "product_id"].includes(field) && (
        <Scanner
          label="สแกนบาร์โค้ดสินค้า"
          onCode={async (barcode) => {
            const product = await request("products/barcode", { barcode });
            if (field === "product_id") {
              search(product.sku);
              set(product.id);
            } else {
              setScanned({ id: product.id, name: product.name });
              search("");
              set("");
            }
          }}
        />
      )}
      {scanned && (
        <>
          <small>{scanned.name} · เลือก LOT ที่ตรงกับสินค้าจริง</small>
          <Button
            type="button"
            variant="outline"
            onClick={() => setScanned(undefined)}
          >
            ล้างตัวกรองบาร์โค้ด
          </Button>
        </>
      )}
      {searchable && (
        <input
          placeholder={
            path === "products"
              ? "ชื่อสินค้า สารสำคัญ หรือ SKU"
              : "ค้นหา" + labels[field]
          }
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      )}
      <select
        aria-label={labels[field]}
        value={value || ""}
        onChange={(e) => set(e.target.value)}
        required={required}
      >
        <option value="">เลือก{labels[field]}</option>
        {filtered?.map((r: Row) => {
          const product = products.data?.find((x) => x.id === r.product_id);
          return (
            <option key={r.id || r.branch_id} value={r.id || r.branch_id}>
              {[
                product?.name || r.product_id?.slice(0, 8),
                r.code,
                r.name,
                r.unit,
                r.subject,
                r.lot,
                r.expires_on,
              ]
                .filter(Boolean)
                .join(" · ") || r.id}
            </option>
          );
        })}
      </select>
      {data.error && <small role="alert">โหลดตัวเลือกไม่ได้ ตรวจสอบสิทธิ์</small>}
    </>
  );
}
export function Action({ job, close }: { job: Job; close: () => void }) {
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Row>({ defaultValues: job.initial });
  const [lines, add] = useState(1);
  const key = useRef(crypto.randomUUID());
  const [batch, loadBatch] = useState<Row[]>();
  const { info } = useApp();

  const [result, show] = useState<Row>();
  const lock = useRef(false);
  function field(name: string, prefix = ""): React.ReactNode {
    const k = name.replace("?", ""),
      req = !name.endsWith("?"),
      f = prefix + k;
    if (k === "barcode")
      return (
        <div key={k}>
          <label>
            บาร์โค้ด
            <input required={req} {...register(f)} />
          </label>
          <Scanner
            onCode={(value) => setValue(f, value, { shouldDirty: true })}
          />
        </div>
      );
    if (k === "khay_forms")
      return (
        <fieldset key={k} className="wide">
          <legend>แบบรายงาน ขย. (เลือกได้หลายแบบ)</legend>
          <div className="actions">
            {["9", "10", "11", "13"].map((code) => (
              <label className="check" key={code}>
                <input type="checkbox" value={code} {...register(f)} />
                ขย.{code}
              </label>
            ))}
          </div>
        </fieldset>
      );
    if (k === "items" || k === "additional")
      return (
        <div className="wide" key={k}>
          {Array.from({ length: lines - (req ? 0 : 1) }, (_, i) => (
            <div className="linebox" key={i}>
              {req && (
                <Scanner
                  label="สแกนหน่วยซื้อ"
                  onCode={async (barcode) => {
                    const u = await request("products/barcode", { barcode });
                    if (watch(k + "." + i + ".unit_id") !== u.unit_id)
                      setValue(k + "." + i + ".unit_price", "");
                    setValue(k + "." + i + ".unit_id", u.unit_id);
                    setValue(k + "." + i + ".quantity", "1");
                  }}
                />
              )}
              {(req
                ? ["unit_id", "quantity", "unit_price"]
                : ["batch_id", "quantity"]
              ).map((n) => field(n, k + "." + i + "."))}
            </div>
          ))}
          <Button
            type="button"
            variant="outline"
            onClick={() => add(lines + 1)}
          >
            + เพิ่ม{labels[k]}
          </Button>
        </div>
      );
    if (
      [
        "central",
        "medicine",
        "controlled",
        "approval",
        "prescription",
      ].includes(k)
    )
      return (
        <label key={k} className="check">
          <input type="checkbox" {...register(f)} />
          {labels[k]}
        </label>
      );
    const numeric = [
      "days",
      "factor",
      "strength",
      "quantity",
      "minimum",
      "target",
      "price",
      "cost",
      "amount",
      "unit_price",
      "credit_days",
      "total",
      "tax",
      "tax_rate",
      "opening",
      "counted",
    ].includes(k);
    return (
      <label key={k}>
        {labels[k] || k}
        {req ? " *" : ""}
        {sources[k] ? (
          <Select
            field={k}
            required={req}
            value={watch(f)}
            set={(x) => setValue(f, x)}
          />
        ) : k === "kind" ? (
          <select {...register(f)}>
            <option value="expense">รายจ่าย</option>
            <option value="income">รายรับ</option>
          </select>
        ) : k === "direction" ? (
          <select {...register(f)}>
            <option value="add">เพิ่ม</option>
            <option value="remove">ลด</option>
          </select>
        ) : (
          <input
            autoComplete="off"
            type={
              k === "password"
                ? "password"
                : k.endsWith("_at")
                  ? "datetime-local"
                  : k === "expires_on" || k === "due_on"
                    ? "date"
                    : numeric
                      ? "number"
                      : "text"
            }
            min={numeric ? 0 : undefined}
            step={numeric ? "any" : undefined}
            required={req}
            {...register(f)}
          />
        )}
      </label>
    );
  }
  async function submit(input: Row) {
    if (lock.current) return;
    lock.current = true;
    try {
      const body: Row = { ...job.fixed };
      for (const n of job.fields?.split(" ") || []) {
        const k = n.replace("?", ""),
          v = input[k];
        if (v != null && v !== "")
          body[k] = k.endsWith("_at")
            ? new Date(v).toISOString()
            : k === "days"
              ? Number(v)
              : v;
      }
      const importing = job.path === "products/validate-import";
      if (importing) body.items = batch;
      const response = await write(
        importing && result?.valid ? "products/import" : job.path,
        body,
        job.method,
        // Validation and import are different idempotent operations. A shared
        // key conflicts with the server's method/path/body fingerprint.
        importing
          ? key.current + (result?.valid ? "-import" : "-validate")
          : key.current,
      );
      if (importing && !result?.valid) {
        show(response);
        return;
      }
      toast.success(
        job.path === "cash/close"
          ? "ปิดกะแล้ว · ส่วนต่าง " +
              Number(response.difference).toFixed(2) +
              " บาท"
          : "บันทึกเรียบร้อย",
      );
      cache.invalidateQueries();
      close();
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
    }
  }
  return (
    <Modal title={job.title} close={close}>
      <form onSubmit={handleSubmit(submit)}>
        {job.detail && <p className="mb-4">{job.detail}</p>}
        <div className="fields">
          {job.fields?.split(" ").map((k) => field(k))}
        </div>
        {job.path === "products/validate-import" && (
          <label>
            ไฟล์ Excel หรือ JSON ไม่เกิน 500 รายการ · คอลัมน์ sku, name, category,
            base_unit, barcode, medicine · ตั้งคอลัมน์รหัสเป็นข้อความ
            <input
              type="file"
              required
              accept=".json,.xlsx"
              disabled={isSubmitting}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                show(undefined);
                loadBatch(undefined);
                key.current = crypto.randomUUID();
                const current = key.current;
                const source = e.currentTarget;
                try {
                  if (!file || file.size > 90000)
                    throw Error("ขนาดไฟล์เกิน 90 KB");
                  let rows;
                  if (file.name.toLowerCase().endsWith(".xlsx")) {
                    const { readSheet } =
                      await import("read-excel-file/browser");
                    const [head, ...values] = await readSheet(file);
                    rows = values.map((cells, n) => {
                      const r = Object.fromEntries(
                        head.map((key, i) => [String(key).trim(), cells[i]]),
                      );
                      if (
                        typeof r.sku !== "string" ||
                        (r.barcode != null && typeof r.barcode !== "string")
                      )
                        throw Error("รหัสต้องเป็นข้อความ แถว " + (n + 2));
                      const cat = info.categories.find(
                        (c: Row) => c.name === r.category,
                      );
                      if (!cat) throw Error("ไม่พบหมวดหมู่ แถว " + (n + 2));
                      const flag = String(r.medicine ?? "")
                        .trim()
                        .toLowerCase();
                      if (
                        !["", "true", "false", "1", "0", "ใช่", "ไม่"].includes(
                          flag,
                        )
                      )
                        throw Error("ตรวจสอบช่อง medicine แถว " + (n + 2));
                      return {
                        sku: r.sku,
                        name: r.name,
                        category_id: cat.id,
                        base_unit: r.base_unit,
                        barcode: r.barcode || undefined,
                        medicine: ["true", "1", "ใช่"].includes(flag),
                      };
                    });
                  } else rows = JSON.parse(await file.text());
                  if (
                    !Array.isArray(rows) ||
                    !rows.length ||
                    rows.length > 500 ||
                    new Blob([JSON.stringify(rows)]).size > 90000
                  )
                    throw Error("กรุณาแบ่งไฟล์ให้มี 1–500 รายการและไม่เกิน 90 KB");
                  if (current === key.current) loadBatch(rows);
                } catch (err) {
                  errorToast(err);
                  source.value = "";
                }
              }}
            />
          </label>
        )}
        {result && (
          <p>
            {result.valid
              ? "ผ่านการตรวจสอบ"
              : "ตรวจสอบแถว " +
                result.errors.map((n: number) => n + 1).join(", ")}
          </p>
        )}
        <div className="actions mt-6">
          <Button type="button" variant="outline" onClick={close}>
            ยกเลิก
          </Button>
          <Button
            disabled={
              isSubmitting ||
              (job.path === "products/validate-import" && !batch)
            }
          >
            {job.path === "products/validate-import"
              ? result?.valid
                ? "ยืนยันนำเข้า " + batch?.length + " รายการ"
                : "ตรวจสอบ"
              : isSubmitting
                ? "กำลังบันทึก…"
                : "ยืนยัน"}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
