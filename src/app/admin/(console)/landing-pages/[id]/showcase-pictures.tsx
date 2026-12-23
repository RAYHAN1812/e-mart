"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { PictureList, type Picture } from "@/components/admin/picture-list";

type Shown = { path: string; alt: string };

const listOf = (images: Shown[]): Picture[] =>
  images.map(({ path, alt }, i) => {
    const file = { storage_path: path, width: null, height: null };
    return { key: `${i}-${path}`, ...file, alt, caption: "", description: "", saved: file };
  });

/** The showcase of a landing page in the shop's picture list. The page itself keeps a file and one text per picture. */
export function ShowcasePictures({ images, onChange }: { images: Shown[]; onChange: (images: Shown[]) => void }) {
  const [list, setList] = useState(() => listOf(images));
  const [own, setOwn] = useState(images);
  // Other content came into the editor: an earlier version, or the page without its draft.
  if (own !== images) {
    setOwn(images);
    setList(listOf(images));
  }
  const now = useRef({ list, onChange });
  useEffect(() => {
    now.current = { list, onChange };
  });
  const change = useCallback((next: (l: Picture[]) => Picture[]) => {
    const changed = next(now.current.list);
    now.current.list = changed;
    const out = changed.map((p) => ({ path: p.storage_path, alt: p.alt }));
    setList(changed);
    setOwn(out);
    now.current.onChange(out);
  }, []);
  return <PictureList area="landing" owner="this page" captionOnly pictures={list} onChange={change} />;
}
