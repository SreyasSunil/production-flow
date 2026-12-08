import { FilterBarSkeleton, PageHeaderSkeleton, SkeletonRegion, TimelineSkeleton } from "@/components/skeletons";
import { Card } from "@/components/ui/card";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading history" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <FilterBarSkeleton fields={4} />
      <Card className="p-5">
        <TimelineSkeleton />
      </Card>
    </SkeletonRegion>
  );
}
