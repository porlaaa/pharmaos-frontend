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
  create,
}: {
  field: string;
  value: string;
  set: (x: string) => void;
  required: boolean;
  create?: () => void;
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
      {create && <Button type="button" variant="outline" onClick={create}>+ เพิ่มผู้จำหน่ายใหม่</Button>}
      {data.error && <small role="alert">โหลดตัวเลือกไม่ได้ ตรวจสอบสิทธิ์</small>}
    </>
  );
}
export function productRegistration(barcode: string): Job {
  return {
    title: "ลงทะเบียนสินค้าใหม่",
    path: "products/scan-register",
    fields: "sku name category_id base_unit barcode medicine? khay_forms?",
    initial: { sku: barcode, barcode, medicine: false },
    detail: "ไม่พบรหัสนี้ในทะเบียน ตรวจสอบชื่อ หมวดหมู่ และหน่วยจากสินค้าจริงก่อนบันทึก การลงทะเบียนยังไม่เพิ่มสต็อก",
  };
}
export function BarcodeRegistration({barcode,close,onSaved,productId}:{barcode:string;close:()=>void;onSaved:(row:Row)=>void;productId?:string}) {
  const [mode,setMode]=useState<"link"|"package"|"new">("link");
  const [search,setSearch]=useState("");
  const [product,setProduct]=useState(productId??"");
  const [unit,setUnit]=useState("");
  const [name,setName]=useState("");
  const [factor,setFactor]=useState("1");
  const [confirmed,setConfirmed]=useState(false);
  const [busy,setBusy]=useState(false);
  const key=useRef(crypto.randomUUID());
  const products=useData("products",{limit:100,q:search||undefined});
  const units=useData("workspace/units");
  const selected=units.data?.filter((u:Row)=>u.product_id===product)??[];
  async function save() {
    if(busy||!confirmed)return;
    setBusy(true);
    try {
      const row=await write("products/link-barcode",{
        barcode,product_id:product,...(mode==="link"?{unit_id:unit}:{unit:name,factor}),
      },"POST",key.current);
      await cache.invalidateQueries();
      toast.success("เชื่อมบาร์โค้ดใหม่แล้ว รหัสเดิมยังใช้ได้");
      onSaved(row);close();
    }catch(e){errorToast(e)}finally{setBusy(false)}
  }
  if(mode==="new")return <Action job={productRegistration(barcode)} onSaved={onSaved} close={close}/>;
  return <Modal title="ไม่พบบาร์โค้ดในทะเบียน" close={close}>
    <p>บาร์โค้ด {barcode} · ตรวจสินค้าจริงก่อนเชื่อมรหัส ห้ามใช้ชื่อยาอย่างเดียว</p>
    <div className="actions">
      <Button type="button" variant={mode==="link"?"default":"outline"} onClick={()=>{setMode("link");setConfirmed(false)}}>สินค้าและหน่วยเดิม</Button>
      <Button type="button" variant={mode==="package"?"default":"outline"} onClick={()=>{setMode("package");setConfirmed(false)}}>หน่วยบรรจุใหม่</Button>
      <Button type="button" variant="outline" onClick={()=>setMode("new")}>สินค้าใหม่</Button>
    </div>
    <form onSubmit={e=>{e.preventDefault();e.stopPropagation();void save()}}>
      <label>ค้นหาสินค้าเดิม <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="ชื่อ / SKU"/></label>
      <label>สินค้า
        <select aria-label="สินค้า" required value={product} onChange={e=>{setProduct(e.target.value);setUnit("");setConfirmed(false)}}>
          <option value="">เลือกสินค้า</option>
          {product&&!products.data?.some((r:Row)=>r.id===product)&&<option value={product}>{selected[0]?.name??product}</option>}
          {products.data?.map((r:Row)=><option key={r.id} value={r.id}>{r.name} · {r.sku}</option>)}
        </select>
      </label>
      {mode==="link"?<label>หน่วยบรรจุเดิม
        <select aria-label="หน่วยบรรจุเดิม" required value={unit} onChange={e=>{setUnit(e.target.value);setConfirmed(false)}}>
          <option value="">เลือกหน่วย</option>
          {selected.map((r:Row)=><option key={r.id} value={r.id}>{r.unit} ({r.factor} หน่วยฐาน)</option>)}
        </select>
      </label>:<>
        <label>ชื่อหน่วยบรรจุใหม่<input required value={name} onChange={e=>{setName(e.target.value);setConfirmed(false)}}/></label>
        <label>จำนวนหน่วยฐานในหนึ่งหน่วยบรรจุใหม่<input required type="number" min="0.000001" step="0.000001" value={factor} onChange={e=>{setFactor(e.target.value);setConfirmed(false)}}/></label>
      </>}
      <label className="check"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}/>ตรวจสอบผู้ผลิต ตัวยา ความแรง และขนาดบรรจุจริงแล้ว</label>
      <Button disabled={busy||!confirmed||!product||(mode==="link"?!unit:!name)}>ยืนยันเชื่อมบาร์โค้ด</Button>
    </form>
  </Modal>;
}
export function Action({ job, close, onSaved }: { job: Job; close: () => void; onSaved?: (row: Row) => void }) {
  const now = new Date();
  const localMinute = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 19);
  const {
    register,
    setValue,
    watch,
    handleSubmit,
    formState: { isSubmitting },
  } = useForm<Row>({ defaultValues: { khay_forms: [], ...(job.path === "prices" ? { starts_at: localMinute } : {}), ...job.initial } });
  const [lines, add] = useState(1);
  const [sourceRows,setSourceRows]=useState<Row[]>([]);
  const [sourceText,setSourceText]=useState("");
  const [sourceBusy,setSourceBusy]=useState(false);
  const [sourceReviewed,setSourceReviewed]=useState(false);
  const [sourceImage,setSourceImage]=useState<File>();
  async function importPurchase(rows:Row[]) {
    if(!rows.length||rows.length>100)throw Error("รองรับ 1–100 รายการต่อเอกสาร");
    const next:Row[]=[];
    for (const row of rows) {
      let unit_id="";
      if(row.barcode) {
        const found=await request("products/scan",{barcode:row.barcode});
        if(found.found)unit_id=found.product.unit_id;
      }
      next.push({unit_id,quantity:row.quantity??"",unit_price:row.unit_price??""});
    }
    setValue("items",next);
    setSourceRows(rows);
    add(next.length);
    setSourceReviewed(false);
  }
  async function loadSource(file?:File) {
    if(sourceBusy)return;
    setSourceBusy(true);
    try {
      let rows:Row[];
      if(file) {
        if(file.size>500000)throw Error("ขนาดไฟล์ไม่เกิน 500 KB");
        const {readSheet}=await import("read-excel-file/browser");
        const [headers,...cells]=await readSheet(file);
        const keys=headers.map(x=>String(x).trim().toLowerCase());
        if(!["barcode","quantity","unit_price"].every(k=>keys.includes(k)))throw Error("หัวตารางต้องมี barcode, quantity, unit_price");
        rows=cells.filter(r=>r.some(x=>x!==null)).map((r,n)=>{
          const row=Object.fromEntries(keys.map((k,i)=>[k,r[i]]));
          if(row.barcode!=null&&typeof row.barcode!=="string")throw Error("บาร์โค้ดต้องเป็นข้อความใน Excel แถวที่ "+(n+2));
          return {barcode:String(row.barcode??"").trim(),quantity:String(row.quantity??""),unit_price:String(row.unit_price??""),description:String(row.description??"")};
        });
      }else rows=sourceText.trim().split(/\r?\n/).map(line=>{
        const cols=line.split("\t");
        if(cols.length!==3)throw Error("คัดลอก 3 คอลัมน์: บาร์โค้ด จำนวน ราคาทุนต่อหน่วย");
        return {barcode:cols[0].trim(),quantity:cols[1].trim(),unit_price:cols[2].trim()};
      });
      await importPurchase(rows);
      toast.success("นำเข้าฉบับร่างแล้ว ตรวจสอบหน่วยและรายการที่ไม่พบรหัส");
    }catch(e){errorToast(e)}finally{setSourceBusy(false)}
  }
  async function recognizeSource() {
    if(!sourceImage||sourceBusy)return;
    setSourceBusy(true);
    try{
      if(sourceImage.type!=="image/jpeg"||sourceImage.size>63000)throw Error("เลือก JPEG ขนาดไม่เกิน 63 KB");
      const bytes=new Uint8Array(await sourceImage.arrayBuffer());
      const result=await write("purchases/recognize-document",{jpeg:btoa(Array.from(bytes,x=>String.fromCharCode(x)).join(""))});
      const draft=result.suggestions;
      if(draft.document_number)setValue("document_number",draft.document_number);
      if(/^\d{4}-\d{2}-\d{2}$/.test(draft.document_date??""))setValue("document_date",draft.document_date);
      await importPurchase(draft.rows.map((r:Row)=>({...r,barcode:r.barcode??"",quantity:r.quantity??"",unit_price:""})));
      toast.info("AI อ่านเอกสารเบื้องต้นแล้ว กรอกต้นทุนเองและตรวจทุกช่อง");
    }catch(e){errorToast(e)}finally{setSourceBusy(false)}
  }
  const key = useRef(crypto.randomUUID());
  const [batch, loadBatch] = useState<Row[]>();
  const { info, can } = useApp();
  const [child, setChild] = useState<{job: Job; done: (row: Row) => void}>();
  const [barcodeChild,setBarcodeChild]=useState<{barcode:string;done:(row:Row)=>void}>();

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
              {job.path==="purchases"&&sourceRows[i]&&<div>
                <small>{sourceRows[i].description||"รายการจากเอกสาร"} · {sourceRows[i].barcode||"ไม่มีบาร์โค้ดในเอกสาร"}</small>
                {!watch(k+"."+i+".unit_id")&&sourceRows[i].barcode&&can("catalog")&&<Button type="button" variant="outline" onClick={()=>setBarcodeChild({barcode:sourceRows[i].barcode,done:row=>setValue(k+"."+i+".unit_id",row.unit_id)})}>เชื่อมหรือเพิ่มบาร์โค้ด</Button>}
              </div>}
              {req && (
                <Scanner
                  label="สแกนหน่วยซื้อ"
                  onCode={async (barcode) => {
                    const apply = (u: Row) => {
                      setSourceReviewed(false);
                      if (watch(k + "." + i + ".unit_id") !== u.unit_id)
                        setValue(k + "." + i + ".unit_price", "");
                      setValue(k + "." + i + ".unit_id", u.unit_id);
                      if (!watch(k + "." + i + ".quantity"))
                        setValue(k + "." + i + ".quantity", "1");
                    };
                    const found = await request("products/scan", { barcode });
                    if (found.found) apply(found.product);
                    else if (can("catalog") && job.path === "purchases") {
                      setBarcodeChild({barcode,done:apply});
                    } else throw Error("ไม่พบบาร์โค้ดในทะเบียน กรุณาติดต่อผู้มีสิทธิ์จัดการสินค้า");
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
            create={k === "supplier_id" && job.path === "purchases" && can("purchase")
              ? () => setChild({
                  job: { title: "เพิ่มผู้จำหน่ายใหม่", path: "suppliers", fields: "code name" },
                  done: row => setValue(f, row.id),
                })
              : undefined}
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
                  : [
                        "expires_on",
                        "document_date",
                        "due_on",
                        "valid_from",
                        "valid_until",
                      ].includes(k)
                    ? "date"
                    : numeric
                      ? "number"
                      : "text"
            }
            min={numeric ? 0 : undefined}
            step={numeric ? "any" : k.endsWith("_at") ? "1" : undefined}
            required={req}
            {...register(f)}
          />
        )}
      </label>
    );
  }
  async function submit(input: Row) {
    if (lock.current || sourceBusy || (sourceRows.length&&!sourceReviewed)) return;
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
      await cache.invalidateQueries();
      onSaved?.(response);
      close();
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
    }
  }
  return (
    <>
    <Modal title={job.title} close={close}>
      <form onChangeCapture={e=>{if(!(e.target as HTMLElement).hasAttribute("data-source-review"))setSourceReviewed(false)}} onSubmit={e => { e.stopPropagation(); void handleSubmit(submit)(e); }}>
        {job.detail && <p className="mb-4">{job.detail}</p>}
        {job.path === "prices" && <p className="mb-4 muted">ราคาใหม่ใช้กับสต็อกที่รับเข้าหลังเวลาที่กำหนด สต็อกเดิมรักษาราคาเดิม (ถ้ายังไม่เคยตั้งราคา จะใช้ราคาแรก) แยก Retail / Wholesale และหน่วยบรรจุ การเปลี่ยนราคาต้องมีสิทธิ์อนุมัติ</p>}
        {job.path==="purchases"&&<details className="linebox">
          <summary>เริ่มจากใบส่งสินค้า / Excel</summary>
          <p>นำเข้ารายการที่คาดว่าจะรับ คอลัมน์ barcode, quantity, unit_price และ description (ไม่บังคับ) · บาร์โค้ดใช้รูปแบบข้อความ</p>
          <input type="file" accept=".xlsx" disabled={sourceBusy} aria-label="ไฟล์ Excel ใบส่งสินค้า" onChange={e=>{if(e.target.files?.[0])void loadSource(e.target.files[0])}}/>
          <label>คัดลอก 3 คอลัมน์จาก Excel (ไม่มีหัวตาราง)<textarea value={sourceText} onChange={e=>setSourceText(e.target.value)} rows={3}/></label>
          <Button type="button" variant="outline" disabled={sourceBusy||!sourceText.trim()} onClick={()=>void loadSource()}>นำเข้ารายการ (แทนรายการร่าง)</Button>
          <p>หรืออ่านภาพใบส่งสินค้า JPEG ด้วย AI (ส่งภาพไปยังผู้ให้บริการ AI เมื่อกำหนดค่าแล้ว)</p>
          <input type="file" accept="image/jpeg" aria-label="ภาพเอกสาร" onChange={e=>setSourceImage(e.target.files?.[0])}/>
          <Button type="button" disabled={sourceBusy||!sourceImage} variant="outline" onClick={()=>void recognizeSource()}>อ่านภาพเอกสาร</Button>
        </details>}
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
        {sourceRows.length>0&&<label className="check"><input type="checkbox" data-source-review checked={sourceReviewed} onChange={e=>setSourceReviewed(e.target.checked)}/>ตรวจเอกสารต้นฉบับ สินค้า หน่วย จำนวน และต้นทุนทุกบรรทัดแล้ว</label>}
        <div className="actions mt-6">
          <Button type="button" variant="outline" onClick={close}>
            ยกเลิก
          </Button>
          <Button
            disabled={
              isSubmitting || sourceBusy || (sourceRows.length>0&&!sourceReviewed) ||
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
    {child && <Action job={child.job} onSaved={child.done} close={() => setChild(undefined)} />}
    {barcodeChild&&<BarcodeRegistration barcode={barcodeChild.barcode} onSaved={barcodeChild.done} close={()=>setBarcodeChild(undefined)}/>}
    </>
  );
}
