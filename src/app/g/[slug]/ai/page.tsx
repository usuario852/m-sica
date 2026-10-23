import { redirect } from "next/navigation";

/** El Rajao ya no es una página: vive en una hoja que sube desde su tarjeta. Los enlaces viejos abren la hoja. */
export default async function AiPage({ params, searchParams }: { params: Promise<{ slug: string }>; searchParams: Promise<Record<string, string | undefined>> }) {
  const { slug } = await params;
  const q = await searchParams;
  redirect(`/g/${slug}?rajao=${q.tab === "rec" ? "recs" : "chat"}`);
}
