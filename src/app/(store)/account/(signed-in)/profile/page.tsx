import type { Metadata } from "next";
import { getMyProfile, requireCustomer } from "@/lib/account/queries";
import { ProfileForm } from "../../auth-forms";
import { signOut } from "../../auth-actions";

export const metadata: Metadata = { title: "প্রোফাইল" };

export default async function ProfilePage() {
  const user = await requireCustomer("/account/profile");
  const profile = await getMyProfile(user.id);
  return (
    <section className="space-y-8">
      <div>
        <h2 className="mb-4 text-lg font-medium">Profile</h2>
        <ProfileForm fullName={profile.full_name} phone={profile.phone} email={user.email ?? ""} />
      </div>
      <form action={signOut} className="md:hidden">
        <button type="submit" className="text-sm text-destructive">
          সাইন আউট
        </button>
      </form>
    </section>
  );
}
