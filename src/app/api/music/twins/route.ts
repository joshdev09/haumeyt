import { connection, NextResponse } from "next/server";
import { listMusicTwinsForViewer } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  const viewerEmail = await getAuthenticatedEmailFromRequest(request);

  try {
    const data = await listMusicTwinsForViewer(viewerEmail);
    return NextResponse.json(
      {
        ok: true,
        ...data,
      },
      {
        headers: {
          "Cache-Control": "no-store, max-age=0",
        },
      }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load Music Twins right now.",
      },
      { status: 500 }
    );
  }
}
