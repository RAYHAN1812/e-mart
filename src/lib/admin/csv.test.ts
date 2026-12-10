import { describe, expect, it } from "vitest";
import { parseCsv, parsePriceStock, toCsv } from "./csv";

describe("csv", () => {
  it("parses quotes, commas and CRLF", () => {
    expect(parseCsv('a,b\r\n"x, y","he said ""hi"""\r\n')).toEqual([
      ["a", "b"],
      ["x, y", 'he said "hi"'],
    ]);
  });
  it("escapes formulas and quotes on export", () => {
    expect(toCsv(["n"], [["=SUM(A1)"], ['a"b']])).toBe('﻿n\r\n\'=SUM(A1)\r\n"a""b"\r\n');
  });
  it("reads price and stock rows in paisa", () => {
    const { rows, errors } = parsePriceStock("sku,price,compare_at_price,stock\nA-1,250,300,12\nB-2,,0,\nC-3,abc,,1");
    expect(errors).toEqual(["Line 4: invalid price"]);
    expect(rows[0]).toEqual({ line: 2, sku: "A-1", price: 25000, compareAt: 30000, stock: 12 });
    expect(rows[1]).toEqual({ line: 3, sku: "B-2", price: undefined, compareAt: null, stock: undefined });
  });
});
