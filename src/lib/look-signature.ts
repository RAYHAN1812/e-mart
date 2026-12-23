import "server-only";
import { getBrand } from "@/lib/brand/get-brand";
import { getSiteContent } from "@/lib/content/get";
import { getTypography } from "@/lib/typography/get";
import { getUiSettings } from "@/lib/ui-settings/get";

/**
 * A short code for the published look and texts. Every page carries it (data-look on <html>), so the admin can check
 * that visitors already get what was just saved. It says nothing about the settings themselves.
 */
export async function lookSignature(): Promise<string> {
  const all = JSON.stringify(await Promise.all([getBrand(), getUiSettings(), getTypography(), getSiteContent()]));
  let [a, b] = [5381, 52711];
  for (let i = 0; i < all.length; i++) {
    const c = all.charCodeAt(i);
    a = ((a * 33) ^ c) >>> 0;
    b = ((b * 31) ^ c) >>> 0;
  }
  return a.toString(36) + b.toString(36);
}
