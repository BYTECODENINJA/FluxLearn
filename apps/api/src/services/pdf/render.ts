// Tiny wrapper around @react-pdf/renderer that hands back a Buffer. Storage
// (R2) wiring lands in Phase 5; for now we stream the PDF directly to the
// HTTP response.

import { renderToBuffer } from "@react-pdf/renderer";
import type { ReactElement } from "react";

export async function renderPdfToBuffer(
  element: ReactElement
): Promise<Buffer> {
  // The lib signature changed between v3 and v4; v4 accepts a ReactElement
  // directly. We let it propagate any errors to the caller.

  return renderToBuffer(element as never);
}
