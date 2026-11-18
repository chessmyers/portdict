import { notFound } from "next/navigation";

// Keep this URL out of the dynamic dictionary route and return a real 404.
export const dynamic = "force-static";

export default function RemovedDictionaryGuidePage() {
  notFound();
}
