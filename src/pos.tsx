import { embedded } from "./api";
import { Scanner } from "./scanner";
import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams, useNavigate } from "react-router-dom";
import {
  ScanBarcode,
  Pill,
  Plus,
  Minus,
  ShoppingCart,
  Trash2,
  Pause,
  Search,
  Package,
  Banknote,
} from "lucide-react";
import { toast } from "sonner";

import { Button, Modal } from "./components/ui";
import {
  Row,
  type Shift,
  type Quote,
  cache,
  request,
  useData,
  write,
  useApp,
  money,
  num,
  message,
  errorToast,
} from "./api";
import { Receipt } from "./work";
import { changeDue, chooseSaleUnit, hasSaleStock } from "./utils";
export default function Pos() {
  return embedded ? (
    <>
      <h1>คำสั่งขายส่ง</h1>
      <Sale id={1} active />
    </>
  ) : (
    <RetailWindows />
  );
}
function RetailWindows() {
  const [windows, update] = useState([1]);
  const [current, activate] = useState(1);
  const next = useRef(2);
  return (
    <>
      <div className="between heading">
        <h1>ขายหน้าร้าน</h1>
        <div className="actions">
          <Link className="btn outline-btn" to="/sales">
            บิลพักและประวัติ
          </Link>
          <Button
            onClick={() => {
              const id = next.current++;
              update([...windows, id]);
              activate(id);
            }}
          >
            <Plus />
            เปิดหน้าต่างขาย
          </Button>
        </div>
      </div>
      <div className="tabs" aria-label="หน้าต่างขาย">
        {windows.map((id) => (
          <button
            key={id}
            aria-pressed={id === current}
            className={id === current ? "active" : ""}
            onClick={() => activate(id)}
          >
            POS {id}
          </button>
        ))}
      </div>
      {windows.map((id) => (
        <div key={id} hidden={current !== id}>
          <Sale
            id={id}
            active={current === id}
            close={
              windows.length === 1
                ? undefined
                : () => {
                    const remaining = windows.filter((x) => x !== id);
                    update(remaining);
                    activate(remaining[remaining.length - 1]);
                  }
            }
          />
        </div>
      ))}
    </>
  );
}
function Sale({
  id,
  active,
  close,
}: {
  id: number;
  active: boolean;
  close?: () => void;
}) {
  const { can, info } = useApp();
  const [search] = useSearchParams(),
    nav = useNavigate();
  const [resume, clearResume] = useState(
    id === 1 ? search.get("resume") : null,
  );
  useEffect(() => {
    if (active && window.innerWidth > 740) input.current?.focus();
  }, [active]);

  const [bulk, setBulk] = useState(embedded || search.has("bulk")),
    [warehouse, setWh] = useState(info.warehouses[0]?.id || ""),
    [customer, buyer] = useState(""),
    [shift, session] = useState("");
  const [q, filter] = useState(""),
    [code, scan] = useState(""),
    [cart, set] = useState<Row[]>([]),
    [bill, receipt] = useState(""),
    [payment, pay] = useState(""),
    [cash, tender] = useState(""),
    [ref, reference] = useState(""),
    [working, busy] = useState(false);
  const input = useRef<HTMLInputElement>(null),
    lock = useRef(false),
    key = useRef({ signature: "", value: "" });
  const catalog = useData(
    "pos/catalog",
    { warehouse_id: warehouse, q },
    !!warehouse,
    active ? 15000 : undefined,
  );
  const customers = useData("pos/buyers"),
    sessions = useData<Shift[]>("cash/sessions");
  const saved = useData<Row>("pos/receipt", { sale_id: resume }, !!resume);
  const items = cart.map(({ unit_id, quantity, discount }) => ({
    unit_id,
    quantity,
    discount,
  }));
  const body = {
    warehouse_id: warehouse,
    customer_id: customer || undefined,
    items,
  };

  const [quote, result] = useState<Quote>(),
    [err, error] = useState("");
  const signature = JSON.stringify({ ...body, wholesale: bulk });
  useEffect(() => {
    let active = true;
    error("");
    result(undefined);
    if (!resume && items.length) {
      const timer = setTimeout(
        () =>
          write("pos/validate", JSON.parse(signature))
            .then((x) => {
              if (active) result(x);
            })
            .catch((e) => {
              if (active) error(message(e));
            }),
        170,
      );
      return () => {
        active = false;
        clearTimeout(timer);
      };
    }
  }, [signature, resume]);
  const shown = resume ? saved.data?.items || [] : cart;
  const wholesale = resume ? !!saved.data?.sale.wholesale_id : bulk;
  const total = resume ? saved.data?.sale.total : quote?.total;
  const available = catalog.data || [];
  const grouped = Array.from(new Set(available.map((x) => x.id))).map((id) =>
    available.filter((x) => x.id === id),
  );
  function add(unit: Row, options: Row[]) {
    if (resume || lock.current) return;
    if (!unit.prices?.[bulk ? "Wholesale" : "Retail"])
      return toast.error("ยังไม่ตั้งราคาหน่วยนี้");
    if (!hasSaleStock(unit)) return toast.error("สต็อกไม่พอสำหรับหน่วยนี้");
    set((prev) =>
      prev.some((x) => x.unit_id === unit.unit_id)
        ? prev.map((x) =>
            x.unit_id === unit.unit_id
              ? { ...x, quantity: String(Number(x.quantity) + 1) }
              : x,
          )
        : [...prev, { ...unit, quantity: "1", discount: "0", options }],
    );
    if (window.innerWidth > 740) input.current?.focus();
  }
  async function barcode(value = code.trim()) {
    if (!value || !warehouse) return;
    scan("");
    try {
      const rows: Row[] = await request("pos/catalog", {
        warehouse_id: warehouse,
        barcode: value,
      });
      const row = rows.find((x) => x.matched);
      if (row) add(row, rows);
      else toast.error("ไม่พบบาร์โค้ด");
    } catch (e) {
      errorToast(e);
    }
  }
  function patch(i: number, values: Row) {
    set(cart.map((r, j) => (i === j ? { ...r, ...values } : r)));
  }
  async function submit(mode: string) {
    if (lock.current || !total) return;
    lock.current = true;
    busy(true);
    const sig = JSON.stringify([signature, resume, mode, ref, shift]);
    if (sig !== key.current.signature)
      key.current = { signature: sig, value: crypto.randomUUID() };
    const k = key.current.value;
    try {
      const session_id = shift || undefined;
      let sale_id = resume;
      if (!resume) {
        const checked = await write(
          "pos/validate",
          JSON.parse(signature),
          "POST",
          k + "-check",
        );
        if (checked.total !== total) {
          result(checked);
          pay("");
          throw Error("ราคามีการเปลี่ยนแปลง โปรดตรวจยอดใหม่");
        }
        if (bulk || mode !== "cash")
          sale_id = (
            await write(
              bulk ? "wholesale/orders" : "pos/suspend",
              { ...body, expected_total: total },
              "POST",
              k + "-draft",
            )
          ).id;
      }
      if (mode === "qr") {
        await write("pos/qr", { sale_id, reference: ref }, "POST", k + "-qr");
        toast.info("บันทึก QR รอการยืนยัน · ยังไม่ได้รับเงิน");
      } else if (mode === "hold") toast.success("พักบิลแล้ว");
      else {
        const r = sale_id
          ? await write(
              "pos/checkout",
              { sale_id, credit: mode === "credit", session_id },
              "POST",
              k,
            )
          : await write(
              "pos/sales",
              { ...body, expected_total: total, session_id },
              "POST",
              k,
            );
        receipt(r.id);
      }
      cache.invalidateQueries();
      pay("");
      set([]);
      tender("");
      reference("");
      buyer("");
      key.current.signature = "";
      if (resume) {
        clearResume(null);
        nav(
          embedded
            ? mode === "qr"
              ? "/wholesale"
              : "/sales?id=" + resume
            : "/pos",
          { replace: true },
        );
      }
    } catch (e) {
      errorToast(e);
    } finally {
      lock.current = false;
      busy(false);
    }
  }
  const ready =
    (!embedded || !resume || !!saved.data?.sale.wholesale_id) &&
    !!total &&
    !err &&
    (!bulk || !!customer || !!resume) &&
    !saved.data?.sale.qr_pending &&
    !working;
  useEffect(() => {
    if (!active || working || payment || bill) return;
    const fn = (e: KeyboardEvent) => {
      if (document.querySelector('[role="dialog"]')) return;
      if (e.key === "F2") {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === "F8" && !payment && ready && !bill) {
        e.preventDefault();
        pay("cash");
      }
    };
    window.addEventListener("keydown", fn);
    return () => window.removeEventListener("keydown", fn);
  }, [active, working, ready, payment, bill]);
  const due = changeDue(cash, total);
  return (
    <>
      <div className="pos">
        <div>
          <div className="actions mb-4">
            {close && (
              <Button
                variant="outline"
                disabled={working}
                onClick={() => {
                  if (
                    cart.length &&
                    !window.confirm(
                      "ทิ้งรายการใน POS " + id + " และปิดหน้าต่างนี้หรือไม่",
                    )
                  )
                    return;
                  if (resume)
                    nav(embedded ? "/wholesale" : "/pos", { replace: true });
                  close();
                }}
              >
                ปิด POS {id}
              </Button>
            )}
            <select
              aria-label="คลังขาย"
              className="compact"
              value={resume ? saved.data?.sale.warehouse_id : warehouse}
              disabled={!!cart.length || !!resume}
              onChange={(e) => setWh(e.target.value)}
            >
              {info.warehouses.map((w: Row) => (
                <option key={w.id} value={w.id}>
                  คลัง {w.code}
                </option>
              ))}
            </select>
            {!embedded && can("wholesale") && (
              <select
                className="compact"
                aria-label="ประเภทการขาย"
                value={wholesale ? "bulk" : "retail"}
                disabled={!!cart.length || !!resume}
                onChange={(e) => setBulk(e.target.value === "bulk")}
              >
                <option value="retail">ราคาปลีก</option>
                <option value="bulk">ราคาส่ง</option>
              </select>
            )}
          </div>
          {resume ? (
            <div className="panel">
              <h2>กลับมาขายบิลพัก</h2>
              <p>{saved.data?.sale.number}</p>
              <p>
                {saved.data?.sale.qr_pending
                  ? "QR รอการยืนยัน"
                  : saved.error
                    ? message(saved.error)
                    : "ใช้ราคาที่บันทึกไว้ในบิล"}
              </p>
              <Link to="/sales" className="more">
                กลับไปยังประวัติ
              </Link>
            </div>
          ) : (
            <>
              <div className="scan-actions mb-2">
                <Scanner
                  label="สแกนเพิ่มลงตะกร้า"
                  disabled={!warehouse || working}
                  onCode={barcode}
                />
              </div>
              <div className="field scan">
                <ScanBarcode />
                <input
                  ref={input}
                  autoFocus={window.innerWidth > 740}
                  value={code}
                  onChange={(e) => scan(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") barcode();
                  }}
                  placeholder="สแกนบาร์โค้ด แล้วกด Enter"
                />
                <kbd>F2</kbd>
              </div>
              <div className="field my-3">
                <Search />
                <input
                  value={q}
                  onChange={(e) => filter(e.target.value)}
                  placeholder="ค้นหาชื่อสินค้า สารสำคัญ หรือ SKU"
                />
              </div>
              {!warehouse
                ? "ยังไม่มีคลังขายในสาขานี้"
                : catalog.isLoading
                  ? "กำลังโหลด…"
                  : catalog.error
                    ? message(catalog.error)
                    : !grouped.length
                      ? "ไม่พบสินค้า"
                      : null}
              <div className="gridcards">
                {grouped.map((options) => {
                  const r = chooseSaleUnit(options, bulk)!;
                  const price = r.prices?.[bulk ? "Wholesale" : "Retail"];
                  const Icon = r.medicine ? Pill : Package;
                  return (
                    <button
                      key={r.id}
                      className="panel item"
                      disabled={!hasSaleStock(r)}
                      onClick={() => add(r, options)}
                    >
                      <div className="between">
                        <span
                          className={"tile " + (r.medicine ? "green" : "blue")}
                        >
                          <Icon />
                        </span>
                        <small>{r.sku}</small>
                      </div>
                      <h3>{r.name}</h3>
                      <small>คงเหลือ {num(r.available)} หน่วยฐาน · ขายเป็น {r.unit}</small>
                      <div className="between mt-3">
                        <b>
                          {price == null ? (bulk ? "ยังไม่ตั้งราคาส่ง" : "ยังไม่ตั้งราคาปลีก") : "฿" + money(price) + " / " + r.unit}
                        </b>
                        <Plus />
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
        <section className="panel basket">
          <h2>
            <ShoppingCart /> ตะกร้าสินค้า ({shown.length})
          </h2>
          {!resume && (
            <select
              className="my-3"
              value={customer}
              aria-label="ลูกค้า"
              onChange={(e) => buyer(e.target.value)}
            >
              <option value="">{bulk ? "เลือกลูกค้าขายส่ง" : "ลูกค้าทั่วไป"}</option>
              {customers.data?.map((c) => (
                <option value={c.id} key={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
          {sessions.data?.length ? (
            <select
              aria-label="กะ"
              value={shift}
              onChange={(e) => session(e.target.value)}
            >
              <option value="">อัตโนมัติเมื่อเปิดกะเดียว</option>
              {sessions.data.map((s) => (
                <option key={s.id} value={s.id}>
                  กะ {s.code} · {s.id.slice(0, 8)}
                </option>
              ))}
            </select>
          ) : null}
          {!shown.length && (
            <div className="center">
              <ShoppingCart /> เลือกสินค้าหรือสแกนบาร์โค้ด
            </div>
          )}
          {shown.map((r: Row, i: number) => (
            <div className="cartline" key={i}>
              <div className="between">
                <b>{r.name}</b>
                {!resume && (
                  <button
                    aria-label="ลบ"
                    onClick={() => set(cart.filter((x) => x !== r))}
                  >
                    <Trash2 />
                  </button>
                )}
              </div>
              {resume ? (
                <p>
                  {num(r.quantity)} × ฿{money(r.unit_price)}
                </p>
              ) : (
                <>
                  <div className="actions">
                    <button
                      aria-label="ลดจำนวน"
                      onClick={() =>
                        patch(i, {
                          quantity: String(Math.max(1, +r.quantity - 1)),
                        })
                      }
                    >
                      <Minus />
                    </button>
                    <input
                      aria-label="จำนวน"
                      type="number"
                      min="0"
                      value={r.quantity}
                      onChange={(e) => patch(i, { quantity: e.target.value })}
                    />
                    <button
                      aria-label="เพิ่มจำนวน"
                      onClick={() =>
                        patch(i, { quantity: String(+r.quantity + 1) })
                      }
                    >
                      <Plus />
                    </button>
                    <select
                      value={r.unit_id}
                      onChange={(e) =>
                        patch(
                          i,
                          r.options.find(
                            (o: Row) => o.unit_id === e.target.value,
                          ),
                        )
                      }
                    >
                      {r.options.map((o: Row) => (
                        <option
                          key={o.unit_id}
                          disabled={!o.prices?.[bulk ? "Wholesale" : "Retail"]}
                          value={o.unit_id}
                        >
                          {o.unit} ×{num(o.factor)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="between">
                    <small>
                      เริ่มต้น ฿{money(r.prices?.[bulk ? "Wholesale" : "Retail"])} /{" "}
                      {r.unit}
                    </small>
                    {can("discount") && !bulk && (
                      <label>
                        ส่วนลด{" "}
                        <input
                          aria-label="ส่วนลด"
                          type="number"
                          min="0"
                          value={r.discount}
                          onChange={(e) =>
                            patch(i, { discount: e.target.value })
                          }
                        />
                      </label>
                    )}
                  </div>
                </>
              )}
            </div>
          ))}
          {!resume && quote && <div className="linebox">
            <b>ราคาตามสต็อกที่จัดสรรจริง</b>
            {quote.items.map((r,i)=><div className="between" key={i}><small>{cart.find(x=>x.unit_id===r.unit_id)?.name} · {num(r.quantity)} × ฿{money(r.unit_price)}</small><small>ส่วนลด ฿{money(r.discount)}</small>{r.lots?.map(l=><small key={l.batch_id}>LOT {l.lot} · {num(l.quantity)} หน่วยฐาน · {l.expires_on||"ไม่ระบุ"}</small>)}</div>)}
          </div>}
          {err && <p role="alert">{err}</p>}
          <div className="between my-4">
            <b>ยอดสุทธิ</b>
            <h1>฿{money(total ?? 0)}</h1>
          </div>
          <Button
            className="w-full"
            disabled={!ready}
            onClick={() => pay("cash")}
          >
            <Banknote /> ชำระเงินสด · F8
          </Button>
          <div className="actions mt-3">
            {!resume && (
              <Button
                disabled={!ready}
                variant="outline"
                onClick={() => submit("hold")}
              >
                <Pause /> พักบิล
              </Button>
            )}
            <Button
              disabled={!ready}
              variant="outline"
              onClick={() => pay("qr")}
            >
              QR
            </Button>
            {wholesale && (
              <Button
                disabled={!ready}
                variant="outline"
                onClick={() => pay("credit")}
              >
                ขายเชื่อ
              </Button>
            )}
          </div>
        </section>
      </div>
      {active && payment && (
        <Modal
          title={
            payment === "cash"
              ? "ชำระเงินสด"
              : payment === "credit"
                ? "ขายเชื่อ"
                : "บันทึก QR รอยืนยัน"
          }
          close={() => !working && pay("")}
        >
          <h1>฿{money(total)}</h1>
          {payment === "cash" ? (
            <>
              <label>
                รับเงิน
                <input
                  autoFocus={window.innerWidth > 740}
                  type="number"
                  value={cash}
                  onChange={(e) => tender(e.target.value)}
                />
              </label>
              <p>เงินทอน ฿{money(due)}</p>
            </>
          ) : payment === "qr" ? (
            <label>
              เลขอ้างอิง (ยังไม่ยืนยันการชำระ)
              <input value={ref} onChange={(e) => reference(e.target.value)} />
            </label>
          ) : null}
          <Button
            className="mt-4"
            disabled={
              !ready ||
              (payment === "cash" && due === null) ||
              (payment === "qr" && !ref.trim())
            }
            onClick={() => submit(payment)}
          >
            {payment === "qr" ? "บันทึกรอยืนยัน" : "ยืนยันรายการ"}
          </Button>
        </Modal>
      )}
      {active && bill && <Receipt id={bill} close={() => receipt("")} />}
    </>
  );
}
