"use client";
// The home address ("/") sends people to their default landing page
// (Settings → Dashboard & layout; Today unless changed).

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { cachedLayout } from "@/lib/layoutStore";

export default function Home() {
  const router = useRouter();
  useEffect(() => {
    router.replace(cachedLayout().landing);
  }, [router]);
  return null;
}
