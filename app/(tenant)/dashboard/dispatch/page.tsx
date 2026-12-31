import { redirect } from "next/navigation";

/** Dispatch merged into Today. Kept so old links and bookmarks still work. */
export default function DispatchPage() {
  redirect("/dashboard");
}
