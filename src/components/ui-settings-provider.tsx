"use client";
import { createContext, useContext, type ReactNode } from "react";
import { defaultUiSettings } from "@/lib/ui-settings/defaults";

type UiText = { deliveryTime: string; orderLabel: string };

/** The few display texts client components need (set by the layout from admin Settings). */
const Ctx = createContext<UiText>({
  deliveryTime: defaultUiSettings.texts.deliveryTime,
  orderLabel: defaultUiSettings.buttons.orderLabel,
});

export function UiTextProvider({ deliveryTime, orderLabel, children }: UiText & { children: ReactNode }) {
  return <Ctx value={{ deliveryTime, orderLabel }}>{children}</Ctx>;
}

export const useUiText = () => useContext(Ctx);
