import { getTrackingConfig } from "@/lib/tracking/get-config";
import { metaServerSetup } from "@/lib/tracking/meta-server";
import { TrackingScripts } from "./tracking-scripts";

/** Reads the saved tracking settings on the server and hands them to the browser component. */
export async function Tracking() {
  const cfg = await getTrackingConfig();
  return <TrackingScripts gtmId={cfg.gtmId} ecommerce={cfg.ecommerce} serverEvents={!!metaServerSetup()} />;
}
