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

// Workspaces are navigation views, not tenant or privilege switches.
export const groups = [
  { label: "ภาพรวม", paths: [""] },
  { label: "ร้านค้าปลีก", paths: ["pos", "sales"] },
  { label: "ทะเบียนและคลังสินค้า", paths: ["products", "inventory"] },
  { label: "จัดซื้อและตรวจรับ", paths: ["purchases"] },
  { label: "ขายส่งและกระจายสินค้า", paths: ["wholesale", "customers"] },
  { label: "การเงินและรายงาน", paths: ["finance", "reports"] },
  { label: "บริหารระบบ", paths: ["admin", "settings"] },
] as const;
export const workspaces = [
  { id: "pharmacy", label: "ร้านยาในเครือ", paths: ["", "pos", "sales", "products", "inventory", "purchases", "customers", "finance", "reports"], scopes: ["read"] },
  { id: "central", label: "ศูนย์กลางกระจายสินค้า", paths: ["", "products", "inventory", "purchases", "wholesale", "customers", "finance", "reports"], scopes: ["central", "wholesale", "purchase", "inventory"] },
  { id: "group", label: "บริหารกลุ่มกิจการ", paths: ["", "finance", "reports", "admin", "settings"], scopes: ["admin"] },
] as const;
export type WorkspaceId = (typeof workspaces)[number]["id"];
export function visibleWorkspaces(permissions: string[]) {
  return workspaces.filter(w => w.scopes.some(s => permissions.includes("*") || permissions.includes(s)));
}
export function workspaceGroups(id: WorkspaceId, permissions: string[], mobile = false) {
  const workspace = visibleWorkspaces(permissions).find(w => w.id === id);
  if (!workspace) return [];
  const allowed: readonly string[] = workspace.paths;
  return groups.map(g => ({
    label: id === "pharmacy" && g.label === "ขายส่งและกระจายสินค้า" ? "ลูกค้า" : g.label,
    modules: modules.filter(m => (g.paths as readonly string[]).includes(m.path) && allowed.includes(m.path) &&
      (!mobile || m.path !== "pos") && (permissions.includes("*") || permissions.includes(m.scope))),
  })).filter(g => g.modules.length);
}
