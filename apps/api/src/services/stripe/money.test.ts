import { describe, expect, it } from "vitest";
import {
  fromStripeCents,
  shouldFulfillCheckout,
  toStripeCents,
} from "./money.js";

describe("stripe money", () => {
  it("converts dollars to cents", () => {
    expect(toStripeCents(12.5)).toBe(1250);
    expect(fromStripeCents(1250)).toBe(12.5);
  });

  it("fulfills paid sessions and skips unpaid ones", () => {
    expect(shouldFulfillCheckout("paid")).toBe(true);
    expect(shouldFulfillCheckout("no_payment_required")).toBe(true);
    expect(shouldFulfillCheckout("unpaid")).toBe(false);
  });
});
