# Frontend ของ PharmaOS

หาก clone เฉพาะเว็บ รัน `npm.cmd ci --ignore-scripts` แล้ว `npm.cmd run build` จากราก repo นี้ได้โดยตรง สำหรับ E2E ให้ใช้ [ชุดรวม](https://github.com/porlaaa/pharmaos/blob/main/docs/repositories.md)

[เริ่มเดโมทั้งระบบ](https://github.com/porlaaa/pharmaos/blob/main/README.md) · [คู่มือสแกนบนมือถือ](https://github.com/porlaaa/pharmaos/blob/main/docs/mobile-scanning.md) · [API](https://github.com/porlaaa/pharmaos-backend/blob/main/docs/api-reference.md)

[ภาพหน้าจอขาย](https://github.com/porlaaa/pharmaos/blob/main/docs/screens/pos.png)

## แก้หน้าจอที่ไหน

| ไฟล์ใน src | หน้าที่ |
| --- | --- |
| [main.tsx](src/main.tsx) และ [dashboard.tsx](src/dashboard.tsx) | เข้าสู่ระบบ จัดหน้า และแสดงภาพรวม |
| [pos.tsx](src/pos.tsx) และ [scanner.tsx](src/scanner.tsx) | หน้าขายและการอ่านบาร์โค้ด |
| [registry.ts](src/registry.ts), [work.tsx](src/work.tsx), [forms.tsx](src/forms.tsx) | เมนู แท็บ รายการ และฟอร์มงานหลังร้าน |
| [api.ts](src/api.ts) | Axios, TanStack Query, เซสชัน สาขาที่เลือก และการส่งคำขอซ้ำ |
| [components/ui.tsx](src/components/ui.tsx) และ [style.css](src/style.css) | ส่วนประกอบที่ใช้ร่วมกันและรูปแบบหน้าจอ |

## รันเว็บแยก

เปิด [เดโม API](https://github.com/porlaaa/pharmaos-backend/blob/main/README.md) ในอีกหน้าต่างก่อน ใช้คำสั่งต่อไปนี้จากราก [pharmaos](https://github.com/porlaaa/pharmaos/blob/main/README.md) ที่ clone พร้อม submodulesเมื่อยังไม่ได้เปิด start-local.ps1

```powershell
Set-Location frontend
npm.cmd ci --ignore-scripts
npm.cmd run dev
```

เปิด http://127.0.0.1:5173 โดย Vite ส่งคำขอ /api ไปพอร์ต 3000 ดู [.env.example](.env.example) หากต้องเปลี่ยน VITE_API_BASE หรือ VITE_ORG_ID ให้ตั้งใน frontend/.env.local แล้วเริ่ม Vite ใหม่ ค่า VITE_* มองเห็นได้จากเบราว์เซอร์ ห้ามใส่รหัสลับ

## ทดสอบ

จาก frontend ใช้ `npm.cmd test` สำหรับ Vitest และ `npm.cmd run build` สำหรับตรวจ TypeScript และสร้าง dist สำหรับเว็บ ใช้ Playwright ทดสอบการทำงานร่วมกับ API และฐานจำลองหลังติดตั้ง dependencies ทั้งสองส่วน

```powershell
npm.cmd --prefix ../backend run build
npx.cmd playwright install chromium
npm.cmd run e2e
```

ชุดทดสอบเปิดเว็บและ API เองที่พอร์ต 35173 และ 33001 หากเริ่มไม่ได้ ให้ตรวจพอร์ตและผล build ของ backend
