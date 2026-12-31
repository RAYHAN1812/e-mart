"use client";
import Script from "next/script";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { Button } from "@/components/ui/button";
import { SHOW_COOKIE_MESSAGE } from "@/config/cookie-message";
import { CUSTOMER_CONSENT_KEY, grantConsent, initConsent } from "@/lib/tracking/data-layer";

const PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const KEY = "sm_consent";

type Choice = "granted" | "denied" | null;
const pixelId = PIXEL && /^\d{5,20}$/.test(PIXEL) ? PIXEL : "";

/**
 * Tracking tags (Google Tag Manager, Meta Pixel) load only with consent (asked for, or granted by default while the
 * cookie message is off), only when their public ids are set, and never for visitors who send Do Not Track. With neither id set this renders nothing.
 * The dataLayer always exists, but without a loaded tag nothing leaves the browser.
 * If GTM is used, add the Meta Pixel inside GTM: the site then does not load a second copy, so events
 * are not counted twice.
 */
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => void listeners.delete(cb);
};
/** "pending" on the server and before the browser has been asked. */
const read = (): Choice | "pending" => {
  try {
    if (navigator.doNotTrack === "1") return "denied";
    const saved = localStorage.getItem(KEY);
    if (saved === "granted" || saved === "denied") return saved;
    return SHOW_COOKIE_MESSAGE ? null : "granted";
  } catch {
    return "denied";
  }
};

/**
 * Footer link that lets visitors change their mind: it clears the saved choice and asks again. While the message is
 * hidden it saves a no, and the fresh page load stops the tags.
 */
export function CookieSettingsButton({ className, gtmId = "" }: { className?: string; gtmId?: string }) {
  if (!gtmId && !pixelId) return null;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        try {
          const was = localStorage.getItem(KEY);
          if (!SHOW_COOKIE_MESSAGE) {
            localStorage.setItem(KEY, "denied");
            localStorage.setItem(CUSTOMER_CONSENT_KEY, "denied");
            return location.reload();
          }
          localStorage.removeItem(KEY);
          localStorage.removeItem(CUSTOMER_CONSENT_KEY);
          // Tags that already loaded can't be unloaded, so a fresh page load applies the new choice.
          if (was === "granted") sessionStorage.setItem("sm_reask", "1");
        } catch {
          // Nothing saved to clear.
        }
        listeners.forEach((cb) => cb());
      }}
    >
      Cookie settings
    </button>
  );
}

export function TrackingScripts({
  gtmId = "",
  ecommerce = true,
  serverEvents = false,
}: {
  gtmId?: string;
  ecommerce?: boolean;
  /** The server reports events to Meta too. */
  serverEvents?: boolean;
}) {
  // Read by track(). A layout effect runs before any page's own (passive) effects, so the first event already sees it.
  useLayoutEffect(() => {
    const w = window as Window & { __smEcom?: boolean; __smGtm?: boolean; __smCapi?: boolean };
    w.__smEcom = ecommerce;
    w.__smGtm = !!gtmId;
    w.__smCapi = serverEvents;
  }, [ecommerce, gtmId, serverEvents]);
  const choice = useSyncExternalStore(subscribe, read, () => "pending" as const);
  const ready = choice !== "pending";
  // Runs before the lazily loaded tags, so they start with the right consent state.
  useLayoutEffect(() => {
    if ((!gtmId && !pixelId) || choice === "pending") return;
    if (choice === "granted") {
      if (!SHOW_COOKIE_MESSAGE) {
        try {
          localStorage.setItem(KEY, "granted");
          localStorage.setItem(CUSTOMER_CONSENT_KEY, "granted");
        } catch {
          // Storage blocked: read() already answered "denied".
        }
      }
      grantConsent();
    } else initConsent();
  }, [choice, gtmId]);
  if (!gtmId && !pixelId) return null;

  const decide = (c: "granted" | "denied") => {
    try {
      localStorage.setItem(KEY, c);
      localStorage.setItem(CUSTOMER_CONSENT_KEY, c);
    } catch {
      // Not saved: the visitor is asked again next visit.
    }
    // If tags were already running and the visitor now declines, reload so they stop.
    if (c === "denied" && sessionStorage.getItem("sm_reask") === "1") {
      sessionStorage.removeItem("sm_reask");
      location.reload();
      return;
    }
    sessionStorage.removeItem("sm_reask");
    listeners.forEach((cb) => cb());
  };

  return (
    <>
      {choice === "granted" ? (
        <>
          {gtmId ? (
            <Script id="gtm" strategy="lazyOnload">
              {`(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});var f=d.getElementsByTagName(s)[0],j=d.createElement(s);j.async=true;j.src='https://www.googletagmanager.com/gtm.js?id='+i;f.parentNode.insertBefore(j,f);})(window,document,'script','dataLayer','${gtmId}');`}
            </Script>
          ) : pixelId ? (
            <Script id="meta-pixel" strategy="lazyOnload">
              {`!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window,document,'script','https://connect.facebook.net/en_US/fbevents.js');fbq('init','${pixelId}');fbq('track','PageView');`}
            </Script>
          ) : null}
        </>
      ) : null}
      {SHOW_COOKIE_MESSAGE && ready && choice === null ? (
        <div
          role="dialog"
          aria-label="Cookie preferences"
          className="fixed inset-x-3 bottom-20 z-40 mx-auto flex max-w-xl flex-col gap-3 rounded-lg border bg-card p-4 text-sm shadow-lg sm:bottom-4 sm:flex-row sm:items-center"
        >
          <p className="flex-1 text-muted-foreground">
            We use cookies to measure visits and ads. If you accept and place an order, your name, phone number and
            address may also be shared with advertising and measurement tools.
          </p>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => decide("denied")}>
              Decline
            </Button>
            <Button size="sm" onClick={() => decide("granted")}>
              Accept
            </Button>
          </div>
        </div>
      ) : null}
    </>
  );
}
