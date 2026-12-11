import { requirePageUser } from "@/lib/auth";
import { AppShell } from "@/components/shell/app-shell";
import { ForcedPasswordChange } from "@/components/profile/forced-password-change";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await requirePageUser();
  // After an admin reset, nothing else is reachable until the person picks their own password.
  if (user.mustChangePassword) return <ForcedPasswordChange name={user.name} />;
  return <AppShell user={user}>{children}</AppShell>;
}
