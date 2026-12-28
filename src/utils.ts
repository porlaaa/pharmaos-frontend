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

type SaleUnit = {
  prices?: Record<string, string> | null;
  available?: string | number;
  factor?: string | number;
};
export function hasSaleStock(unit: SaleUnit) {
  try {
    const factor = new Decimal(unit.factor ?? 1);
    return factor.gt(0) && new Decimal(unit.available ?? 0).gte(factor);
  } catch {
    return false;
  }
}
export function chooseSaleUnit<T extends SaleUnit>(units: T[], bulk: boolean): T | undefined {
  const list = bulk ? "Wholesale" : "Retail";
  const priced = units.filter(u => u.prices?.[list] != null);
  return priced.find(hasSaleStock) ?? priced[0] ?? units[0];
}
