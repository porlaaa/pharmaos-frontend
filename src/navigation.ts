// Shared by the web shell and the generated Expo management launcher.
export const modules = [
  { path: "", label: "ภาพรวม", scope: "read" },
  { path: "pos", label: "ขายหน้าร้าน", scope: "pos" },
  { path: "sales", label: "ประวัติการขาย", scope: "pos" },
  { path: "products", label: "สินค้าและยา", scope: "read" },
  { path: "inventory", label: "คลังสินค้า", scope: "inventory" },
  { path: "purchases", label: "จัดซื้อ", scope: "purchase" },
  { path: "wholesale", label: "ขายส่ง", scope: "wholesale" },
  { path: "customers", label: "ลูกค้า", scope: "customers" },
  { path: "finance", label: "การเงิน", scope: "finance" },
  { path: "reports", label: "รายงาน", scope: "report" },
  { path: "admin", label: "พนักงานและสิทธิ์", scope: "admin" },
  { path: "settings", label: "ตั้งค่าระบบ", scope: "admin" },
] as const;
