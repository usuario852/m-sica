import { redirect } from "next/navigation";

/** Las notas ahora viven en el Archivo (récords arriba); esta dirección vieja lleva allá. */
export default async function Stats({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  redirect(`/g/${slug}/archive`);
}
