import Link from "next/link";
import { ProfileEditor } from "@/components/profile/profile-editor";
import { PageHeader } from "@/components/ui/page-header";
import { getOwnProfile } from "@/lib/actions/profile";
import { requireSession } from "@/lib/org/context";

export default async function SettingsProfilePage() {
  await requireSession();
  const profile = await getOwnProfile();

  return (
    <div className="space-y-6">
      <div>
        <Link href="/dashboard/settings" className="lp-link-quiet text-sm">
          ← Settings
        </Link>
        <PageHeader
          className="mt-2"
          title="My Profile"
          description="Your name and password for this account."
        />
      </div>

      <ProfileEditor profile={profile} />
    </div>
  );
}
