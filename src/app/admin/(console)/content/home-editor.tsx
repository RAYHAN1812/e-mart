"use client";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ConfirmButton } from "@/components/admin/confirm-button";
import { stillUploading, WAIT_FOR_PICTURE } from "@/components/admin/picture-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { bnDateTime } from "@/lib/bn";
import type { HomeDraft } from "@/lib/content/home-draft";
import type { LoadedHome } from "@/lib/content/home-store";
import { tryAction } from "@/lib/try-action";
import { useUnsavedWarning } from "@/lib/use-unsaved-warning";
import { discardHomeDraft, openHomeVersion, publishHome, saveHomeDraft, type HomeState } from "./home-actions";
import { HomeBanners, type Category } from "./home-banners";
import { HomePreview } from "./home-preview";
import { HomeSections } from "./home-sections";

type Doing = "save" | "preview" | "publish" | "discard" | "open";

/**
 * The home page and every banner of the shop. All changes go into one draft that visitors don't see; "Publish" puts them
 * online together.
 */
export function HomeEditor({
  loaded,
  categories,
  tickerText,
}: {
  loaded: LoadedHome;
  categories: Category[];
  tickerText: string;
}) {
  const [data, setData] = useState(loaded.data);
  /** What the database holds, as far as this page knows. */
  const [stored, setStored] = useState({ data: loaded.data, seen: loaded.seen, base: loaded.base });
  const [from, setFrom] = useState(loaded);
  /** Counts content that came from outside, so the picture boxes forget their Undo. */
  const [round, setRound] = useState(0);
  const [doing, setDoing] = useState<Doing | null>(null);
  const [note, setNote] = useState<HomeState>({});
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [previewing, setPreviewing] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const uploaded = useRef<string[]>([]);
  const dirty = JSON.stringify(data) !== JSON.stringify(stored.data);
  useUnsavedWarning(dirty);

  // The page stays in memory after leaving it, and the server sends newer content on return or after a change.
  if (from !== loaded) {
    setFrom(loaded);
    if (!dirty && !doing) {
      setStored({ data: loaded.data, seen: loaded.seen, base: loaded.base });
      if (JSON.stringify(loaded.data) !== JSON.stringify(data)) {
        setData(loaded.data);
        setRound(round + 1);
      }
    }
  }
  useLayoutEffect(
    () => () => {
      setNote({});
      setPreviewing(false);
    },
    [],
  );
  useEffect(() => {
    if (note.at) document.getElementById(`home-${note.at}`)?.scrollIntoView({ block: "center" });
  }, [note]);

  const change = (next: (d: HomeDraft) => HomeDraft) => {
    setData(next);
    setNote({});
  };
  const show = (id: string, on: boolean) =>
    setOpen((all) => {
      const next = new Set(all);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  const load = (next: HomeDraft) => {
    setData(next);
    setRound((n) => n + 1);
  };

  /** One thing at a time. Answers whether it worked. */
  const run = async (what: Doing, ask: () => Promise<HomeState>) => {
    if (doing) return false;
    if (stillUploading(root.current)) {
      setNote({ error: WAIT_FOR_PICTURE });
      return false;
    }
    setDoing(what);
    setNote({});
    const r: HomeState = await tryAction(ask());
    setDoing(null);
    setNote(r);
    if (r.at) show(r.at, true);
    // A refused publish may still have stored the draft.
    if (r.seen !== undefined)
      setStored((s) => ({ data: r.data ?? (r.error ? data : s.data), seen: r.seen!, base: r.base ?? s.base }));
    return !r.error;
  };
  const work = () => ({ data, seen: stored.seen, base: stored.base, uploaded: uploaded.current });
  /** Takes over what was stored: the server cuts spaces at the ends. */
  const keep = (sent: HomeDraft) => (r: HomeState) => {
    if (r.data) setData((d) => (d === sent ? r.data! : d));
    return r;
  };

  const save = () => run("save", () => saveHomeDraft(work()).then(keep(data)));
  const preview = async () => {
    if (!dirty || (await run("preview", () => saveHomeDraft(work()).then(keep(data))))) setPreviewing(true);
  };
  const publish = async () => {
    if (await run("publish", () => publishHome(work()).then(keep(data)))) {
      uploaded.current = [];
      setRound((n) => n + 1);
    }
  };
  const discard = () =>
    run("discard", async () => {
      const r = await discardHomeDraft({ seen: stored.seen!, uploaded: uploaded.current });
      if (r.data) {
        uploaded.current = [];
        load(r.data);
      }
      return r;
    });
  const openVersion = (id: number) =>
    run("open", async () => {
      const { data: older, ...r } = await openHomeVersion(id);
      if (older) load(older);
      return r;
    });

  const lists = {
    open,
    onOpen: show,
    problem: note.at && note.error ? { at: note.at, message: note.error } : null,
    onUploaded: (path: string) => void uploaded.current.push(path),
    categories,
  };
  return (
    <div ref={root} className="space-y-5">
      <div className="sticky top-14 z-20 rounded-lg border bg-card/95 p-3 shadow-sm backdrop-blur">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="mr-1 text-sm font-semibold">Home page and banners</h2>
          {dirty ? (
            <Badge tone="warning">Unsaved changes</Badge>
          ) : stored.seen ? (
            <Badge tone="info">Draft, not published</Badge>
          ) : (
            <Badge tone="success">Online</Badge>
          )}
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {dirty ? (
              <ConfirmButton
                variant="ghost"
                question="Take back everything since the last save?"
                yes="Undo changes"
                disabled={!!doing}
                onYes={() => {
                  load(stored.data);
                  setNote({});
                }}
              >
                Undo changes
              </ConfirmButton>
            ) : stored.seen ? (
              <ConfirmButton
                variant="ghost"
                question="Delete the draft and go back to what is online?"
                yes="Discard draft"
                disabled={!!doing}
                onYes={discard}
              >
                {doing === "discard" ? "Discarding…" : "Discard draft"}
              </ConfirmButton>
            ) : null}
            <Button type="button" size="sm" variant="outline" disabled={!!doing} onClick={preview}>
              {doing === "preview" ? "Opening…" : "Preview"}
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={!!doing || !dirty} onClick={save}>
              {doing === "save" ? "Saving…" : "Save draft"}
            </Button>
            <ConfirmButton
              variant="default"
              question="Visitors see it right away. Publish now?"
              yes="Publish"
              no="Not yet"
              disabled={!!doing || (!dirty && !stored.seen)}
              onYes={publish}
            >
              {doing === "publish" ? "Publishing…" : "Publish"}
            </ConfirmButton>
          </div>
        </div>
        <p
          role={note.error ? "alert" : "status"}
          className={note.error ? "mt-2 text-sm text-destructive" : note.ok ? "mt-2 text-sm text-success" : "sr-only"}
        >
          {note.error ?? note.ok}
        </p>
      </div>

      <datalist id="home-links">
        {["/products", "/offers", "/flash-sale", "/categories"].map((l) => (
          <option key={l} value={l} />
        ))}
        {categories.map((c) => (
          <option key={c.id} value={`/c/${c.slug}`}>
            {c.name}
          </option>
        ))}
      </datalist>

      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-1 text-sm font-semibold">Homepage layout</h2>
        <p className="mb-3 text-xs text-muted-foreground">
          The sections in the order visitors see them. Drag them or use the arrows, hide what you don’t need, and press
          Edit to change the title, words and pictures. Footer text and contact details are in Settings.
        </p>
        <HomeSections
          key={`s${round}`}
          items={data.sections}
          onChange={(f) => change((d) => ({ ...d, sections: f(d.sections) }))}
          {...lists}
        />
      </section>

      <section className="rounded-lg border bg-card p-4">
        <h2 className="mb-3 text-sm font-semibold">Banners and announcements</h2>
        <HomeBanners
          key={`b${round}`}
          items={data.banners}
          onChange={(f) => change((d) => ({ ...d, banners: f(d.banners) }))}
          tickerText={tickerText}
          {...lists}
        />
      </section>

      {loaded.versions.length ? (
        <details className="rounded-lg border bg-card p-4 text-sm">
          <summary className="cursor-pointer font-semibold">Earlier versions</summary>
          <p className="mt-2 text-xs text-muted-foreground">
            Every publish is kept here, the last 50. Open one to look at it, then publish it to put it back online.
          </p>
          <ol className="mt-3 divide-y rounded-md border">
            {loaded.versions.map((v, i) => (
              <li key={v.id} className="flex flex-wrap items-center gap-2 px-3 py-2">
                <span className="min-w-0 flex-1">
                  {v.action === "first" ? "Before the first publish here" : "Published"} {bnDateTime(v.created_at)}
                  {v.by ? ` by ${v.by}` : ""}
                </span>
                {i === 0 ? (
                  <Badge tone="success">Online now</Badge>
                ) : (
                  <ConfirmButton
                    variant="outline"
                    question={
                      dirty ? "Your unsaved changes will be replaced. Open it?" : "Open this version in the editor?"
                    }
                    yes="Open"
                    disabled={!!doing}
                    onYes={() => openVersion(v.id)}
                  >
                    Open in the editor
                  </ConfirmButton>
                )}
              </li>
            ))}
          </ol>
        </details>
      ) : null}
      {previewing ? <HomePreview onClose={() => setPreviewing(false)} /> : null}
    </div>
  );
}
