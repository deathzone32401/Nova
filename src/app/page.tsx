import { redirect } from "next/navigation";
import { ChatApp } from "@/components/ChatApp";
import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ c?: string }> }) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { c } = await searchParams;
  return <ChatApp user={{ id: user.id, name: user.name, email: user.email }} initialConversationId={c ?? null} />;
}
