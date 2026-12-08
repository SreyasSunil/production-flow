import { CalendarSkeleton, PageHeaderSkeleton, SkeletonRegion } from "@/components/skeletons";

export default function Loading() {
  return (
    <SkeletonRegion label="Loading calendar" className="flex flex-col gap-4">
      <div className="pf-route-bar" />
      <PageHeaderSkeleton />
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="pf-shimmer h-11 rounded-xl bg-slate-200/70" />
        ))}
      </div>
      <CalendarSkeleton />
    </SkeletonRegion>
  );
}
