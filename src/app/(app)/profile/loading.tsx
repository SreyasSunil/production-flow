import { FormCardSkeleton, PageHeaderSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading your profile" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton actions={0} />
      <FormCardSkeleton fields={2} />
      <FormCardSkeleton fields={3} />
    </SkeletonRegion>
  );
}
