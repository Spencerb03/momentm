import { redirect } from "next/navigation";

// The home address ("/") simply sends people to the Today dashboard.
export default function Home() {
  redirect("/today");
}
