"use client";
import { useEffect, useRef, useState } from "react";
import { darkroom } from "@/lib/darkroom";
import { cropped } from "@/lib/geometry";
import { useT } from "@/lib/i18n";
import { format } from "@/lib/params";
import { useLab } from "@/lib/store";
import { Dial } from "./dial";

const TYPES = [["JPG", "image/jpeg"], ["PNG", "image/png"], ["WebP", "image/webp"]] as const;
const QUALITY = { min: 40, max: 100, turn: 2.4, tick: 2, mark: 10, base: 92, step: 1 };

export function ExportDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const { edit, photos, id, lang } = useLab();
  const photo = photos.find((p) => p.id === id)!;
  const size = darkroom.engine?.size ?? { w: photo.width, h: photo.height };
  const c = cropped(size, edit.crop);
  const full = Math.round(Math.max(c.w, c.h));
  const sizes = [full, 2048, 1080].filter((v, i) => !i || v < full);
  const [type, setType] = useState<(typeof TYPES)[number][1]>("image/jpeg");
  const [long, setLong] = useState(full);
  const [quality, setQuality] = useState(92);
  const [border, setBorder] = useState(false);
  const [done, setDone] = useState<number | null>(null);
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => box.current?.showModal(), []);

  const k = Math.min(1, long / Math.max(c.w, c.h));
  const print = async () => {
    const engine = darkroom.engine;
    if (!engine) return;
    setDone(0);
    let out = await engine.print(edit, long, setDone);
    if (border) {
      const m = Math.round(Math.max(out.width, out.height) * 0.045);
      const paper = document.createElement("canvas");
      paper.width = out.width + m * 2;
      paper.height = out.height + m * 2;
      const ctx = paper.getContext("2d")!;
      ctx.fillStyle = "#fbfaf6";
      ctx.fillRect(0, 0, paper.width, paper.height);
      ctx.drawImage(out, m, m);
      out = paper;
    }
    const blob = await new Promise<Blob | null>((r) => out.toBlob(r, type, quality / 100));
    if (blob) {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `${(photo.credit?.place[lang] ?? photo.name.replace(/\.[^.]+$/, "")).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-revelado.${type.split("/")[1].replace("jpeg", "jpg")}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    }
    onClose();
  };
  return (
    <dialog ref={box} className="sheet" onClose={onClose} onClick={(e) => e.target === box.current && done === null && onClose()} aria-labelledby="export-title">
      <h2 id="export-title" className="display text-[26px] leading-none">{t("export")}</h2>
      <fieldset disabled={done !== null}>
        <legend>{t("format")}</legend>
        <div className="flex gap-1">
          {TYPES.map(([name, v]) => (
            <button key={v} type="button" className="chip" aria-pressed={type === v} onClick={() => setType(v)}>{name}</button>
          ))}
        </div>
      </fieldset>
      <fieldset disabled={done !== null}>
        <legend>{t("width")}</legend>
        <div className="flex gap-1">
          {sizes.map((v) => (
            <button key={v} type="button" className="chip" aria-pressed={long === v} onClick={() => setLong(v)}>{v} px</button>
          ))}
        </div>
      </fieldset>
      {type !== "image/png" && <Dial label={t("quality")} value={quality} text={format({ step: 1, min: 0 }, quality, lang)} scale={QUALITY} onChange={setQuality} onReset={() => setQuality(92)} />}
      <label className="flex cursor-pointer items-center gap-2.5">
        <input type="checkbox" checked={border} onChange={(e) => setBorder(e.target.checked)} className="h-[18px] w-[18px] accent-black" />
        {t("border")}
      </label>
      <div className="flex items-center gap-2 pt-1">
        <button type="button" className="tool !px-5 !py-2.5" aria-pressed disabled={done !== null} onClick={print}>
          {done === null ? t("download") : `${t("printing")} ${Math.round(done * 100)} %`}
        </button>
        <button type="button" className="tool !py-2.5" onClick={onClose}>{t("cancel")}</button>
        <span className="ml-auto text-[14px]">{Math.round(c.w * k)} × {Math.round(c.h * k)}</span>
      </div>
    </dialog>
  );
}
