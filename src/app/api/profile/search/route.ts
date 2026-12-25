import { connection, NextResponse } from "next/server";
import { searchProfiles } from "@/lib/db";
import { getAuthenticatedEmailFromRequest } from "@/lib/utils";

export async function GET(request: Request) {
  await connection();
  try {
    const { searchParams } = new URL(request.url);
    const query = searchParams.get("q") ?? "";
    const viewerEmail = await getAuthenticatedEmailFromRequest(request);
    const results = await searchProfiles(query, viewerEmail, 12);

    return NextResponse.json(
      { ok: true, results },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        results: [],
        error:
          err instanceof Error
            ? err.message
            : "Unable to search Angelites right now.",
      },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
