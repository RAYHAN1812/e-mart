// Stand-in for Steadfast, FraudChecker.link and Pathao, for tests only. Nothing here talks to a real provider.
//
//   node scripts/mock-providers.mjs            listens on MOCK_PORT (4010)
//   STEADFAST_BASE_URL=http://localhost:4010/steadfast
//   FRAUDCHECKER_BASE_URL=http://localhost:4010/fraudchecker
//   PATHAO_BASE_URL=http://localhost:4010/pathao
//
// Phones that start with 0199 pick an answer: 0199 F RRR SSS, where F is the FraudChecker answer and SSS the Steadfast one.
// Every other phone gets a good history, so the other browser tests are never held for review.
// Steadfast takes parcels for phones that start with 0198; 01981 is refused the first time. Every other booking is
// answered with an error. GET /calls returns every request received, bookings included.
import http from "node:http";

const port = Number(process.env.MOCK_PORT ?? 4010);
const calls = [];
const steadfast = {
  100: [200, { delivered_count: 80, cancelled_count: 20, total_reports: 0 }], // 80%
  200: [200, { delivered_count: 6, cancelled_count: 4, total_reports: 1 }], // exactly 60%
  300: [200, { delivered_count: 59, cancelled_count: 41, total_reports: 3 }], // 59%
  400: [200, { delivered_count: 0, cancelled_count: 0, total_reports: 0 }], // no history
  500: [500, { message: "Server error" }],
  429: [429, { message: "Too many requests" }],
  600: [200, { delivery_ratio: 72.5, total_reports: null }], // ratio only, no counts
};
const fraudchecker = {
  1: [503, { error: "Service unavailable" }],
  2: [429, { error: "Daily limit reached" }],
  3: [200, { mobile_number: "x", total_parcels: 5 }], // most numbers missing
};

const readJson = async (req) => {
  let text = "";
  for await (const part of req) text += part;
  return JSON.parse(text || "{}");
};

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${port}`);
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (url.pathname === "/calls") return send(200, calls);
  const body = req.method === "POST" ? await readJson(req).catch(() => ({})) : {};
  const phone = url.searchParams.get("phone") ?? body.recipient_phone ?? null;
  calls.push({ at: Date.now(), method: req.method, path: url.pathname, phone, cod: body.cod_amount });
  const mode = (p) => (/^0199\d{7}$/.test(p) ? { fc: p[4], sf: Number(p.slice(-3)) } : { fc: "0", sf: 0 });

  const score = url.pathname.match(/^\/steadfast\/fraud_check\/score\/(\d{11})$/);
  if (score) {
    const { sf } = mode(score[1]);
    if (sf === 700) return void setTimeout(() => send(200, { delivery_ratio: 99 }), 15_000); // too slow
    const [status, body] = steadfast[sf] ?? [200, { delivered_count: 9, cancelled_count: 1, total_reports: 0 }];
    return send(status, body);
  }
  if (url.pathname === "/steadfast/create_order" && /^0198\d{7}$/.test(phone)) {
    const tries = calls.filter((c) => c.path === url.pathname && c.phone === phone).length;
    if (phone[4] === "1" && tries === 1)
      return send(400, { status: 400, errors: { recipient_address: ["The recipient address is not clear."] } });
    const id = Number(`9${String(Date.now()).slice(-8)}`); // not used by an earlier run
    const parcel = { consignment_id: id, invoice: body.invoice, tracking_code: `TEST${id}`, status: "in_review" };
    // Slow enough for a second press to arrive before the answer.
    return void setTimeout(
      () => send(200, { status: 200, consignment: { ...parcel, cod_amount: body.cod_amount } }),
      500,
    );
  }
  if (/^\/steadfast\/status_by_cid\/9\d{8}$/.test(url.pathname))
    return send(200, { status: 200, delivery_status: "pending" });
  if (url.pathname.startsWith("/fraudchecker")) {
    const [status, answer] = fraudchecker[mode(phone ?? "").fc] ?? [
      200,
      {
        mobile_number: phone,
        total_parcels: 10,
        total_delivered: 7,
        total_cancel: 3,
        apis: { Pathao: { total: 4, delivered: 3, cancel: 1 }, Steadfast: { total: 6, delivered: 4, cancel: 2 } },
      },
    ];
    return send(status, answer);
  }
  send(501, { message: "Not available in tests" });
});
server.listen(port, () => console.log(`Mock providers on http://localhost:${port}`));
