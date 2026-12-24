import { expect, it } from "vitest";
import { changeDue, pageParams } from "./utils";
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
