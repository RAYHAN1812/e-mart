import { ActionButton } from "@/components/admin/action-button";
import { ActionForm, SubmitButton } from "@/components/admin/action-form";
import { NameAndSlug } from "@/components/admin/name-slug";
import { PictureInput } from "@/components/admin/picture-field";
import { Badge } from "@/components/ui/badge";
import { countOf } from "@/lib/bn";
import { mediaUrl } from "@/lib/media";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { EditToggle } from "../categories/forms";
import { deleteBrand, saveBrand } from "./actions";

type Row = {
  id: string;
  name: string;
  slug: string;
  logo_path: string | null;
  is_active: boolean;
  products: { count: number }[];
};

function BrandForm({ b }: { b?: Row }) {
  return (
    <ActionForm action={saveBrand} resetOnSuccess={!b} className="text-sm">
      <input type="hidden" name="id" value={b?.id ?? ""} />
      <div className="grid gap-3 sm:grid-cols-2">
        <NameAndSlug name={b?.name} slug={b?.slug} />
        <PictureInput
          name="logo_path"
          area="brand"
          label="Logo"
          hint="Shown in the “Brands” section of the home page. Without one, the name is shown."
          value={b?.logo_path ?? null}
        />
        <label className="flex items-center gap-2 self-start">
          <input type="checkbox" name="is_active" defaultChecked={b?.is_active ?? true} /> Show in the store
        </label>
      </div>
      <SubmitButton pendingText="Saving…">{b ? "Save brand" : "Add brand"}</SubmitButton>
    </ActionForm>
  );
}

/** Every brand with its logo, on the pages "Brands" and "Categories and brands". */
export async function BrandList({ write }: { write: boolean }) {
  const db = await createSupabaseServerClient();
  const { data } = await db
    .from("brands")
    .select("id, name, slug, logo_path, is_active, products(count)")
    .order("name")
    .returns<Row[]>()
    .throwOnError();
  return (
    <>
      <ul className="divide-y border-y">
        {data.map((b) => {
          const products = b.products[0]?.count ?? 0;
          const logo = mediaUrl(b.logo_path, "site-media");
          return (
            <li key={b.id} className="px-4 py-2.5 text-sm">
              <div className="flex flex-wrap items-center gap-3">
                {logo ? (
                  // eslint-disable-next-line @next/next/no-img-element -- a small preview of the stored file
                  <img src={logo} alt="" className="h-9 w-14 rounded border bg-white object-contain" />
                ) : null}
                <span className="font-medium">{b.name}</span>
                {b.is_active ? null : <Badge>Hidden</Badge>}
                <span className="ml-auto text-muted-foreground">{countOf(products, "product")}</span>
                {write ? (
                  <ActionButton
                    action={deleteBrand}
                    fields={{ id: b.id }}
                    question={
                      products
                        ? `${countOf(products, "product")} will have no brand. Delete “${b.name}”?`
                        : `Delete “${b.name}”?`
                    }
                    yes="Delete"
                    aria-label={`Delete ${b.name}`}
                    className="text-destructive"
                  >
                    Delete
                  </ActionButton>
                ) : null}
              </div>
              {write ? (
                <EditToggle label="Edit">
                  <BrandForm b={b} />
                </EditToggle>
              ) : null}
            </li>
          );
        })}
        {data.length ? null : <li className="p-8 text-center text-sm text-muted-foreground">No brands yet.</li>}
      </ul>
      {write ? (
        <div className="p-4">
          <h3 className="mb-3 text-sm font-medium">Add a brand</h3>
          <BrandForm />
        </div>
      ) : null}
    </>
  );
}
