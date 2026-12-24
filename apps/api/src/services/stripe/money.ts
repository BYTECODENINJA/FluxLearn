/** Major units (dollars) to Stripe minor units (cents). */
export function toStripeCents(amount: number): number {
  return Math.round(amount * 100);
}

export function fromStripeCents(cents: number): number {
  return Math.round(cents) / 100;
}

/** Fulfill only after Stripe says the Checkout payment is no longer unpaid. */
export function shouldFulfillCheckout(
  paymentStatus: string | null | undefined
): boolean {
  return (
    paymentStatus !== "unpaid" &&
    paymentStatus !== undefined &&
    paymentStatus !== null
  );
}
