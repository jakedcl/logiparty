import Link from "next/link";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { PageHeader } from "@/components/ui/page-header";
import { getOwnProfile } from "@/lib/actions/profile";
import { requireSession } from "@/lib/org/context";

export default async function PortalProfilePage() {
  await requireSession();
  const profile = await getOwnProfile();

  return (
    <div className="space-y-6">
      <div>
        <p className="app-table-meta mb-2">
          <Link
            href="/portal"
            className="hover:text-[var(--ink)] underline-offset-2 hover:underline"
          >
            Home
          </Link>
          <span className="mx-1.5 text-[var(--ink-3)]">/</span>
          My Profile
        </p>
        <PageHeader
          title="My Profile"
          description="Your name and password for this account."
        />
      </div>

      <ProfileEditor profile={profile} />
    </div>
  );
}
