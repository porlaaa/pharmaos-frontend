import { embedded, host, errorToast } from "./api";
import { useEffect, useRef, useState } from "react";
import { ScanBarcode } from "lucide-react";
import { Button, Modal } from "./components/ui";
import { message } from "./api";
const reader = async () =>
  new (await import("@zxing/browser")).BrowserMultiFormatOneDReader();
type Props = {
  onCode: (code: string) => void | Promise<void>;
  label?: string;
  disabled?: boolean;
};
export function Scanner({ label = "สแกนบาร์โค้ด", onCode, disabled }: Props) {
  const [open, set] = useState(false);
  return (
    <>
      <Button
        disabled={disabled}
        variant="outline"
        type="button"
        onClick={() =>
          embedded
            ? void host("scan")
                .then((code) => code && onCode(code))
                .catch(errorToast)
            : set(true)
        }
      >
        <ScanBarcode />
        {label}
      </Button>
      {open && <Capture close={() => set(false)} onCode={onCode} />}
    </>
  );
}
function Capture({ onCode, close }: Props & { close: () => void }) {
  const video = useRef<HTMLVideoElement>(null);
  const [note, show] = useState("กำลังเปิดกล้องหลัง…");
  const [code, set] = useState("");
  const [busy, wait] = useState(false);
  const [attempt, restart] = useState(0);
  const stop = useRef(() => {});
  const lock = useRef(false);
  const live = useRef(true);
  useEffect(() => {
    live.current = true;
    return () => {
      live.current = false;
    };
  }, []);
  const submit = useRef<(code: string) => Promise<void>>(async () => {});
  submit.current = async (value) => {
    if (!live.current || lock.current || !value.trim()) return;
    lock.current = true;
    wait(true);
    stop.current();
    set(value.trim());
    try {
      await onCode(value.trim());
      close();
    } catch (e) {
      show(message(e));
      wait(false);
      lock.current = false;
    }
  };
  useEffect(() => {
    let ended = false,
      stream: MediaStream | undefined,
      timer: number | undefined;
    show("กำลังเปิดกล้องหลัง…");
    const el = video.current!;
    function halt() {
      ended = true;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
      if (el.srcObject === stream) el.srcObject = null;
    }
    stop.current = halt;
    const hide = () => {
      if (document.hidden) {
        halt();
        show("หยุดกล้องแล้ว แตะเปิดกล้องอีกครั้ง");
      }
    };
    document.addEventListener("visibilitychange", hide);
    async function start() {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
        show("กล้องสดต้องใช้ HTTPS เลือกภาพหรือกรอกรหัสแทนได้");
        return;
      }
      try {
        const decoder = await reader();
        if (ended) return;
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: "environment" },
            width: { ideal: 1280 },
          },
          audio: false,
        });
        if (ended) return halt();
        el.srcObject = stream;
        await el.play();
        if (ended) return halt();
        const canvas = document.createElement("canvas"),
          ctx = canvas.getContext("2d", { willReadFrequently: true })!;
        show("วางเส้นบาร์โค้ดแนวตั้งให้ครบในกรอบ");
        timer = window.setInterval(() => {
          if (ended || !el.videoWidth) return;
          canvas.width = el.videoWidth;
          canvas.height = Math.floor(el.videoHeight * 0.55);
          ctx.drawImage(
            el,
            0,
            (el.videoHeight - canvas.height) / 2,
            canvas.width,
            canvas.height,
            0,
            0,
            canvas.width,
            canvas.height,
          );
          try {
            void submit.current(decoder.decodeFromCanvas(canvas).getText());
          } catch {
            /* No complete barcode in this frame. */
          }
        }, 250);
      } catch {
        if (!ended) {
          halt();
          show("เปิดกล้องไม่ได้ กรุณาอนุญาตกล้อง หรือเลือกภาพสินค้า");
        }
      }
    }
    void start();
    return () => {
      halt();
      document.removeEventListener("visibilitychange", hide);
    };
  }, [attempt]);
  async function image(file?: File) {
    if (!file || lock.current) return;
    stop.current();
    wait(true);
    if (file.size > 16 * 1024 * 1024) {
      show("กรุณาเลือกภาพขนาดไม่เกิน 16 MB");
      wait(false);
      return;
    }
    const url = URL.createObjectURL(file);
    try {
      const result = await (await reader()).decodeFromImageUrl(url);
      await submit.current(result.getText());
    } catch {
      show("อ่านภาพไม่ได้ ลองถ่ายใกล้ขึ้นให้เห็นรหัสครบทุกหลัก");
    } finally {
      URL.revokeObjectURL(url);
      wait(false);
    }
  }
  return (
    <Modal title="สแกนบาร์โค้ดสินค้า" close={close}>
      <div className="scanner-preview">
        <video ref={video} muted playsInline autoPlay />
      </div>
      <p role="status" className="my-3">
        {note}
      </p>
      <div className="actions">
        <Button
          type="button"
          variant="outline"
          disabled={busy}
          onClick={() => restart((x) => x + 1)}
        >
          เปิดกล้องอีกครั้ง
        </Button>
        <label className="btn outline-btn">
          ถ่ายภาพหรือเลือกไฟล์
          <input
            className="sr-only"
            type="file"
            accept="image/*"
            disabled={busy}
            onChange={(e) => {
              void image(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
      </div>
      <p className="my-3">
        <small>อ่านภาพบนเครื่อง ส่งเฉพาะรหัสสินค้า</small>
      </p>
      <input
        aria-label="รหัสบาร์โค้ด"
        placeholder="หรือกรอกรหัสสินค้า"
        maxLength={160}
        value={code}
        disabled={busy}
        onChange={(e) => {
          stop.current();
          set(e.target.value);
          show("ตรวจสอบรหัสแล้วกดใช้รหัสนี้");
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void submit.current(code);
          }
        }}
      />
      <Button
        className="mt-3 w-full"
        type="button"
        disabled={!code.trim() || busy}
        onClick={() => void submit.current(code)}
      >
        ใช้รหัสนี้
      </Button>
    </Modal>
  );
}
