import Link from "next/link";

/** Fallback for addresses outside every section of the site. */
export default function NotFound() {
  return (
    <main className="theme-store grid min-h-dvh place-items-center px-4 text-center">
      <div>
        <p className="font-display text-6xl font-bold text-primary">৪০৪</p>
        <h1 className="mt-4 font-display text-2xl font-bold">পাতাটি পাওয়া যায়নি</h1>
        <p className="mt-3 text-muted-foreground">লিংকটি ভুল হতে পারে বা পাতাটি সরিয়ে ফেলা হয়েছে।</p>
        <Link
          href="/"
          className="mt-8 inline-flex h-11 items-center rounded-full bg-primary px-6 font-medium text-primary-foreground"
        >
          হোমপেজে যান
        </Link>
      </div>
    </main>
  );
}
