import { PageHeaderSkeleton, SkeletonRegion, StatGridSkeleton, TableSkeleton } from "@/components/skeletons";

// Fallback for routes without their own loading file: a progress bar along the top of the
// window plus a generic page outline. Route-specific loading files mirror their page.
export default function Loading() {
  return (
    <SkeletonRegion label="Loading page" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <StatGridSkeleton />
      <TableSkeleton rows={5} />
    </SkeletonRegion>
  );
}
