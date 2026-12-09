import Link from "next/link";

export default function AdminForbidden() {
  return (
    <main className="mx-auto max-w-md px-6 py-24">
      <h1 className="text-xl font-semibold">এই পাতায় আপনার অ্যাক্সেস নেই</h1>
      <p className="mt-2 text-muted-foreground">
        Your role doesn&apos;t include this area. Ask a Super Admin or Administrator to change your role.
      </p>
      <Link href="/admin" className="mt-6 inline-block text-primary underline-offset-4 hover:underline">
        ড্যাশবোর্ডে যান
      </Link>
    </main>
  );
}
