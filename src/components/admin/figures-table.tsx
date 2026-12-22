import type { ReactNode } from "react";

export type FigureColumn<T> = { label: string; value: (row: T) => ReactNode };

/** Rows of figures: a table on a wide screen, and on a phone one block per row, so nothing has to be scrolled sideways. */
export function FiguresTable<T>({
  rows,
  rowKey,
  first,
  name,
  columns,
}: {
  rows: T[];
  rowKey: (row: T) => string;
  /** Heading of the first column, which names the row. */
  first: string;
  name: (row: T) => ReactNode;
  columns: FigureColumn<T>[];
}) {
  return (
    <>
      <table className="hidden w-full text-sm sm:table">
        <thead className="border-b text-xs text-muted-foreground">
          <tr>
            <th className="py-2 pr-2 text-left font-medium">{first}</th>
            {columns.map((c) => (
              <th key={c.label} className="p-2 text-right font-medium last:pr-0">
                {c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((r) => (
            <tr key={rowKey(r)}>
              <td className="max-w-64 py-2 pr-2">{name(r)}</td>
              {columns.map((c) => (
                <td key={c.label} className="tabular p-2 text-right last:pr-0">
                  {c.value(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y text-sm sm:hidden">
        {rows.map((r) => (
          <li key={rowKey(r)} className="space-y-2 py-3 first:pt-0 last:pb-0">
            <div className="font-medium">{name(r)}</div>
            <dl className="grid grid-cols-3 gap-x-3 gap-y-1.5">
              {columns.map((c) => (
                <div key={c.label}>
                  <dt className="text-xs text-muted-foreground">{c.label}</dt>
                  <dd className="tabular">{c.value(r)}</dd>
                </div>
              ))}
            </dl>
          </li>
        ))}
      </ul>
    </>
  );
}
