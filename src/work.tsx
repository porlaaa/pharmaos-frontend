import { embedded, host, errorToast as hostError } from "./api";
import { Scanner } from "./scanner";
import { BatchReceiving } from "./BatchReceiving";
import { pageParams } from "./utils";
import { createPortal } from "react-dom";
import { useState, useEffect, useRef } from "react";
import { useSearchParams, Link } from "react-router-dom";
import {
  Download,
  Plus,
  Search,
  ArrowLeft,
  ArrowRight,
  Printer,
  Upload,
  Store,
} from "lucide-react";
import { Button, Modal } from "./components/ui";
import { Action, Job, BarcodeRegistration } from "./forms";
import { tabs, labels, pages, status } from "./registry";
import {
  request,
  useApp,
  useData,
  Row,
  day,
  message,
  branch,
  shortDate,
  money,
  num,
} from "./api";
function BarcodeLabel({ value }: { value: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [err, show] = useState(false);
  useEffect(() => {
    let active = true;
    import("jsbarcode")
      .then(({ default: draw }) => {
        if (active && canvas.current)
          draw(canvas.current, value, {
            format: "CODE128",
            height: 80,
            width: 2,
            margin: 22,
          });
      })
      .catch(() => {
        if (active) show(true);
      });
    return () => {
      active = false;
    };
  }, [value]);
  return err ? (
    <p>ไม่รองรับรูปแบบรหัสนี้</p>
  ) : (
    <canvas className="max-w-full" ref={canvas} />
  );
}
function monthEnd(month: string) {
  const [year, m] = month.split("-").map(Number);
  return month + "-" + new Date(Date.UTC(year, m, 0)).getUTCDate();
}
export function display(k: string, v: unknown): string {
  if (k === "khay_forms" && Array.isArray(v))
    return v.map((code) => "ขย." + code).join(", ") || "—";
  if (v == null) return "—";
  if (typeof v === "boolean") return v ? "ใช่" : "ไม่";
  if (typeof v === "object") return JSON.stringify(v);
  if (k === "status") return status[String(v)] || String(v);
  if (k.endsWith("_at") || k.endsWith("_on")) return shortDate(String(v));
  if (
    [
      "net",
      "price",
      "unit_price",
      "cost",
      "book_value",
      "total",
      "gross_profit",
      "cash_net",
      "outstanding",
      "valuation",
      "amount",
      "ordered",
    ].includes(k)
  )
    return "฿" + money(v);
  if (typeof v === "string" && /^-?\d+\.\d{6}$/.test(v)) return num(v);
  return String(v);
}
function Table({
  rows,
  action,
  refs = {},
}: {
  rows: Row[];
  action?: (r: Row) => React.ReactNode;
  refs?: Row;
}) {
  const cols = Object.keys(rows[0] || {}).filter(
    (k) =>
      ![
        "org_id",
        "id",
        "token_digest",
        "request_key",
        "currency",
        "line_id",
      ].includes(k),
  );
  if (!rows.length) return <div className="center">ยังไม่มีรายการ</div>;
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {cols.map((k) => (
              <th key={k}>{labels[k] || k}</th>
            ))}
            {action && <th>จัดการ</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {cols.map((k) => (
                <td
                  data-label={embedded ? labels[k] || k : undefined}
                  key={k}
                  title={String(r[k] ?? "")}
                >
                  <span className={k === "status" ? "badge " + r[k] : ""}>
                    {refs[r[k]] || display(k, r[k])}
                  </span>
                </td>
              ))}
              {action && (
                <td>
                  <div className="actions">{action(r)}</div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Receipt({ id, close }: { id: string; close: () => void }) {
  const q = useData<Row>("pos/receipt", { sale_id: id });
  const data = q.data;
  return (
    <Modal title="รายละเอียดบิล" close={close}>
      {data ? (
        <div className="receipt">
          <h2>PharmaOS</h2>
          <select
            aria-label="หน้ากว้างใบเสร็จ"
            className="receipt-width"
            defaultValue="80"
            onChange={(e) =>
              e.currentTarget
                .closest<HTMLElement>(".modal")
                ?.style.setProperty("--width", e.target.value + "mm")
            }
          >
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </select>
          <p>
            {data.sale.number} ·{" "}
            {shortDate(data.sale.posted_at ?? data.sale.created_at)}
          </p>
          <p>{data.sale.qr_pending ? "QR รอยืนยัน" : status[data.sale.status]}</p>
          {data.items.map((x: Row) => (
            <div className="row" key={x.id}>
              <div className="grow">
                {x.name}
                <small>
                  {num(x.quantity)} {x.unit} × ฿{money(x.unit_price)} · ส่วนลด ฿
                  {money(x.discount)}{" "}
                  {x.tax_rate != null && <>· ภาษีรวม ฿{money(x.tax)}</>}
                </small>
                {data.allocations
                  .filter((a: Row) => a.item_id === x.id)
                  .map((a: Row) => (
                    <small key={a.lot}>
                      ล็อต {a.lot} × {num(a.quantity)}
                    </small>
                  ))}
              </div>
              {x.returned ? "คืนแล้ว" : ""}
            </div>
          ))}
          <h3 className="between my-4">
            ยอดบิล <b>฿{money(data.sale.total)}</b>
          </h3>
          {data.invoice && <p>ใบแจ้งหนี้ {data.invoice.number}</p>}
          {data.receipts.map((x: Row) => (
            <p key={x.id}>
              ใบเสร็จ {x.number} · รับ ฿{money(x.amount)}
            </p>
          ))}
          <small>เอกสารทดสอบ · ไม่ใช่ใบกำกับภาษี</small>
          <Button className="mt-5" onClick={() => window.print()}>
            <Printer /> พิมพ์
          </Button>
        </div>
      ) : q.error ? (
        message(q.error)
      ) : (
        "กำลังโหลด…"
      )}
    </Modal>
  );
}
function Details({
  path,
  row,
  close,
  run,
}: {
  path: string;
  row: Row;
  close: () => void;
  run: (x: Job) => void;
}) {
  const { can } = useApp();
  const [ids, set] = useState<string[]>([]);
  const [bulk, showBulk] = useState(false);
  const [unknownBarcode, setUnknownBarcode] = useState<string>();
  const [receiptNotice, setReceiptNotice] = useState("");
  const sale = path === "pos/sales";
  const url =
    path === "transfers"
      ? "transfers/lines"
      : sale
        ? "pos/receipt"
        : path === "products"
          ? "products/detail"
          : path === "purchases"
            ? "purchases/lines"
            : path === "purchases/receipt-documents"
              ? "purchases/receipt-document"
              : path === "batches"
                ? "inventory/trace"
                : "";
  const q = useData<any>(url, {
    [sale
      ? "sale_id"
      : path === "purchases"
        ? "purchase_id"
        : path === "batches"
          ? "batch_id"
          : "id"]: row.id,
  });
  const d = q.data;
  return (
    <>
    <Modal title="รายละเอียดรายการ" close={close}>
      <dl>
        {Object.entries(row)
          .filter(([k]) => k !== "org_id")
          .map(([k, v]) => (
            <div key={k} className="between">
              <dt>{labels[k] || k}</dt>
              <dd>{display(k, v)}</dd>
            </div>
          ))}
      </dl>
      {q.error && <p>{message(q.error)}</p>}
      {path === "purchases/receipt-documents" && d && (
        <>
          <h3>รายการตรวจรับจริงตาม LOT</h3>
          <Table rows={d.items} />
          <small>เอกสารตรวจรับภายใน ไม่ใช่แบบบัญชียาหรือใบกำกับภาษีราชการ</small>
          <Button onClick={() => window.print()}>
            <Printer /> พิมพ์รายการตรวจรับ
          </Button>
        </>
      )}
      {path === "products" && d && (
        <>
          <h3>หน่วยและบาร์โค้ด</h3>
          <Table rows={d.units} />
          {d.units
            .filter((u: Row) => u.barcode)
            .map((u: Row) => (
              <div className="barcode-label" key={u.barcode}>
                <b>
                  {row.name} · {u.unit}
                </b>
                <BarcodeLabel value={u.barcode} />
              </div>
            ))}
          {d.units.some((u: Row) => u.barcode) && (
            <Button onClick={() => window.print()}>พิมพ์ฉลาก</Button>
          )}
          {d.attributes?.length > 0 && <Table rows={d.attributes} />}
          {d.images
            ?.filter((i: Row) =>
              /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(i.uri),
            )
            .map((i: Row) => (
              <img
                key={i.id}
                src={i.uri}
                alt={i.side || "Product"}
                style={{ maxWidth: 240, maxHeight: 240, objectFit: "contain" }}
              />
            ))}
          <Table rows={d.medicine} />
        </>
      )}
      {path === "transfers" &&
        d?.map((x: Row) => (
          <div className="row" key={x.id}>
            <div className="grow">
              {x.name} · {x.lot}
              <small>ค้างรับ {num(x.remaining)} หน่วยฐาน</small>
            </div>
            {row.status === "in_transit" && Number(x.remaining) > 0 && (
              <Button
                onClick={() =>
                  run({
                    title: "รับบางส่วน",
                    path: "transfers/receive",
                    fixed: { id: row.id, allocation_id: x.id },
                    fields: "quantity",
                    detail: x.name + " · " + x.lot,
                  })
                }
              >
                รับบางส่วน
              </Button>
            )}
            {row.status === "in_transit" &&
              Number(x.remaining) > 0 &&
              can("approve") && (
                <Button
                  variant="danger"
                  onClick={() =>
                    run({
                      title: "ยืนยันสินค้าสูญหายระหว่างโอน",
                      path: "transfers/loss",
                      fixed: { id: row.id, allocation_id: x.id },
                      fields: "quantity reason",
                      detail: x.name + " · " + x.lot,
                    })
                  }
                >
                  บันทึกสูญหาย
                </Button>
              )}
          </div>
        ))}
      {path === "batches" && d && (
        <>
          <h3>ประวัติการเคลื่อนไหว</h3>
          <Table rows={d} />
        </>
      )}
      {path === "purchases" &&
        row.status === "posted" &&
        d &&
        can("purchase") && (
          <>
            <Button variant="outline" onClick={() => showBulk((v) => !v)}>
              {bulk ? "ปิดรายการรับแบบชุด" : "รับสินค้ายกลัง / ลังรวมตามใบส่งสินค้า"}
            </Button>
            {bulk && <BatchReceiving purchase={row} lines={d} close={close} />}
          </>
        )}
      {receiptNotice && <p role="status">{receiptNotice}</p>}
      {path === "purchases" && row.status === "posted" && d && can("purchase") && (
        <Scanner
          label="สแกนรับสินค้าตามใบสั่งซื้อ"
          onCode={async (barcode) => {
            const found = await request("products/scan", { barcode });
            if (!found.found) {
              if (!can("catalog")) throw Error("ไม่พบบาร์โค้ด กรุณาติดต่อผู้มีสิทธิ์จัดการสินค้า");
              setUnknownBarcode(barcode);
              return;
            }
            const u = found.product;
            const matches = d.filter(
              (x: Row) => x.product_id === u.id && Number(x.remaining) > 0,
            );
            if (matches.length !== 1)
              throw Error(
                matches.length
                  ? "มีหลายบรรทัด กรุณาเลือกบรรทัดรับเอง"
                  : "ไม่พบสินค้าค้างรับในใบนี้",
              );
            const x = matches[0];
            run({
              title: "รับสินค้า",
              path: "purchases/receive",
              fields: "lot expires_on quantity",
              fixed: { line_id: x.id, barcode },
              initial: { quantity: u.factor },
              detail:
                u.name +
                " · " +
                u.unit +
                " = " +
                num(u.factor) +
                " หน่วยฐาน · ค้างรับ " +
                num(x.remaining) +
                " หน่วยฐาน",
            });
          }}
        />
      )}
      {path === "purchases" &&
        d?.map((x: Row) => (
          <div className="row" key={x.id}>
            <div className="grow">
              {x.name}
              <small>ค้างรับ {num(x.remaining)} หน่วยฐาน</small>
            </div>
            {row.status === "posted" && +x.remaining > 0 && (
              <Button
                onClick={() =>
                  run({
                    title: "รับสินค้า",
                    fields: "lot expires_on quantity",
                    path: "purchases/receive",
                    fixed: { line_id: x.id },
                    detail: "ค้างรับ " + num(x.remaining) + " หน่วยฐาน",
                  })
                }
              >
                รับสินค้า
              </Button>
            )}
          </div>
        ))}
      {sale && d && (
        <>
          {d.sale.qr_pending && <p role="alert">QR รอการยืนยัน · ยังไม่รับชำระ</p>}
          {d.items.map((x: Row) => (
            <div className="row" key={x.id}>
              <label className="check">
                {row.status === "posted" && !x.returned && can("returns") && (
                  <input
                    type="checkbox"
                    checked={ids.includes(x.id)}
                    onChange={(e) =>
                      set(
                        e.target.checked
                          ? [...ids, x.id]
                          : ids.filter((i) => i !== x.id),
                      )
                    }
                  />
                )}{" "}
                {x.name} × {num(x.quantity)} {x.returned ? "· คืนแล้ว" : ""}
              </label>
              {row.status === "suspended" && can("pharmacy") && (
                <Button
                  variant="outline"
                  onClick={() =>
                    run({
                      title: "เภสัชกรอนุมัติ",
                      path: "medicine/approve",
                      fields: "prescription_ref?",
                      fixed: { item_id: x.id },
                    })
                  }
                >
                  อนุมัติ
                </Button>
              )}
            </div>
          ))}
          {ids.length > 0 && (
            <Button
              onClick={() =>
                run({
                  title: "คืนสินค้าและคืนเงิน",
                  path: "pos/returns",
                  fields: "reason? session_id?",
                  detail:
                    "ยืนยันคืนเต็มจำนวน " +
                    ids.length +
                    " บรรทัดและคืนเงินตามยอดรับจริง",
                  fixed: { sale_id: row.id, item_ids: ids },
                })
              }
            >
              คืนรายการที่เลือก
            </Button>
          )}
          {row.status === "suspended" &&
            !d.sale.qr_pending &&
            (!embedded || (d.sale.wholesale_id && can("wholesale"))) && (
              <Link
                className="btn primary"
                to={(embedded ? "/order?resume=" : "/pos?resume=") + row.id}
              >
                เปิดบิลพัก
              </Link>
            )}
        </>
      )}
    </Modal>
    {unknownBarcode && <BarcodeRegistration barcode={unknownBarcode}
      close={() => setUnknownBarcode(undefined)}
      onSaved={(product) => setReceiptNotice(d?.some((l:Row)=>l.product_id===product.id)?"เชื่อมรหัสแล้ว สแกนอีกครั้งเพื่อรับสินค้าตามรายการเดิม":"ลงทะเบียนแล้ว โปรดจัดทำใบสั่งซื้อที่ได้รับอนุมัติสำหรับสินค้านี้ก่อนรับ")} />}
    </>
  );
}
function csv(rows: Row[], name: string) {
  const keys = Object.keys(rows[0]);
  const data = [
    keys.map((k) => labels[k] || k),
    ...rows.map((r) => keys.map((k) => String(r[k] ?? ""))),
  ];
  const text = data
    .map((line) =>
      line
        .map(
          (x) => '"' + x.replace(/^[=+@-]/, "'$&").replaceAll('"', '""') + '"',
        )
        .join(","),
    )
    .join("\r\n");
  if (embedded)
    return void host("csv", { name, text: "\uFEFF" + text }).catch(hostError);
  const a = document.createElement("a");
  a.href = URL.createObjectURL(
    new Blob(["\uFEFF" + text], { type: "text/csv" }),
  );
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
export default function Work({ page }: { page: string }) {
  const { can, info, me } = useApp();
  const [params] = useSearchParams();
  const available = tabs[page].filter(
    (x) =>
      can(x[2]) &&
      (!["transfers", "transfers/losses", "reports/overview"].includes(x[1]) ||
        can("central")),
  );
  const [index, set] = useState(0),
    [job, run] = useState<Job | undefined>(() => {
      const first = available[0];
      return params.get("new") === "1" && first?.[3] && (!first[4] || can(first[4]))
        ? { title: "เพิ่ม" + first[0], path: first[5] || first[1], fields: first[3] }
        : undefined;
    }),
    [detail, view] = useState<Row>(),
    [newBarcode,setNewBarcode]=useState<string>(),
    [bill, print] = useState(params.get("id") || "");
  const [title, path, , fields, permission, create] = available[index];
  const [scanned, match] = useState<{ id: string; name: string }>();
  const [query, search] = useState(params.get("q") || ""),
    [offset, skip] = useState(0),
    [cat, filter] = useState(""),
    [wh, select] = useState(""),
    [from, start] = useState(day().slice(0, 8) + "01"),
    [to, end] = useState(day()),
    [state, choose] = useState("");
  const khay = path === "reports/khay9";
  const [location, place] = useState("branch");
  const warehouse = useData("warehouses", undefined, page === "inventory");
  const wid = wh || info.warehouses[0]?.id || warehouse.data?.[0]?.id;
  const product = path === "products",
    sales = path === "pos/sales",
    balance = path === "inventory/balances";
  const dated =
    (page === "reports" || path === "reports/operations") &&
    ![
      "reports/valuation",
      "reports/receivables",
      "reports/expiry",
      "reports/low-stock",
    ].includes(path);
  const paged =
    !!path &&
    !path.startsWith("reports/") &&
    ![
      "inventory/balances",
      "cash/sessions",
      "admin/settings",
      "admin/branches",
      "medicine",
    ].includes(path);
  const data = useData<Row[] | Row>(
    path,
    product
      ? {
          q: query || undefined,
          category_id: cat || undefined,
          offset,
          limit: 15,
        }
      : paged
        ? pageParams(query, offset, sales ? state : undefined)
        : balance
          ? { warehouse_id: wid, product_id: scanned?.id }
          : path === "reports/expiry"
            ? { through: to }
            : dated
              ? { from, to, location: khay ? location : undefined }
              : undefined,
    !balance || !!wid,
  );
  const products = useData(
    "products",
    { limit: 100 },
    ["inventory", "products", "purchases"].includes(page),
  );
  const lots = useData("batches", undefined, page === "inventory");
  const refs = Object.fromEntries(
    [
      ...(products.data || []),
      ...info.categories,
      ...(warehouse.data || []),
      ...(lots.data || []),
      ...me.branches,
    ].map((x) => [x.id || x.branch_id, x.name || x.code || x.lot]),
  );
  const rows = (
    Array.isArray(data.data) ? data.data : data.data ? [data.data] : []
  ).filter(
    (r) =>
      paged ||
      Object.values(r).some((v) =>
        String(refs[String(v)] || v)
          .toLowerCase()
          .includes(query.toLowerCase()),
      ),
  );
  const open = (x: Job) => {
    view(undefined);
    run(x);
  };
  function actions(r: Row) {
    const fixed = { id: r.id };
    const btn = (
      text: string,
      url: string,
      fields?: string,
      values: Row = fixed,
      method?: string,
    ) => (
      <button
        className="more"
        onClick={() =>
          open({
            title: text,
            path: url,
            fields,
            fixed: values,
            method,
            initial: r,
            detail: r.name || r.number || r.lot,
          })
        }
      >
        {text}
      </button>
    );
    const stock = { warehouse_id: r.warehouse_id, batch_id: r.batch_id };
    return (
      <>
        <button className="more" onClick={() => view(r)}>
          รายละเอียด
        </button>
        {product && can("catalog") && (
          <>
            {btn(
              "แก้ไข",
              path,
              "name category_id tax_rate? khay_forms?",
              fixed,
              "PATCH",
            )}
            {btn("เก็บถาวร", path, undefined, fixed, "DELETE")}
          </>
        )}
        {path === "suppliers" && btn("แก้ไข", path, "code name", fixed, "PATCH")}
        {path === "purchases" &&
          r.status === "draft" &&
          can("approve") &&
          btn("อนุมัติ", "purchases/approve")}
        {path === "purchases/receipts" &&
          btn(
            "คืนผู้จำหน่าย",
            "purchases/return",
            can("finance") ? "quantity invoice_number? reference?" : "quantity",
            {
              received_id: r.id,
            },
          )}
        {balance && (
          <>
            {btn("จอง", "inventory/reserve", "quantity expires_at", stock)}
            {btn("ปรับ", "inventory/adjust", "direction quantity reason", stock)}
            {btn("นับ", "inventory/count", "counted", stock)}
          </>
        )}
        {path === "inventory/reservations" &&
          btn("ปล่อยจอง", "inventory/release")}
        {path === "batches" &&
          can("pharmacy") &&
          !r.recalled &&
          btn("เรียกคืน", "inventory/recall", "reference reason", {
            batch_id: r.id,
          })}
        {path === "inventory/requests" && !r.approved_by && can("approve") && (
          <>
            {can("central") &&
              can("transfer") &&
              btn("สร้างใบโอน", "inventory/request-transfer")}
            {btn("ปฏิเสธ", "inventory/requests/reject", "reason")}
          </>
        )}
        {path === "purchases/requests" && !r.approved_by && can("approve") && (
          <>
            {btn(
              "สร้างใบสั่งซื้อ",
              "purchases/request-order",
              "supplier_id unit_price",
            )}
            {btn("ปฏิเสธ", "purchases/requests/reject", "reason")}
          </>
        )}
        {path === "purchases" &&
          r.status === "posted" &&
          can("finance") &&
          btn("ตั้งเจ้าหนี้", "payables", "number total due_on tax?", {
            purchase_id: r.id,
          })}
        {path === "payables" &&
          Number(r.outstanding) > 0 &&
          btn("บันทึกจ่าย", "payables/payments", "amount reference", {
            invoice_id: r.id,
          })}
        {path === "wholesale/picking" &&
          Number(r.remaining) > 0 &&
          btn("บันทึกส่งสินค้า", "wholesale/deliveries", "quantity reference", {
            item_id: r.id,
          })}
        {path === "transfers" &&
          r.status === "draft" &&
          btn("ยกเลิกใบโอน", "transfers/cancel", "reason")}
        {path === "transfers" && (
          <>
            {r.status === "draft" &&
              can("approve") &&
              btn("อนุมัติโอน", "transfers/approve")}
            {r.status === "in_transit" && btn("รับโอน", "transfers/receive")}
          </>
        )}
        {path === "invoices" && (
          <button className="more" onClick={() => print(r.sale_id)}>
            ดูใบแจ้งหนี้
          </button>
        )}
        {sales && (
          <button className="more" onClick={() => print(r.id)}>
            ดูบิล
          </button>
        )}
        {path === "cash/sessions" &&
          btn("ปิดกะ", "cash/close", "counted reason?")}
        {path === "inventory/counts" &&
          can("approve") &&
          !r.approved_by &&
          Number(r.difference) !== 0 &&
          btn("อนุมัติส่วนต่าง", "inventory/approve-count", "reason")}
        {path === "inventory/quarantine" &&
          can("pharmacy") &&
          !r.disposed_at &&
          btn("บันทึกการกำจัด", "inventory/dispose", "reason")}
        {path === "admin/users" &&
          !r.archived_at &&
          r.id !== me.user &&
          btn("ตั้งรหัสผ่านใหม่", "admin/reset-password", "password")}
        {path === "admin/users" &&
          !r.archived_at &&
          r.id !== me.user &&
          btn("ระงับบัญชี", "admin/disable", undefined, { user_id: r.id })}
        {path === "reports/aging" &&
          can("pos") &&
          can("wholesale") &&
          btn(
            "รับชำระรวมตามกำหนดเก่าสุด",
            "payments/customer",
            "amount session_id?",
            { customer_id: r.customer_id },
          )}
        {path === "reports/receivables" &&
          can("pos") &&
          btn("รับชำระ", "payments", "amount session_id?", { sale_id: r.id })}
      </>
    );
  }
  return (
    <>
      <div className="between heading">
        <div>
          <h1>{pages[page]}</h1>
          <small>
            <Store />{" "}
            {me.branches.find((b: Row) => b.branch_id === branch)?.name}
            {page === "inventory" && can("central") ? " · สิทธิ์คลังส่วนกลาง" : ""}
          </small>
        </div>
        <div className="actions">
          {balance && (
            <>
              <Scanner
                label="สแกนตรวจสต็อก"
                onCode={async (barcode) => {
                  const u = await request("products/barcode", { barcode });
                  match({ id: u.id, name: u.name });
                  search("");
                }}
              />
              {scanned && (
                <Button variant="outline" onClick={() => match(undefined)}>
                  {scanned.name} · ล้างตัวกรอง
                </Button>
              )}
            </>
          )}
          {product && (
            <Scanner
              label="สแกนค้นหา / เพิ่มสินค้า"
              onCode={async (barcode) => {
                const found: Row[] = await request("products", { barcode });
                if (found.length) {
                  view(found[0]);
                  return;
                }
                if (!can("catalog")) throw Error("ไม่พบบาร์โค้ดในทะเบียน");
                setNewBarcode(barcode);
              }}
            />
          )}
          {product && can("catalog") && (
            <Button
              variant="outline"
              onClick={() =>
                open({
                  title: "ตรวจไฟล์นำเข้า",
                  path: "products/validate-import",
                })
              }
            >
              <Upload /> ตรวจไฟล์
            </Button>
          )}
          {khay && (
            <Button
              disabled={!rows.length || data.isFetching || data.isError}
              onClick={() => window.print()}
            >
              <Printer />
              พิมพ์ ขย.9
            </Button>
          )}
          {page === "reports" && (
            <Button disabled={!rows.length} onClick={() => csv(rows, title)}>
              <Download /> CSV
            </Button>
          )}
          {page === "wholesale" && (!embedded || can("pos")) && (
            <Link
              className="btn primary"
              to={embedded ? "/order" : "/pos?bulk=1"}
            >
              เปิดขายส่ง
            </Link>
          )}
          {fields && (!permission || can(permission)) && (
            <Button
              onClick={() =>
                open({ title: "เพิ่ม" + title, path: create || path, fields })
              }
            >
              <Plus /> {product ? "เพิ่มสินค้า" : "เพิ่ม" + title}
            </Button>
          )}
        </div>
      </div>
      <div className="tabs">
        {available.map(([n], i) => (
          <button
            className={i === index ? "active" : ""}
            key={n}
            onClick={() => {
              match(undefined);
              set(i);
              search("");
              skip(0);
              end(n === "วันหมดอายุ" || n === "หมดอายุ" ? day(90) : day());
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <section className="panel">
        <div className="actions mb-4">
          {khay && (
            <>
              <select
                aria-label="สถานที่ซื้อ"
                className="compact"
                value={location}
                onChange={(e) => place(e.target.value)}
              >
                <option value="branch">สาขาปัจจุบัน</option>
                {can("central") && can("purchase") && (
                  <option value="central">คลังกลาง</option>
                )}
              </select>
              <label>
                รายเดือน{" "}
                <input
                  type="month"
                  className="compact"
                  aria-label="เดือนรายงาน"
                  onChange={(e) => {
                    const month = e.target.value;
                    if (!month) return;
                    start(month + "-01");
                    end(monthEnd(month));
                  }}
                  value={
                    from &&
                    from.endsWith("-01") &&
                    to === monthEnd(from.slice(0, 7))
                      ? from.slice(0, 7)
                      : ""
                  }
                />
              </label>
            </>
          )}
          <div className="field">
            <Search />
            <input
              aria-label="ค้นหารายการ"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                skip(0);
              }}
              placeholder={product ? "ชื่อสินค้า สารสำคัญ หรือ SKU" : "ค้นหารายการ"}
            />
          </div>
          {product && (
            <select
              className="compact"
              value={cat}
              onChange={(e) => {
                filter(e.target.value);
                skip(0);
              }}
            >
              <option value="">ทุกหมวดหมู่</option>
              {info.categories.map((c: Row) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {sales && (
            <select
              className="compact"
              onChange={(e) => {
                choose(e.target.value);
                skip(0);
              }}
            >
              <option value="">ทุกสถานะ</option>
              <option value="posted">ลงบัญชีแล้ว</option>
              <option value="suspended">พักบิล</option>
            </select>
          )}
          {balance && (
            <select
              className="compact"
              aria-label="คลัง"
              value={wid}
              onChange={(e) => select(e.target.value)}
            >
              {warehouse.data?.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.code} ·{" "}
                  {w.central ? "คลังกลาง" : refs[w.branch_id] || "คลังสาขา"}
                </option>
              ))}
            </select>
          )}
          {dated && (
            <input
              className="compact"
              type="date"
              value={from}
              onChange={(e) => start(e.target.value)}
            />
          )}
          {(dated || path === "reports/expiry") && (
            <>
              ถึง
              <input
                className="compact"
                type="date"
                value={to}
                onChange={(e) => end(e.target.value)}
              />
            </>
          )}
        </div>
        {["reports/khay10", "reports/khay11", "reports/khay13"].includes(
          path,
        ) && (
          <p>
            ข้อมูลขายตามรหัสแบบที่กำหนดในทะเบียนปัจจุบัน · สำหรับตรวจภายใน
            ยังไม่ใช่แบบยื่นทางการ
          </p>
        )}
        {path === "reports/operations" && (
          <p>
            กำไรขั้นต้น + รายรับอื่น − ค่าใช้จ่าย − ต้นทุนยากักแยก ·
            ยังไม่ปรับภาษีและรายการบัญชีปิดงวด
          </p>
        )}
        {khay && (
          <>
            <p className="mb-4">
              บัญชีการซื้อยา · ใช้วันที่รับสินค้าและหน่วยฐาน ตามการเลือก ขย.9 ปัจจุบัน
              พิมพ์เฉพาะผลที่กรอง
            </p>
            {createPortal(
              <section className="khay-print">
                <h2>บัญชีการซื้อยา (แบบ ขย.๙)</h2>
                <p>
                  {location === "central"
                    ? "คลังกลาง"
                    : me.branches.find((b: Row) => b.branch_id === branch)
                        ?.name}{" "}
                  · {from} ถึง {to} {query && " · ค้นหา " + query}
                </p>
                <table>
                  <thead>
                    <tr>
                      {[
                        "ลำดับที่",
                        "วัน เดือน ปี ที่ซื้อ",
                        "ชื่อผู้ขาย",
                        "ชื่อยา",
                        "เลขที่หรืออักษรของครั้งที่ผลิต",
                        "จำนวน / ปริมาณ",
                        "ลายมือชื่อผู้มีหน้าที่ปฏิบัติการ",
                        "หมายเหตุ",
                      ].map((h) => (
                        <th key={h}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => (
                      <tr key={i}>
                        <td>{i + 1}</td>
                        <td>{r.purchase_date}</td>
                        <td>{r.seller_name}</td>
                        <td>{r.drug_name}</td>
                        <td>{r.lot}</td>
                        <td>
                          {String(r.quantity)
                            .replace(/(\.\d*?)0+$/, "$1")
                            .replace(/\.$/, "")}{" "}
                          {r.base_unit}
                        </td>
                        <td></td>
                        <td></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>,
              document.body,
            )}
          </>
        )}
        {data.isLoading ? (
          <p className="center">กำลังโหลด…</p>
        ) : data.isError ? (
          <p role="alert">{message(data.error)}</p>
        ) : !rows.length && !query && fields && (!permission || can(permission)) ? (
          <div className="center empty-start">
            <p>ยังไม่มีรายการ</p>
            <Button type="button" variant="outline" onClick={() => open({ title: "เพิ่ม" + title, path: create || path, fields })}>
              <Plus /> เริ่มสร้างรายการแรก
            </Button>
          </div>
        ) : (
          <Table
            refs={refs}
            rows={rows}
            action={page === "reports" ? undefined : actions}
          />
        )}
        {paged && (
          <div className="actions mt-4">
            <Button
              variant="outline"
              disabled={!offset}
              onClick={() => skip(offset - 15)}
            >
              <ArrowLeft />
            </Button>{" "}
            หน้า {offset / 15 + 1}{" "}
            <Button
              variant="outline"
              disabled={rows.length < 15}
              onClick={() => skip(offset + 15)}
            >
              <ArrowRight />
            </Button>
          </div>
        )}
      </section>
      {job && <Action job={job} close={() => run(undefined)} />}
      {newBarcode&&<BarcodeRegistration barcode={newBarcode} close={()=>setNewBarcode(undefined)} onSaved={()=>{}}/>}
      {detail && (
        <Details
          path={path}
          row={detail}
          close={() => view(undefined)}
          run={open}
        />
      )}
      {bill && <Receipt id={bill} close={() => print("")} />}
    </>
  );
}
