import { useEffect, useRef, useState } from "react";
import type { Copy } from "@/lib/i18n";
import { useGame } from "@/lib/store";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = box.current!;
    if (!d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={box}
      onCancel={onClose}
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="m-auto bg-paper p-6 text-ink shadow-[10px_14px_40px_rgb(40_20_0/0.5)] backdrop:bg-ink/50"
    >
      <h2 className="mb-3 font-display text-[22px] font-extrabold">{title}</h2>
      {children}
    </dialog>
  );
}

export function Paste({ t, onClose, onDone }: { t: Copy; onClose: () => void; onDone: () => void }) {
  const [value, setValue] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <Modal title={t.import} onClose={onClose}>
      <form
        className="w-[min(520px,calc(100vw-80px))]"
        onSubmit={(e) => {
          e.preventDefault();
          if (useGame.getState().load(value)) onDone();
          else setBad(true);
        }}
      >
        <label className="block text-[14.5px]">
          {t.importHelp}
          <textarea
            autoFocus
            value={value}
            onChange={(e) => {
              setValue(e.target.value);
              setBad(false);
            }}
            rows={8}
            spellCheck={false}
            className="mt-3 block w-full border-2 border-ink bg-[#fffaf0] p-3 text-[14px]"
            placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5"
          />
        </label>
        {bad && (
          <p role="alert" className="mt-2 text-[14px] font-semibold text-brick">
            {t.importBad}
          </p>
        )}
        <div className="mt-4 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="px-4 py-2 text-[15px] font-semibold hover:underline">
            {t.cancel}
          </button>
          <button type="submit" disabled={!value.trim()} className="bg-ink px-5 py-2 text-[15px] font-semibold text-mustard enabled:hover:bg-brick enabled:hover:text-paper disabled:opacity-50">
            {t.open}
          </button>
        </div>
      </form>
    </Modal>
  );
}
