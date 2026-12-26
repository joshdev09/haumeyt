import { readFile } from "fs/promises";
import path from "path";
import { connection } from "next/server";

export async function GET(request: Request) {
  await connection();
  const { searchParams } = new URL(request.url);
  const rawSize = Number(searchParams.get("size"));
  const purpose = searchParams.get("purpose")?.toLowerCase();

  let fileName = "icon-192.png";
  if (purpose === "maskable") {
    fileName = "icon-maskable-512.png";
  } else if (rawSize === 512) {
    fileName = "icon-512.png";
  }

  const filePath = path.join(process.cwd(), "public", "icons", fileName);
  const buffer = await readFile(filePath);

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": "image/png",
      "Cache-Control": "public, max-age=86400",
    },
  });
}
