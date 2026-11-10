import { requireContext } from "@/lib/auth";
import { QuickEntryView } from "./QuickEntryView";

export default async function QuickEntryPage() {
  await requireContext();
  return <QuickEntryView />;
}
