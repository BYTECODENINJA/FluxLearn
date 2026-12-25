import { ImageResponse } from "next/og";
import { LogoArt, LOGO_HEX } from "@/components/brand/logo_mark";

export const alt = "fluxlearn - Smart education that helps you grow";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// next/og paints hex; it does not read CSS variables.
export default function OpenGraphImage() {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        background:
          "linear-gradient(120deg, #292899 0%, #14667a 48%, #27c4e5 100%)",
        color: "#FFFFFF",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: "72px 88px",
        fontFamily: "ui-sans-serif, system-ui, sans-serif",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
        <div
          style={{
            width: 88,
            height: 88,
            background: LOGO_HEX.paper,
            borderRadius: 20,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <LogoArt size={76} />
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ fontSize: 44, fontWeight: 700, letterSpacing: -1 }}>
            fluxlearn
          </div>
          <div style={{ fontSize: 22, color: "#fcc943" }}>Online School</div>
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            fontSize: 72,
            fontWeight: 700,
            letterSpacing: -2,
            lineHeight: 1.05,
          }}
        >
          <div>Smart education</div>
          <div>that helps you grow</div>
        </div>
        <div style={{ fontSize: 28, opacity: 0.9, maxWidth: 900 }}>
          Classes, live sessions, attendance, grades, and fees - one school
          platform.
        </div>
      </div>
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div style={{ fontSize: 22, opacity: 0.85 }}>https://reactbd.com</div>
        <div style={{ fontSize: 22, color: "#fcc943" }}>
          Learn. Dream. Succeed.
        </div>
      </div>
    </div>,
    { ...size }
  );
}
