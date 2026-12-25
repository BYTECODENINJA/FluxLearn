import { ImageResponse } from "next/og";
import { LogoArt, LOGO_HEX } from "@/components/brand/logo_mark";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background: LOGO_HEX.paper,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        borderRadius: 40,
      }}
    >
      <LogoArt size={150} />
    </div>,
    { ...size }
  );
}
