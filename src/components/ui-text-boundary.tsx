import type { ReactNode } from "react";
import { getUiSettings } from "@/lib/ui-settings/get";
import { UiTextProvider } from "./ui-settings-provider";

/** Hands the admin-edited display texts to client components below it. */
export async function UiTextBoundary({ children }: { children: ReactNode }) {
  const ui = await getUiSettings();
  return (
    <UiTextProvider deliveryTime={ui.delivery.enabled ? ui.texts.deliveryTime : ""} orderLabel={ui.buttons.orderLabel}>
      {children}
    </UiTextProvider>
  );
}
