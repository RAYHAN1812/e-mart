"use server";
import { revalidatePath } from "next/cache";
import { requirePermission } from "@/lib/auth/session";
import { messageKinds, messageLabel, MESSAGES_KEY, standardText, textProblem } from "@/lib/messages/templates";
import { saveSettings } from "@/lib/settings/write";
import type { SettingsState } from "./actions";

export async function saveCustomerMessages(_: SettingsState, f: FormData): Promise<SettingsState> {
  await requirePermission("settings.write");
  const value: Record<string, { on: boolean; text?: string }> = {};
  for (const kind of messageKinds) {
    const text = String(f.get(`${kind}.text`) ?? "")
      .replace(/\r\n?/g, "\n")
      .trim();
    const problem = textProblem(text);
    if (problem) return { error: `${messageLabel[kind]}: ${problem}` };
    // A text left as it was isn't stored, so it follows a later improvement of the standard text.
    value[kind] = { on: f.get(`${kind}.on`) === "on", ...(text === standardText[kind] ? {} : { text }) };
  }
  const error = await saveSettings(f.get("versions"), { [MESSAGES_KEY]: { value } });
  if (error) return { error };
  revalidatePath("/admin/settings");
  return { ok: "Saved. Orders show the new texts right away." };
}
