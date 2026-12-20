"use client";
import { createContext, useContext, type ReactNode } from "react";
import { defaultUiSettings } from "@/lib/ui-settings/defaults";

/** The few display texts client components need (set by the layout from admin Settings). */
const Ctx = createContext({ deliveryTime: defaultUiSettings.texts.deliveryTime });

export function UiTextProvider({ deliveryTime, children }: { deliveryTime: string; children: ReactNode }) {
  return <Ctx value={{ deliveryTime }}>{children}</Ctx>;
}

export const useUiText = () => useContext(Ctx);
