import { Suspense } from "react";
import type { Metadata } from "next";
import { AcceptTransfer } from "./accept_transfer";

export const metadata: Metadata = {
  title: "Accept admin role",
  robots: {
    index: false,
    follow: false,
    googleBot: { index: false, follow: false },
  },
};

export default function AdminTransferPage() {
  return (
    <main className="bg-muted/40 grid min-h-dvh place-items-center px-4 py-10">
      <Suspense fallback={null}>
        <AcceptTransfer />
      </Suspense>
    </main>
  );
}
