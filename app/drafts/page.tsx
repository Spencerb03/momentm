import Link from "next/link";
import PageHeader from "@/components/PageHeader";
import Drafts from "@/components/drafts/Drafts";

export const metadata = { title: "Drafts" };

export default function DraftsPage() {
  return <div className="stack">
    <div><Link href="/today">Today</Link> · <Link href="/settings#data">Settings</Link></div>
    <PageHeader title="Drafts" description="Pick up where you left off." />
    <Drafts />
  </div>;
}
