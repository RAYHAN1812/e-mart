import { getStoreStatus } from "@/lib/store-status/get";
import { pauseMessage } from "@/lib/store-status/status";

/** Shown on every shop page while new orders are paused in Settings. */
export async function OrdersPausedNotice() {
  const status = await getStoreStatus();
  if (!status.ordersPaused) return null;
  return (
    <p role="status" className="bg-[#FFF3CD] px-4 py-2 text-center text-sm font-medium text-[#1A1A1A]">
      {pauseMessage(status)}
    </p>
  );
}
