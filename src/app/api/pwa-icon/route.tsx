import { ImageResponse } from "next/og";
import { connection } from "next/server";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const rawSize = Number(searchParams.get("size"));
  const size = rawSize === 512 ? 512 : 192;
  const radius = Math.round(size * 0.22);
  const ringPadding = Math.round(size * 0.08);
  const ringBorder = Math.max(2, Math.round(size * 0.02));
  const fontSize = Math.round(size * 0.5);

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#7B1113",
          borderRadius: radius,
          padding: ringPadding,
        }}
      >
        <div
          style={{
            width: "100%",
            height: "100%",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            borderRadius: Math.round(radius * 0.72),
            border: `${ringBorder}px solid rgba(229, 168, 35, 0.72)`,
            color: "#FFFFFF",
            fontSize,
            fontWeight: 800,
            letterSpacing: "-0.04em",
            fontFamily: "sans-serif",
          }}
        >
          H
        </div>
      </div>
    ),
    {
      width: size,
      height: size,
      headers: {
        "Content-Type": "image/png",
        "Cache-Control": "public, max-age=31536000, immutable",
      },
    }
  );
}
