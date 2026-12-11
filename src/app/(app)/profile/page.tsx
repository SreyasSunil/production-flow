"use client";

import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { PageHeader } from "@/components/ui/layout-bits";
import { useSession } from "@/components/shell/session";
import { queryKeys } from "@/lib/client";
import {
  AccessCard,
  ChangePasswordCard,
  OtherDevicesCard,
  ProfileDetailsCard,
} from "@/components/profile/profile-cards";

export default function ProfilePage() {
  const user = useSession();
  const router = useRouter();
  const queryClient = useQueryClient();

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        eyebrow="Account"
        title="My profile"
        description="Your name, email and password, and where you're signed in."
      />
      <div className="grid gap-4 xl:grid-cols-3">
        <div className="pf-stagger flex flex-col gap-4 xl:col-span-2">
          <ProfileDetailsCard
            user={user}
            onSaved={() => {
              router.refresh();
              queryClient.invalidateQueries({ queryKey: queryKeys.settings });
            }}
          />
          <ChangePasswordCard />
        </div>
        <div className="pf-stagger flex flex-col gap-4">
          <AccessCard user={user} />
          <OtherDevicesCard />
        </div>
      </div>
    </div>
  );
}
