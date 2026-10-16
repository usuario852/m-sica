import { NextResponse } from "next/server";
import { fixtureCoverSvg } from "@/lib/fixtureCover";

export async function GET(_: Request, { params }: { params: Promise<{ seed: string }> }) {
  const { seed } = await params;
  return new NextResponse(fixtureCoverSvg(seed.slice(0, 80)), { headers: { "Content-Type": "image/svg+xml", "Cache-Control": "public, max-age=31536000, immutable" } });
}
