import { expect, it } from "vitest";
import { visibleWorkspaces, workspaceGroups } from "./navigation";

const paths = (id: "central" | "pharmacy" | "group", scopes: string[], mobile = false) =>
  workspaceGroups(id, scopes, mobile).flatMap(g => g.modules.map(m => m.path));
it("cashier cannot see admin or central workspace and mobile has no retail POS", () => {
  expect(visibleWorkspaces(["read", "pos"]).map(w => w.id)).toEqual(["pharmacy"]);
  expect(paths("pharmacy", ["read", "pos"], true)).toEqual(["", "sales", "products"]);
  expect(paths("group", ["read", "pos"])).toEqual([]);
});
it("central and group show only allowed existing modules", () => {
  expect(paths("central", ["read", "inventory"])).toEqual(["", "products", "inventory"]);
  expect(paths("central", ["*"])).not.toContain("pos");
  expect(paths("group", ["*"])).toEqual(["", "finance", "reports", "admin", "settings"]);
});
