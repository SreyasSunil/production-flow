import { FilterBarSkeleton, PageHeaderSkeleton, PersonCardGridSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading team" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <FilterBarSkeleton />
      <PersonCardGridSkeleton />
    </SkeletonRegion>
  );
}
