import { Suspense } from "react";
import { BrandMark } from "@/components/brand/brand-mark";
import { getBrand } from "@/lib/brand/get-brand";
import { LoginForm } from "./login-form";

export const metadata = { title: "স্টাফ সাইন ইন" };

async function Form({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <LoginForm next={next} />;
}

export default async function AdminLogin({ searchParams }: PageProps<"/admin/login">) {
  const brand = await getBrand();
  return (
    <main className="grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm rounded-lg border bg-card p-6">
        <div className="mb-6 flex items-center gap-2">
          <BrandMark title={brand.name} className="size-8" />
          <h1 className="text-lg font-semibold">{brand.name} স্টাফ সাইন ইন</h1>
        </div>
        <Suspense fallback={null}>
          <Form searchParams={searchParams as Promise<{ next?: string }>} />
        </Suspense>
      </div>
    </main>
  );
}
