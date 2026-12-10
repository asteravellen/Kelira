import { Suspense } from "react";
import SearchView from "./SearchView";
import { VideoGridSkeleton } from "@/components/VideoCard";

export default function SearchPage() {
  return <Suspense fallback={<VideoGridSkeleton />}><SearchView /></Suspense>;
}
