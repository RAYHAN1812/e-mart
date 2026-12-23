"use client";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import {
  fillMessage,
  MAX_TEXT,
  messageKinds,
  messageLabel,
  placeholders,
  smsParts,
  standardText,
  textProblem,
  type MessageKind,
  type MessageSettings,
  type MessageValues,
} from "@/lib/messages/templates";
import { saveCustomerMessages } from "./customer-messages-actions";
import { area, Group, SettingsForm, Switch, useTouch } from "./settings-form";

const hints: Record<MessageKind, string> = {
  received: "Offered while an order is pending.",
  confirmed: "Offered once an order is confirmed, until it leaves.",
  dispatched: "Offered once an order is shipped.",
  out_for_delivery: "Offered once the rider has the parcel.",
  delivered: "Offered once an order is delivered.",
  cancelled: "Offered once an order is cancelled.",
};

export function CustomerMessagesForm({
  settings,
  versions,
  readOnly,
  sample,
}: {
  settings: MessageSettings;
  versions: string;
  readOnly: boolean;
  /** A made-up order, to show how a text turns out. */
  sample: MessageValues;
}) {
  return (
    <SettingsForm action={saveCustomerMessages} versions={versions} label="Save messages" readOnly={readOnly}>
      <div className="rounded-md bg-secondary/60 p-3 text-xs sm:col-span-2">
        <p>These details are filled in for each order. A line is left out when the order has nothing to show in it.</p>
        <dl className="mt-2 grid gap-x-4 gap-y-1 sm:grid-cols-2">
          {Object.entries(placeholders).map(([k, meaning]) => (
            <div key={k} className="flex flex-wrap gap-x-2">
              <dt className="font-mono">{`{{${k}}}`}</dt>
              <dd className="text-muted-foreground">{meaning}</dd>
            </div>
          ))}
        </dl>
      </div>
      {messageKinds.map((kind) => (
        <Message key={kind} kind={kind} saved={settings[kind]} sample={sample} />
      ))}
    </SettingsForm>
  );
}

function Message({
  kind,
  saved,
  sample,
}: {
  kind: MessageKind;
  saved: { on: boolean; text: string };
  sample: MessageValues;
}) {
  const touch = useTouch();
  const id = useId();
  const [text, setText] = useState(saved.text);
  const problem = textProblem(text);
  const example = problem ? "" : fillMessage(text, sample);
  return (
    <Group title={messageLabel[kind]} hint={hints[kind]}>
      <Switch label="Offer this message on the order page" name={`${kind}.on`} defaultChecked={saved.on} />
      <div className="grid content-start gap-1 text-sm">
        <label htmlFor={`${id}t`}>Text</label>
        <textarea
          id={`${id}t`}
          lang="bn"
          name={`${kind}.text`}
          rows={7}
          maxLength={MAX_TEXT}
          value={text}
          onChange={(e) => setText(e.target.value)}
          aria-invalid={!!problem}
          aria-describedby={problem ? `${id}p` : undefined}
          className={area}
        />
        {problem ? (
          <p id={`${id}p`} className="text-xs text-destructive">
            {problem[0].toUpperCase() + problem.slice(1)}
          </p>
        ) : null}
        {text !== standardText[kind] ? (
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="justify-self-start"
            onClick={() => {
              setText(standardText[kind]);
              touch();
            }}
          >
            Use the standard text
          </Button>
        ) : null}
      </div>
      <div className="grid content-start gap-1 text-sm">
        <p>Example</p>
        <p lang="bn" className="rounded-md bg-secondary/60 p-3 break-words whitespace-pre-line">
          {example || "Fix the text to see an example."}
        </p>
        {example ? (
          <p className="text-xs text-muted-foreground">{smsParts(example)} SMS long. WhatsApp has no such limit.</p>
        ) : null}
      </div>
    </Group>
  );
}
