import { redirect } from "next/navigation";
import { currentUser, homeFor } from "@/lib/session";

export default async function Root() {
  const u = await currentUser();
  if (!u) redirect("/login");
  redirect(await homeFor(u));
}
