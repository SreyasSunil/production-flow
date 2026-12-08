import { DetailSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading project">
      <div className="pf-route-bar" />
      <DetailSkeleton avatar={false} />
    </SkeletonRegion>
  );
}
