import { AnalyticsSkeleton, PageHeaderSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading analytics" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <AnalyticsSkeleton />
    </SkeletonRegion>
  );
}
