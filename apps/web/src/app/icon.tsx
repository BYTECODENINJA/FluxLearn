import { ImageResponse } from "next/og";
import { LogoArt, LOGO_HEX } from "@/components/brand/logo_mark";

export const size = { width: 64, height: 64 };
export const contentType = "image/png";

export default function Icon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: LOGO_HEX.paper,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 14,
      }}
    >
      <LogoArt size={56} />
    </div>,
    { ...size }
  );
}
