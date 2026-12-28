import { embedded } from "./api";
import { Link } from "react-router-dom";
import { useState } from "react";
import {
  BarChart,
  Bar,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
} from "recharts";
import {
  ArrowUpRight,
  ArrowRight,
  Banknote,
  CalendarDays,
  Boxes,
  Package,
  ShoppingCart,
  ClipboardList,
  Clock3,
  TriangleAlert,
  ChartColumn,
  Wallet,
  TrendingUp,
} from "lucide-react";
import { day, money, useData, useApp, Row, shortDate, num } from "./api";
import type { WorkspaceId } from "./navigation";
export default function Dashboard({ workspace = "pharmacy" }: { workspace?: WorkspaceId }) {
  const { info, can } = useApp();
  const [period, set] = useState(7);
  const now = day(),
    first = now.slice(0, 8) + "01",
    range = { from: day(1 - period), to: now };
  const daily = useData(
    "reports/daily",
    { from: first < range.from ? first : range.from, to: now },
    can("report"),
  );
  const profit = useData<Row>(
    "reports/profit",
    { from: first, to: now },
    can("report"),
  );
  const top = useData("reports/product", range, can("report"));
  const sales = useData("pos/sales", { status: "posted" }, can("pos"));
  const orders = useData("purchases", {}, can("purchase"));
  const assets = useData("reports/valuation", {}, can("report"));
  const debts = useData("reports/receivables", {}, can("report"));
  const alerts = useData<Row>("alerts", {}, can("inventory"), 60000);
  const chart = Array.from({ length: period }, (_, i) => {
    const date = day(1 - period + i);
    return {
      date: shortDate(date).split(" ").slice(0, 2).join(" "),
      ยอดขาย: Number(daily.data?.find((x) => x.bucket === date)?.net ?? 0),
    };
  });
  const sum = (a: Row[] | undefined, k: string) =>
    a?.reduce((n, r) => n + Number(r[k]), 0);
  const today = daily.data ? chart.at(-1)?.ยอดขาย : null;
  const cards = [
    ["ยอดขายวันนี้", today, Banknote, "green"],
    [
      "ยอดขายเดือนนี้",
      sum(
        daily.data?.filter((x) => x.bucket >= first),
        "net",
      ),
      CalendarDays,
      "blue",
    ],
    ["กำไรขั้นต้นเดือนนี้", profit.data?.gross_profit, TrendingUp, "violet"],
    ["สินค้าทั้งหมด", info.count, Package, "amber"],
  ] as const;
  const errors = [
    daily,
    profit,
    top,
    sales,
    orders,
    assets,
    debts,
    alerts,
  ].some((q) => q.isError);
  return (
    <>
      <div className="between heading">
        <div>
          <h1>ภาพรวมร้านยา</h1>
          <p className="muted">
            {new Date().toLocaleDateString("th-TH", {
              dateStyle: "full",
              timeZone: "Asia/Bangkok",
            })}
          </p>
        </div>
        {!embedded && workspace === "pharmacy" && can("pos") && (
          <Link className="btn primary" to="/pos">
            <ShoppingCart /> เปิดหน้าขาย
          </Link>
        )}
      </div>
      {workspace !== "pharmacy" && <p className="muted">ข้อมูลกิจการและสาขาที่เลือกอยู่ ไม่ใช่รายงานรวมข้ามนิติบุคคล</p>}
      <section className="panel actions mb-5" aria-label="เริ่มต้นงาน">
        {workspace !== "group" && can("catalog") && <Link className="btn outline-btn" to="/products?new=1"><Package /> เพิ่มสินค้า</Link>}
        {workspace !== "group" && can("purchase") && <Link className="btn outline-btn" to="/purchases?new=1"><ClipboardList /> สร้างใบสั่งซื้อ</Link>}
        {workspace !== "group" && can("inventory") && <Link className="btn outline-btn" to="/inventory"><Boxes /> ตรวจสต็อก</Link>}
        {workspace === "central" && can("wholesale") && <Link className="btn outline-btn" to="/wholesale"><ArrowRight /> คำสั่งขายส่ง</Link>}
        {workspace === "group" && can("admin") && <Link className="btn outline-btn" to="/settings"><ArrowRight /> ข้อมูลกิจการ</Link>}
      </section>
      {errors && <p role="alert">โหลดข้อมูลบางส่วนไม่สำเร็จ</p>}
      <div className="metrics">
        {cards.map(([label, n, Icon, c], i) => (
          <div
            key={label}
            className={"panel metric " + (i === 0 ? "featured" : "")}
          >
            <div className="flex gap-3 items-center">
              <span className={"tile " + c}>
                <Icon />
              </span>
              {label}
            </div>
            <strong>
              {i === 3 ? num(n) : n == null ? "—" : "฿" + money(n)}
              {i === 3 && <small> รายการ</small>}
            </strong>
          </div>
        ))}
      </div>
      <div className="dashgrid">
        <section className="panel">
          <div className="between mb-5">
            <h2>แนวโน้มยอดขาย</h2>
            <select
              className="compact"
              value={period}
              onChange={(e) => set(+e.target.value)}
            >
              {[7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  {n} วันล่าสุด
                </option>
              ))}
            </select>
          </div>
          {daily.data?.length ? (
            <div style={{ height: 220 }}>
              <ResponsiveContainer>
                <BarChart data={chart} margin={{ left: -6, right: 5, top: 8 }}>
                  <CartesianGrid
                    vertical={false}
                    stroke="var(--line)"
                    strokeDasharray="4 4"
                  />
                  <XAxis
                    axisLine={false}
                    tickLine={false}
                    dataKey="date"
                    tickMargin={10}
                    fontSize={11}
                  />
                  <YAxis
                    axisLine={false}
                    tickLine={false}
                    fontSize={11}
                    tickFormatter={(v) => "฿" + num(v)}
                  />
                  <Tooltip
                    cursor={{ fill: "#0ca99812" }}
                    contentStyle={{
                      background: "var(--card)",
                      borderRadius: 10,
                      border: "1px solid var(--line)",
                    }}
                  />
                  <Bar
                    dataKey="ยอดขาย"
                    fill="#0eab98"
                    maxBarSize={40}
                    radius={[6, 6, 0, 0]}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="center">
              {daily.isLoading
                ? "กำลังโหลด…"
                : daily.isError
                  ? "โหลดข้อมูลยอดขายไม่สำเร็จ"
                  : "ไม่มีข้อมูลยอดขาย"}
            </p>
          )}
        </section>
        <section className="panel">
          <h2>รายการที่ต้องดูแล</h2>
          <div className="mt-3">
            {(
              [
                [
                  "สต็อกต่ำ",
                  alerts.data?.low.length,
                  TriangleAlert,
                  "amber",
                  "inventory",
                ],
                [
                  "ใกล้หมดอายุ / หมดอายุ",
                  alerts.data?.expiry.length,
                  Clock3,
                  "rose",
                  "inventory",
                ],
                [
                  "ใบสั่งซื้อรออนุมัติ",
                  orders.data?.filter((x) => x.status === "draft").length,
                  ClipboardList,
                  "blue",
                  "purchases",
                ],
              ] as const
            )
              .filter(
                (item) =>
                  !embedded ||
                  can(item[4] === "purchases" ? "purchase" : "inventory"),
              )
              .map(([name, n, I, c, to]) => (
                <Link className="row" key={name} to={"/" + to}>
                  <span className={"tile " + c}>
                    <I />
                  </span>
                  <span className="grow">{name}</span>
                  <b>{n ?? "—"}</b>
                  <ArrowUpRight />
                </Link>
              ))}
          </div>
        </section>
        <section className="panel">
          <div className="between">
            <h2>รายการขายล่าสุด</h2>
            {can("pos") && (
              <Link className="more" to="/sales">
                ดูทั้งหมด <ArrowRight />
              </Link>
            )}
          </div>
          {sales.data?.length ? (
            sales.data.slice(0, 5).map((s) => (
              <Link className="row" key={s.id} to={"/sales?id=" + s.id}>
                <span className="tile green">
                  <ShoppingCart />
                </span>
                <div className="grow">
                  {s.number.slice(0, 10)}
                  <small>
                    {shortDate(s.posted_at ?? s.created_at)} ·{" "}
                    {s.wholesale_id ? "ขายส่ง" : "ขายปลีก"}
                  </small>
                </div>
                <span className="badge">ลงบัญชีแล้ว</span>
                <b>฿{money(s.total)}</b>
              </Link>
            ))
          ) : (
            <p className="center">ไม่มีรายการขาย</p>
          )}
        </section>
        <section className="panel">
          <h2>สินค้าขายดี</h2>
          <small>{period} วันล่าสุด · หน่วยฐาน</small>
          {top.data?.length ? (
            top.data.slice(0, 5).map((r, i) => (
              <div key={i} className="row">
                <span className="tile green">{i + 1}</span>
                <span className="grow">{r.name}</span>
                <b>{num(r.units)}</b>
              </div>
            ))
          ) : (
            <p className="center">ไม่มีข้อมูล</p>
          )}
        </section>
      </div>
      <div className="panel flex gap-6 flex-wrap mt-5">
        <span>
          <Boxes /> มูลค่าสต็อก ฿{money(sum(assets.data, "valuation"))}
        </span>
        <span>
          <Wallet /> ลูกหนี้คงค้าง ฿{money(sum(debts.data, "outstanding"))}
        </span>
        {can("report") && (
          <Link className="more" to="/reports">
            <ChartColumn /> รายงานสาขา
          </Link>
        )}
      </div>
    </>
  );
}
