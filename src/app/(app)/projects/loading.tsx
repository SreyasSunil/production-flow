import { FilterBarSkeleton, PageHeaderSkeleton, SkeletonRegion, TableSkeleton } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading projects" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <FilterBarSkeleton />
      <TableSkeleton />
    </SkeletonRegion>
  );
}
