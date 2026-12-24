import { api } from "@/lib/api_client";

/** Start the hosted checkout for a fee invoice and send the browser to it. */
export async function redirectToInvoiceCheckout(invoiceId: string) {
  const session = await api.post<{ id: string; url: string | null }>(
    `/fee-invoices/${invoiceId}/checkout`,
    { returnTo: "fees" }
  );
  if (!session.url)
    throw new Error("The payment provider did not return a checkout page.");
  window.location.assign(session.url);
}
