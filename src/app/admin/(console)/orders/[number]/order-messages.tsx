import Link from "next/link";
import { can, type StaffContext } from "@/lib/auth/permissions";
import { bnDateTime } from "@/lib/bn";
import { orderMessage, sentKey, sentMessages, type OrderForMessage, type SentMessage } from "@/lib/messages/server";
import { messageLabel } from "@/lib/messages/templates";
import { MessageCard, type SentInfo } from "./message-card";

const how: Record<string, string> = { whatsapp: "WhatsApp", sms: "SMS", email: "email" };

/** The message a customer can get about the order now, and the ones they already got. */
export async function OrderMessages({
  ctx,
  order,
}: {
  ctx: StaffContext;
  order: OrderForMessage & { id: string; phone: string };
}) {
  const [now, sent] = await Promise.all([orderMessage(order), sentMessages(order.id)]);
  const info = (s: SentMessage): SentInfo => ({
    id: s.id,
    title: s.subject ?? "Message",
    how: how[s.channel] ?? s.channel,
    when: bnDateTime(s.sent_at),
    toOldNumber: s.recipient === order.phone ? null : s.recipient,
  });
  const current = now ? sent?.find((s) => s.dedupe_key === sentKey(order.id, now.kind)) : undefined;
  const earlier = (sent ?? []).filter((s) => s !== current);

  return (
    <section className="space-y-3 rounded-lg border bg-card p-4 text-sm">
      <h2 className="font-medium">Message to the customer</h2>
      {!sent ? (
        <p role="alert" className="text-destructive">
          Couldn&apos;t check which messages were already sent. Reload the page.
        </p>
      ) : !now ? (
        <p className="text-muted-foreground">There is no message for this status.</p>
      ) : !now.on ? (
        <p className="text-muted-foreground">
          &ldquo;{messageLabel[now.kind]}&rdquo; is turned off.
          {can(ctx, "settings.write") ? (
            <>
              {" "}
              <Link href="/admin/settings?tab=notifications" className="text-primary underline">
                Change it in Settings
              </Link>
            </>
          ) : null}
        </p>
      ) : !now.text ? (
        <p className="text-muted-foreground">The text needs a detail this order doesn&apos;t have yet.</p>
      ) : can(ctx, "orders.write") ? (
        <MessageCard
          orderId={order.id}
          title={messageLabel[now.kind]}
          text={now.text}
          already={current ? info(current) : null}
        />
      ) : (
        <p className="text-muted-foreground">
          {current
            ? `${messageLabel[now.kind]}: sent with ${info(current).how}, ${info(current).when}.`
            : `${messageLabel[now.kind]}: not sent yet. An order manager can send it.`}
        </p>
      )}
      {earlier.length ? (
        <div className="border-t pt-3">
          <h3 className="text-xs font-medium text-muted-foreground">Sent before</h3>
          <ul className="mt-1 space-y-1">
            {earlier.map((s) => (
              <li key={s.id}>
                {info(s).title}, {info(s).how}, {info(s).when}
                {info(s).toOldNumber ? `, to ${s.recipient}` : ""}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
