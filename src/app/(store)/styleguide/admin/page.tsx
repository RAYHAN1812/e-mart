import { Boxes, LayoutDashboard, Megaphone, Package, Settings, ShoppingCart, Users } from "lucide-react";
import { BrandMark } from "@/components/brand/brand-mark";
import { OrderStatusBadge } from "@/components/admin/order-status-badge";
import { StatCard } from "@/components/admin/stat-card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getBrand } from "@/lib/brand/get-brand";
import { formatBDT, toPaisa } from "@/lib/money";
import { orderStatuses, type OrderStatus } from "@/lib/order-status";

export const metadata = { title: "Admin design system", robots: { index: false } };

const nav = [
  ["Overview", LayoutDashboard],
  ["Orders", ShoppingCart],
  ["Products", Package],
  ["Inventory", Boxes],
  ["Customers", Users],
  ["Marketing", Megaphone],
  ["Settings", Settings],
] as const;

const rows: { no: string; customer: string; area: string; total: number; status: OrderStatus }[] = [
  {
    no: "PS-261209-00001",
    customer: "Sample customer A",
    area: "Dhanmondi, Dhaka",
    total: toPaisa(3450),
    status: "pending",
  },
  {
    no: "PS-261209-00002",
    customer: "Sample customer B",
    area: "Agrabad, Chattogram",
    total: toPaisa(1650),
    status: "shipped",
  },
  {
    no: "PS-261209-00003",
    customer: "Sample customer C",
    area: "Zindabazar, Sylhet",
    total: toPaisa(590),
    status: "delivered",
  },
  {
    no: "PS-261209-00004",
    customer: "Sample customer D",
    area: "Mirpur, Dhaka",
    total: toPaisa(2190),
    status: "cancelled",
  },
];

export default async function AdminStyleguide() {
  const brand = await getBrand();
  return (
    <div className="theme-admin flex min-h-dvh bg-background">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r bg-card px-3 py-4 lg:flex">
        <div className="flex items-center gap-2 px-2 pb-6">
          <BrandMark title={brand.name} className="size-7" />
          <span className="font-semibold">{brand.name} Admin</span>
        </div>
        <nav aria-label="Admin" className="grid gap-0.5">
          {nav.map(([label, Icon], i) => (
            <a
              key={label}
              href="#"
              aria-current={i === 1 ? "page" : undefined}
              className="flex items-center gap-2.5 rounded-md px-2 py-1.5 text-muted-foreground hover:bg-secondary hover:text-foreground aria-[current=page]:bg-primary/8 aria-[current=page]:font-medium aria-[current=page]:text-primary"
            >
              <Icon className="size-4" aria-hidden="true" />
              {label}
            </a>
          ))}
        </nav>
      </aside>
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-semibold tracking-tight">Admin design system</h1>
            <p className="text-muted-foreground">
              Dense, neutral and fast to scan. All figures on this page are sample values for layout only.
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm">
              Export CSV
            </Button>
            <Button size="sm">Create order</Button>
          </div>
        </div>

        <section aria-label="Sample metrics" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
          <StatCard label="Revenue today" value={formatBDT(toPaisa(0))} detail="Sample" />
          <StatCard label="Orders today" value="0" detail="Sample" />
          <StatCard label="Pending orders" value="0" detail="Sample" />
          <StatCard label="Average order value" value={formatBDT(toPaisa(0))} detail="Sample" />
        </section>

        <section className="mt-6 rounded-lg border bg-card">
          <div className="flex flex-wrap items-center gap-2 border-b p-3">
            <Input
              placeholder="Search order number, name or phone"
              className="h-8 max-w-xs text-sm"
              aria-label="Search orders"
            />
            <Button variant="outline" size="sm">
              Status
            </Button>
            <Button variant="outline" size="sm">
              Date range
            </Button>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Order</TableHead>
                <TableHead>Customer</TableHead>
                <TableHead>Area</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r) => (
                <TableRow key={r.no}>
                  <TableCell className="tabular font-medium">{r.no}</TableCell>
                  <TableCell>{r.customer}</TableCell>
                  <TableCell className="text-muted-foreground">{r.area}</TableCell>
                  <TableCell className="tabular text-right">{formatBDT(r.total)}</TableCell>
                  <TableCell>
                    <OrderStatusBadge status={r.status} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>

        <section className="mt-6">
          <h2 className="font-semibold">Order statuses</h2>
          <div className="mt-3 flex flex-wrap gap-2">
            {orderStatuses.map((s) => (
              <OrderStatusBadge key={s} status={s} />
            ))}
          </div>
        </section>
      </main>
    </div>
  );
}
