import { expect, it } from "vitest";
import { changeDue, pageParams, chooseSaleUnit, hasSaleStock } from "./utils";
it("exact change", () => expect(changeDue("100", "19.90")).toBe("80.10"));
it("rejects underpayment", () => expect(changeDue("2", "3")).toBeNull());
it("rejects sub-satang", () => expect(changeDue("10.001", "2")).toBeNull());

it("filters sales before pagination", () =>
  expect(pageParams(" BILL ", 15, "posted")).toEqual({
    q: "BILL",
    limit: 15,
    status: "posted",
    offset: 15,
  }));
it("omits blank filters", () =>
  expect(JSON.stringify(pageParams(" ", 0, ""))).toBe(
    '{"limit":15,"offset":0}',
  ));
it("handles satang without float drift", () =>
  expect(changeDue("1.00", "0.99")).toBe("0.01"));

it("POS chooses a priced pack rather than the unpriced base unit", () => {
  const base = { unit: "เม็ด", factor: "1", available: "30", prices: null };
  const pack = { unit: "แผง", factor: "10", available: "30", prices: { Retail: "120.00" } };
  expect(chooseSaleUnit([base, pack], false)).toBe(pack);
  expect(chooseSaleUnit([base, pack], true)).toBe(base);
  expect(hasSaleStock({ ...pack, available: "9" })).toBe(false);
});
it("POS keeps the price list separate and skips priced packs lacking stock", () => {
  const pack = { unit: "แผง", factor: "10", available: "9", prices: { Retail: "120", Wholesale: "100" } };
  const piece = { unit: "เม็ด", factor: "1", available: "9", prices: { Retail: "15" } };
  expect(chooseSaleUnit([pack, piece], false)).toBe(piece);
  expect(chooseSaleUnit([piece, pack], true)).toBe(pack);
});
