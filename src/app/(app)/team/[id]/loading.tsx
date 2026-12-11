import { DetailSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading crew member">
      <div className="pf-route-bar" />
      <DetailSkeleton />
    </SkeletonRegion>
  );
}
