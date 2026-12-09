import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { getMyAddresses, requireCustomer } from "@/lib/account/queries";
import { deleteAddress } from "./actions";

export const metadata: Metadata = { title: "Addresses" };

export default async function AddressesPage() {
  await requireCustomer("/account/addresses");
  const addresses = await getMyAddresses();
  return (
    <section>
      <h2 className="mb-4 text-lg font-medium">Saved addresses</h2>
      {addresses.length === 0 ? (
        <p className="rounded-xl border border-dashed p-10 text-center text-muted-foreground">
          Addresses you use at checkout are saved here for next time.
        </p>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2">
          {addresses.map((a) => (
            <li key={a.id} className="rounded-xl border p-4 text-sm">
              <div className="flex items-center justify-between">
                <p className="font-medium">{a.label}</p>
                {a.is_default ? <Badge tone="success">Default</Badge> : null}
              </div>
              <p className="mt-2 text-muted-foreground">
                {a.recipient_name}, {a.phone}
                <br />
                {a.address_line}, {a.area}, {a.district}
              </p>
              <form action={deleteAddress} className="mt-3">
                <input type="hidden" name="id" value={a.id} />
                <button type="submit" className="text-destructive hover:underline">
                  Remove
                </button>
              </form>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
