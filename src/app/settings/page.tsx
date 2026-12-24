import { redirect } from "next/navigation";
import { SettingsView } from "@/components/SettingsView";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ajustes · NOVA AI" };

export default async function SettingsPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return <SettingsView user={{ id: user.id, name: user.name, email: user.email }} />;
}
