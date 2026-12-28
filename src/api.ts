import axios from "axios";
import { useQuery, QueryClient } from "@tanstack/react-query";
import { createContext, useContext } from "react";
import { toast } from "sonner";
export type Shift = {
  id: string;
  code: string;
  opening: string;
  expected: string;
  employee_id: string;
};
export type Quote = {
  total: string;
  items: {
    unit_id: string;
    quantity: string;
    unit_price: string;
    discount: string;
    lots?: {batch_id:string;lot:string;quantity:string;expires_on:string}[];
  }[];
};
export type Row = Record<string, any>;
export const cache = new QueryClient({
  defaultOptions: {
    queries: { retry: false, staleTime: 20000, refetchOnWindowFocus: false },
  },
});
const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE || "/api/v1",
  timeout: 18000,
});
export const org =
  import.meta.env.VITE_ORG_ID || "d5a45a65-8cfb-19b8-1e40-814d7418b1a6";
let token = "",
  pending: Promise<void> | undefined,
  epoch = 0;
export const embedded = import.meta.env.MODE === "mobile";
export let branch = embedded ? "" : sessionStorage.branch || "";
export function change(id: string) {
  branch = id;
  if (!embedded) sessionStorage.branch = id;
  cache.clear();
}
function accept(data: Row) {
  token = data.access_token;
  sessionStorage.refresh = data.refresh_token;
  sessionStorage.org = data.org_id || sessionStorage.org;
}
export async function login(input: Row) {
  const { data } = await http.post("auth/login", input);
  accept({ ...data, org_id: input.org_id });
}
export function clear() {
  epoch++;
  token = "";
  if (embedded) return void host("exit");
  sessionStorage.removeItem("refresh");
  sessionStorage.removeItem("branch");
  sessionStorage.removeItem("org");
  branch = "";
  cache.clear();
  window.dispatchEvent(new Event("expired"));
}
export function restore() {
  const gen = epoch;
  return (pending ??= http
    .post("auth/refresh", {
      org_id: sessionStorage.org,
      refresh_token: sessionStorage.refresh,
    })
    .then(({ data }) => {
      if (epoch === gen) accept(data);
    })
    .catch((e) => {
      if (epoch === gen) clear();
      throw e;
    })
    .finally(() => {
      pending = undefined;
    }));
}
export function message(e: unknown) {
  if (!axios.isAxiosError(e))
    return e instanceof Error ? e.message : "ทำรายการไม่สำเร็จ";
  const code = e.response?.data?.error;
  return (
    (
      {
        supplier_credit_required: "ตั้งเจ้าหนี้แล้ว กรุณาตรวจสอบใบลดหนี้ผู้ขายก่อนคืนสินค้า",
        invoice_exceeds_received: "ยอดใบแจ้งหนี้เกินมูลค่าสุทธิที่รับสินค้าแล้ว",
        credit_overdue: "ลูกค้ามียอดค้างเกินกำหนด",
        over_delivery: "ตรวจสอบยอดส่งหรือรายการที่คืนแล้ว",
        nothing_remaining: "ไม่มีสินค้าค้างรับ",
        cancelled: "เอกสารถูกยกเลิกแล้ว",
        already_dispatched: "ส่งสินค้าแล้ว ยกเลิกใบโอนไม่ได้",
        cash_session_required: "กรุณาเปิดกะและเลือกกะเงินสดของคุณ",
        cash_reason_required: "ยอดเงินไม่ตรง กรุณาระบุเหตุผลส่วนต่าง",
        stale_count: "ยอดสต็อกเปลี่ยนแล้ว กรุณาตรวจนับใหม่",
        no_variance: "ยอดตรงกัน ไม่ต้องปรับสต็อก",
        lot_conflict: "LOT เดิมมีวันหมดอายุไม่ตรงกัน หรือถูกเรียกคืน",
        duplicate_supplier_document: "มีเอกสารผู้จำหน่ายเลขนี้แล้วในรายการที่คุณเข้าถึงได้ กรุณาเปิดใบเดิม",
        document_reference_required: "กรุณาระบุเลขเอกสารและวันที่เอกสารคู่กัน",
        duplicate_barcode: "บาร์โค้ดนี้มีในทะเบียนแล้ว กรุณาสแกนใหม่",
        lot_exists: "LOT นี้มีแล้ว โปรดรับเข้าผ่านเอกสารจัดซื้อ",
        mixed_price_unit_precision: "จำนวนในแต่ละชั้นราคาแบ่งหน่วยนี้ไม่ลงตัว กรุณาขายด้วยหน่วยย่อย",
        price_changed: "ราคาเปลี่ยนแล้ว กรุณาตรวจสอบตะกร้า",
        unit_precision: "จำนวนหน่วยฐานต้องมีทศนิยมไม่เกิน 6 ตำแหน่ง",
        overpayment: "ยอดชำระเกินยอดลูกหนี้",
        idempotency_conflict: "ข้อมูลเปลี่ยนจากคำขอเดิม กรุณาตรวจสอบประวัติรายการ",
        insufficient_stock: "สินค้าไม่เพียงพอ หรือไม่มีล็อตพร้อมขาย",
        duplicate: "ข้อมูลซ้ำ กรุณาตรวจสอบอีกครั้ง",
        invalid_credentials: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง",
        invalid_input:
          "ตรวจสอบข้อมูล " + (e.response?.data.fields?.flat().join(", ") || ""),
        business_rule: "ไม่ผ่านเงื่อนไข ตรวจสอบล็อต จำนวน และการอนุมัติ",
        invalid_date_range: "วันเริ่มต้นต้องไม่เกินวันสิ้นสุด",
        invalid_discount: "ส่วนลดไม่ถูกต้อง",
        qr_unconfirmed: "รอการยืนยัน QR",
        over_receipt: "เกินยอดสั่งซื้อ",
        expired_receipt: "วันหมดอายุถึงกำหนดแล้ว ไม่สามารถรับเข้าสต็อกได้",
        vision_not_configured: "ยังไม่ได้ตั้งค่าระบบ AI สำหรับอ่านเอกสาร",
        vision_unavailable: "AI อ่านเอกสารไม่สำเร็จ โปรดตรวจต้นฉบับและกรอกเอง",
        suspension_expired: "บิลพักหมดอายุแล้ว",
        credit_limit: "เกินวงเงิน",
        price_missing: "ยังไม่ได้ตั้งราคา",
        already_returned: "คืนรายการนี้แล้ว",
      } as Record<string, string>
    )[code] ||
    (
      {
        401: "เซสชันหมดอายุ",
        403: "ไม่มีสิทธิ์ดำเนินการ",
        404: "ไม่พบข้อมูล",
        409: "ข้อมูลขัดแย้ง กรุณาตรวจสอบ",
        429: "คำขอถี่เกินไป โปรดลองอีกครั้ง",
      } as Record<number, string>
    )[e.response?.status || 0] ||
    "ติดต่อระบบไม่ได้ กรุณาตรวจสอบสถานะก่อนลองซ้ำ"
  );
}
export async function request(
  path: string,
  data?: Row,
  method = "GET",
  key: string = crypto.randomUUID(),
) {
  if (embedded) return host("api", { path, data, method, key });
  const selected = branch,
    start = epoch;
  async function run() {
    return (
      await http.request({
        url: path,
        method,
        headers: {
          Authorization: "Bearer " + token,
          "X-Branch-Id": selected,
          "Idempotency-Key": key,
        },
        ...(method === "GET" ? { params: data } : { data }),
      })
    ).data;
  }
  const sent = token;
  try {
    return await run();
  } catch (e) {
    if (
      axios.isAxiosError(e) &&
      e.response?.status === 401 &&
      start === epoch
    ) {
      if (sent === token) await restore();
      if (start === epoch) return run();
    }
    throw e;
  }
}
export const write = (path: string, data: Row, method = "POST", key?: string) =>
  request(path, data, method, key);
export function useData<T = Row[]>(
  path: string,
  params?: Row,
  enabled = true,
  interval?: number,
) {
  return useQuery<T>({
    queryKey: [branch, path, params],
    queryFn: () => request(path, params),
    enabled: enabled && !!path,
    refetchInterval: interval,
  });
}
export const Context = createContext<{
  me: Row;
  info: Row;
  can: (scope: string) => boolean;
}>({ me: {}, info: {}, can: () => false });
export const useApp = () => useContext(Context);
export const errorToast = (e: unknown) => toast.error(message(e));
export const money = (n: unknown) =>
  n == null
    ? "—"
    : Number(n).toLocaleString("th-TH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      });
export const day = (delta = 0) =>
  new Date(Date.now() + 7 * 3600000 + delta * 86400000)
    .toISOString()
    .slice(0, 10);
export const shortDate = (x: string) =>
  new Date(x).toLocaleDateString("th-TH", {
    timeZone: "Asia/Bangkok",
    day: "numeric",
    month: "short",
    year: "2-digit",
  });
export const num = (x: unknown) =>
  Number(x).toLocaleString("th-TH", { maximumFractionDigits: 6 });

// Only the Expo host owns credentials. Responses are matched to this page instance.
const outstanding = new Map<string, (reply: Row) => void>();
export function host(action: string, payload: Row = {}): Promise<any> {
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      outstanding.delete(id);
      reject(Error("ยังไม่ได้รับผล กรุณาตรวจสอบก่อนทำซ้ำ"));
    }, 120000);
    outstanding.set(id, ({ error, value, status }) => {
      clearTimeout(timer);
      if (error)
        reject(
          status
            ? { isAxiosError: true, response: { status, data: error } }
            : Error(error),
        );
      else resolve(value);
    });
    const body = JSON.stringify({ id, action, ...payload });
    if ("ReactNativeWebView" in window)
      (
        window.ReactNativeWebView as { postMessage: (s: string) => void }
      ).postMessage(body);
    else window.parent.postMessage(body, "*");
  });
}
if (embedded) {
  if (!crypto.randomUUID)
    Object.defineProperty(crypto, "randomUUID", {
      value: () => {
        const b = crypto.getRandomValues(new Uint8Array(16));
        b[6] = (b[6] & 15) | 64;
        b[8] = (b[8] & 63) | 128;
        return Array.from(
          b,
          (v, i) =>
            ([4, 6, 8, 10].includes(i) ? "-" : "") +
            v.toString(16).padStart(2, "0"),
        ).join("");
      },
    });
  window.addEventListener("message", (event) => {
    if (window.parent !== window && event.source !== window.parent) return;
    const reply = event.data;
    if (!outstanding.has(reply?.id)) return;
    outstanding.get(reply.id)!(reply);
    outstanding.delete(reply.id);
  });
  window.print = () => {
    const source =
      document.querySelector<HTMLElement>(".modal") ??
      document.querySelector<HTMLElement>("section.khay-print");
    if (!source) return;
    const copy = source.cloneNode(true) as HTMLElement;
    const canvases = source.querySelectorAll("canvas");
    copy.querySelectorAll("canvas").forEach((canvas, index) => {
      const image = document.createElement("img");
      image.src = canvases[index].toDataURL();
      image.style.maxWidth = "100%";
      canvas.replaceWith(image);
    });
    copy
      .querySelectorAll("script,input,textarea,select")
      .forEach((el) => el.remove());
    void host("print", {
      html:
        '<meta charset="utf-8"><style>' +
        Array.from(
          document.querySelectorAll("style"),
          (s) => s.textContent,
        ).join("\n") +
        "</style>" +
        copy.outerHTML,
    }).catch(errorToast);
  };
}
