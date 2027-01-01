# Customer data: what is kept, who sees it, how to remove it

Written for the owner and staff. The public page is `/privacy-policy`, edited in Admin > Storefront content; its starting text
is in `src/lib/content/default-pages.ts`. Keep the two in agreement. This is a description of the software, not legal advice.

## What is kept

| Data                                                                       | Table                                             | Why                               | Who can see it                  | Kept until                                                                                   |
| -------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------- | ------------------------------- | -------------------------------------------------------------------------------------------- |
| Name, phone, address, optional email, products, amounts                    | `orders`, `order_items`, `customers`, `addresses` | Delivery, returns, accounts       | `orders.read`, `customers.read` | Removed by hand; needed for the shop's own books                                             |
| Checkout started but not finished (saved while typing)                     | `checkout_drafts`                                 | Follow-up under Incomplete orders | `orders.read`                   | 5 days after the last change, by itself. Submitted ones held for review stay until staff act |
| Delivery-history answers from Steadfast and FraudChecker                   | `order_verifications`, `checkout_drafts`          | Advice before sending a parcel    | `orders.write`                  | **No automatic removal**                                                                     |
| Courier parcels and their status                                           | `shipments`, `shipment_events`                    | Tracking                          | `orders.read`                   | With the order                                                                               |
| Order messages staff sent: phone, text, WhatsApp or SMS, time              | `notifications`                                   | Nobody is told the same twice     | `orders.read`                   | With the order                                                                               |
| Reviews with the reviewer's name                                           | `reviews`                                         | Shown in the shop after approval  | Everyone, once approved         | Until removed                                                                                |
| Newsletter email or phone, date of agreement                               | `newsletter_subscribers`                          | Marketing                         | `marketing.read`                | Until the person leaves the list                                                             |
| Staff changes, with the order row before and after                         | `audit_logs`                                      | Who changed what                  | `audit.read`                    | **No automatic removal**                                                                     |
| Page views: random visitor and visit number, page, source, device, country | `analytics_events`                                | Live analytics                    | `reports.read`                  | **No automatic removal.** No name, phone, address or IP address                              |
| Server problems, cleaned of personal details                               | `problem_log`                                     | Repairs                           | `audit.read`                    | 30 days                                                                                      |
| Counters per network, phone, email or browser                              | `rate_limits`, `device_order_locks`               | Stops misuse                      | Nobody in the admin             | 1 day after they end                                                                         |

In the browser: `sm_dev` (a random number in a cookie for one year, used to spot repeated orders from one browser; the
database keeps only a scrambled form), `sm_order` (the last order's number and secret in a cookie for seven days, so its
confirmation opens in the browser that ordered; scripts can't read it), the sign-in cookies, `sm_consent` (the cookie choice), `sm_vid` and `sm_sid` (random
numbers for page views, in the browser's storage, not set for visitors who send Do Not Track), and the cart, wishlist,
recently viewed list and unsent checkout (what was typed, `sm.form.v1`: forgotten after a day and when an order is placed).

## Who receives it

- **Steadfast or Pathao:** name, phone, address and amount to collect, when staff book a parcel. The phone number alone for
  Steadfast's delivery history.
- **FraudChecker.link:** the phone number alone, when staff open an order or when the check at checkout is on.
- **WhatsApp or the phone network:** the text of an order message, when a staff member sends one from their own phone. The
  text is in Admin > Settings > Notifications.
- **Supabase** (database, Singapore) and **Vercel** (website) keep and carry the data for the shop.
- **Google Tag Manager and Meta:** on the first visit, without a question, unless the visitor declined
  before, pressed Cookie settings or sends Do Not Track: product, price and order number, plus the browser
  name and Meta's own cookie ids when the server reports to Meta. The purchase event in the browser always
  holds the customer's name, phone and address for ads tags. It leaves the browser only where a tag is loaded.
  Never use them in a Google Analytics tag.
- **TrackBridge** (the owner's own tracking service, on Vercel and Supabase), under the same conditions: pages opened,
  products seen, added and ordered, scrolling, time on a page and clicks on contact links, with the browser name, internet
  address and Meta's cookie ids. It passes them to Meta. It doesn't read the name, phone or address of an order.

## Rules for staff

- Give each person the smallest role that does the job. Support Agents don't see delivery-history answers.
- The order list contains phone numbers and addresses. Only staff with both the orders and the reports right can download it,
  and the audit log shows who did and when. Delete the file after use, don't put it on shared links, and never on GitHub.
- Remove access the same day somebody leaves (Admin > Staff).

## When a customer asks

**"What do you have about me?"** Check that the person owns the phone number (call it back). Then Admin > Customer history
with the number shows orders and parcels; send that.

**"Delete my data."** Orders that are needed for bookkeeping, refunds or a dispute stay. For the rest:

1. Delete their unfinished checkouts (Admin > Incomplete orders).
2. Remove them from the newsletter and delete their reviews if they want that.
3. Delete saved addresses and the sign-in account (Supabase > Authentication > Users). Orders stay without the account.
4. Write down the date and what was removed. Copies disappear when old backups are thrown away.

## Retention rules: proposal, not active

Nothing below runs today. Unfinished checkouts already go after 5 days (`UNFINISHED_DAYS`, `/api/cleanup`, once a day); the
change log then keeps only that one was removed, without the person's details. Deleting on a schedule can't be undone, so it starts only when the owner agrees to the periods.

| Data                     | Suggested period                                |
| ------------------------ | ----------------------------------------------- |
| Page views               | 13 months                                       |
| Delivery-history answers | 12 months                                       |
| Audit log                | 24 months                                       |
| Orders and customers     | As long as the shop's accountant or lawyer says |
