import { FormCardSkeleton, PageHeaderSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading settings" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton actions={0} />
      <FormCardSkeleton fields={4} />
      <FormCardSkeleton fields={4} />
    </SkeletonRegion>
  );
}
