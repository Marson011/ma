import { requireUser } from "@/lib/auth";
import { Shell } from "@/components/shell";

export default async function MainLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  return <Shell user={user}>{children}</Shell>;
}
