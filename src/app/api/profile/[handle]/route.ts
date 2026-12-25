import { connection, NextResponse } from "next/server";
import { getPublicProfileByHandle } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(
  request: Request,
  context: { params: Promise<{ handle: string }> }
) {
  await connection();
  try {
    const { handle } = await context.params;
    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const payload = await getPublicProfileByHandle(handle, viewerEmail);

    if (!payload) {
      return NextResponse.json(
        { ok: false, error: "Angelite profile not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return NextResponse.json(
      { ok: true, ...payload },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "Unable to load this Angelite profile.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
