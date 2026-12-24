import Decimal from "decimal.js";
export function pageParams(query: string, offset: number, status?: string) {
  return {
    limit: 15,
    offset,
    q: query.trim() || undefined,
    status: status || undefined,
  };
}
export function changeDue(cash: string, total?: string) {
  if (!total || !/^\d+(\.\d{1,2})?$/.test(cash)) return null;
  const n = new Decimal(cash).minus(total);
  return n.isNegative() ? null : n.toFixed(2);
}
