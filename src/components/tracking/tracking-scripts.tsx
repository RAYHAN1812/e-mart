"use client";
import Script from "next/script";
import { useLayoutEffect, useSyncExternalStore } from "react";
import { CUSTOMER_CONSENT_KEY, grantConsent, initConsent } from "@/lib/tracking/data-layer";
import { TRACKBRIDGE_ORIGIN, trackbridgeSiteId } from "@/lib/tracking/trackbridge";

const PIXEL = process.env.NEXT_PUBLIC_META_PIXEL_ID;
const TRACKBRIDGE = trackbridgeSiteId(process.env.NEXT_PUBLIC_SITE_URL, process.env.NEXT_PUBLIC_TRACKBRIDGE_SITE_ID);
const KEY = "sm_consent";

type Choice = "granted" | "denied";
const pixelId = PIXEL && /^\d{5,20}$/.test(PIXEL) ? PIXEL : "";

/**
 * Tracking tags (Google Tag Manager, Meta Pixel, TrackBridge) load on the first visit: consent is granted by default and no
 * visitor is asked (owner's request, Dec 2026). They stay off when their public ids are not set, for visitors who
 * declined before or press Cookie settings, and for those who send Do Not Track. With no id set this renders nothing.
 * The dataLayer always exists, but without a loaded tag nothing leaves the browser.
 * If GTM is used, add the Meta Pixel inside GTM: the site then does not load a second copy, so events
 * are not counted twice. TrackBridge reports to a dataset of its own, next to whatever GTM does.
 */
const subscribe = () => () => {};
/** "pending" on the server and before the browser has been asked. */
const read = (): Choice | "pending" => {
  try {
    if (navigator.doNotTrack === "1") return "denied";
    return localStorage.getItem(KEY) === "denied" ? "denied" : "granted";
  } catch {
    return "denied";
  }
};

/** Footer link that saves a no. Tags that already loaded can't be unloaded, so a fresh page load stops them. */
export function CookieSettingsButton({ className, gtmId = "" }: { className?: string; gtmId?: string }) {
  if (!gtmId && !pixelId && !TRACKBRIDGE) return null;
  return (
    <button
      type="button"
      className={className}
      onClick={() => {
        try {
          localStorage.setItem(KEY, "denied");
          localStorage.setItem(CUSTOMER_CONSENT_KEY, "denied");
        } catch {
          // Storage blocked: the tags never loaded.
        }
        location.reload();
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
  // Runs before the lazily loaded tags, so they start with the right consent state.
  useLayoutEffect(() => {
    if ((!gtmId && !pixelId && !TRACKBRIDGE) || choice === "pending") return;
    if (choice === "granted") {
      try {
        localStorage.setItem(KEY, "granted");
        localStorage.setItem(CUSTOMER_CONSENT_KEY, "granted");
      } catch {
        // Not saved: the next visit starts the same way.
      }
      grantConsent();
    } else initConsent();
  }, [choice, gtmId]);
  if (!gtmId && !pixelId && !TRACKBRIDGE) return null;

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
          {TRACKBRIDGE ? (
            // Sooner than the others, so it sees every page view and the events that follow.
            <Script id="trackbridge" strategy="afterInteractive" src={`${TRACKBRIDGE_ORIGIN}/s/${TRACKBRIDGE}.js`} />
          ) : null}
        </>
      ) : null}
    </>
  );
}
