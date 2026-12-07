import { api } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

export const GET = api(async () => {
  const user = await getCurrentUser();
  return { user };
});
