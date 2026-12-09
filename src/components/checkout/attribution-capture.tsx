"use client";
import { useEffect } from "react";
import { captureAttribution } from "@/lib/stores/attribution";

export function AttributionCapture() {
  useEffect(() => captureAttribution(), []);
  return null;
}
