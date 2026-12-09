import { FileText, Image as ImageIcon, Link2, Paperclip, Plus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import {
  VOUCHER_LABEL_MAX,
  VOUCHER_TYPES,
  isVoucherUrl,
  type VoucherMeta,
} from "../lib/voucher-meta";
import { fileProblem, type Vouchers } from "../lib/vouchers";

const FIELD =
  "flex min-h-tap min-w-0 items-center rounded-md bg-mist px-3 focus-within:outline-2 focus-within:outline-accent";

const isPdf = (meta: VoucherMeta) => meta.kind === "file" && meta.type === "application/pdf";

/**
 * 1 件の予約に付けたバウチャー・QR。リンクは新しいタブで開き、画像は画面いっぱいに出す
 * （入口で QR を読み取ってもらうため、白地に大きく）。PDF は新しいタブでブラウザの表示に任せる。
 */
export function VoucherList({
  booking,
  name,
  vouchers,
}: {
  booking: string;
  name: string;
  vouchers: Vouchers;
}) {
  const items = vouchers.list.filter((v) => v.booking === booking);
  const editable = vouchers.mode === "shared" || vouchers.mode === "local";
  const [adding, setAdding] = useState(false);
  const [viewing, setViewing] = useState<{ meta: VoucherMeta; url: string } | null>(null);
  const [message, setMessage] = useState("");

  // iPhone の Safari は、タップのあと読み込みを待ってから開くタブを、ポップアップとして黙って止める。
  // そこで PDF は一覧を出した時点で読んでおき、行を blob の URL への本物のリンクにする。
  // リンクのタップで開くタブは止められない。
  const [pdfUrls, setPdfUrls] = useState<Record<string, string>>({});
  /** id → URL. Revoked when the PDF leaves the list, and all of them on unmount. */
  const made = useRef(new Map<string, string>());
  const mounted = useRef(false);
  /** The row whose new link takes the focus from its button (keyboard, VoiceOver). */
  const refocus = useRef<string | null>(null);
  /** Makes the row a link to the PDF. Every URL goes through here, so the cleanups revoke it. */
  const keep = (id: string, blob: Blob) => {
    if (!mounted.current || made.current.has(id)) return;
    const focused = document.activeElement;
    if (focused instanceof HTMLElement && focused.dataset.voucher === id) refocus.current = id;
    made.current.set(id, URL.createObjectURL(blob));
    setPdfUrls(Object.fromEntries(made.current));
  };
  useEffect(() => {
    mounted.current = true;
    const urls = made.current;
    return () => {
      mounted.current = false;
      for (const url of urls.values()) URL.revokeObjectURL(url);
      urls.clear();
    };
  }, []);
  const pdfs = items.filter(isPdf);
  const pdfIds = pdfs.map((v) => v.id).join(" ");
  useEffect(() => {
    const urls = made.current;
    const ids = new Set(pdfs.map((v) => v.id));
    let removed = false;
    for (const [id, url] of urls) {
      if (ids.has(id)) continue;
      URL.revokeObjectURL(url);
      urls.delete(id);
      removed = true;
    }
    if (removed) setPdfUrls(Object.fromEntries(urls));
    for (const meta of pdfs) {
      if (urls.has(meta.id)) continue;
      void vouchers
        .file(meta)
        .then((blob) => blob && keep(meta.id, blob))
        .catch(() => undefined);
    }
    // 読むのは、まだリンクになっていない PDF だけ。一覧の PDF が変わったときと、
    // 通信が戻るなどして保存先が変わったとき（前に読めなかった PDF を取り直す）に行う。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pdfIds, vouchers.mode]);

  const open = async (meta: VoucherMeta) => {
    const blob = await vouchers.file(meta).catch(() => undefined);
    if (!blob) {
      setMessage("ファイルを読み込めなかった。通信を確かめて、もう一度試す。");
      return;
    }
    if (isPdf(meta)) {
      // 先読みが間に合わなかったか、失敗したとき。ここで開くと止められるので、リンクにして知らせる。
      // 押したボタンはリンクに替わるので、フォーカスもリンクに移す。
      refocus.current = meta.id;
      keep(meta.id, blob);
      setMessage(`「${meta.label}」を読み込んだ。もう一度押すと開く。`);
      return;
    }
    setViewing({ meta, url: URL.createObjectURL(blob) });
  };

  const remove = async (meta: VoucherMeta) => {
    const scope = vouchers.mode === "shared" ? "同行者全員の一覧から" : "この端末から";
    if (!window.confirm(`「${meta.label}」を${scope}削除する。よろしいですか？`)) return;
    const ok = await vouchers.remove(meta.id);
    setMessage(
      ok ? `「${meta.label}」を削除した` : "削除できなかった。通信を確かめて、もう一度試す。",
    );
  };

  if (vouchers.mode === "loading" || (!editable && items.length === 0)) return null;

  return (
    <div
      className={`${items.length > 0 || adding ? "mt-3 border-t border-rule pt-3" : "mt-2"} print:hidden`}
    >
      {items.length > 0 && <p className="text-xs text-ink-2">バウチャー・QR</p>}
      {items.length > 0 && (
        <ul className="mt-1 grid gap-1">
          {items.map((meta) => {
            const Icon = meta.kind === "link" ? Link2 : isPdf(meta) ? FileText : ImageIcon;
            const href = meta.kind === "link" ? meta.url : pdfUrls[meta.id];
            return (
              <li key={meta.id} className="flex items-center gap-2">
                {href ? (
                  <a
                    ref={(el) => {
                      if (el && refocus.current === meta.id) {
                        refocus.current = null;
                        el.focus();
                      }
                    }}
                    href={href}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => setMessage("")}
                    className="flex min-h-tap min-w-0 flex-1 items-center gap-2 rounded-md bg-mist px-3 text-sm font-bold hover:bg-mist-2"
                  >
                    <Icon size={16} aria-hidden className="shrink-0 text-ink-2" />
                    <span className="truncate">{meta.label}</span>
                    <span className="sr-only">
                      {meta.kind === "link" ? "（リンクを開く）" : "（PDF を開く）"}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    data-voucher={meta.id}
                    onClick={() => void open(meta)}
                    className="flex min-h-tap min-w-0 flex-1 items-center gap-2 rounded-md bg-mist px-3 text-left text-sm font-bold hover:bg-mist-2"
                  >
                    <Icon size={16} aria-hidden className="shrink-0 text-ink-2" />
                    <span className="truncate">{meta.label}</span>
                    <span className="sr-only">（表示）</span>
                  </button>
                )}
                {editable && (
                  <button
                    type="button"
                    onClick={() => void remove(meta)}
                    aria-label={`「${meta.label}」を削除`}
                    title="削除"
                    className="hit grid size-8 shrink-0 place-items-center rounded-full text-ink-2 hover:bg-mist hover:text-ink"
                  >
                    <X size={16} aria-hidden />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {editable &&
        (adding ? (
          <AddVoucher
            name={name}
            onCancel={() => setAdding(false)}
            onAdd={async (label, item) => {
              const ok = await vouchers.add(booking, label, item);
              setMessage(
                ok ? `「${label}」を追加した` : "追加できなかった。通信を確かめて、もう一度試す。",
              );
              if (ok) setAdding(false);
              return ok;
            }}
          />
        ) : (
          <p className={items.length > 0 ? "mt-2" : undefined}>
            <button
              type="button"
              onClick={() => setAdding(true)}
              className="hit inline-flex items-center gap-1 text-sm font-bold text-ink-2 hover:text-ink"
            >
              <Plus size={14} aria-hidden />
              バウチャー・QR を追加<span className="sr-only">（{name}）</span>
            </button>
          </p>
        ))}
      {message && (
        <p role="status" className="mt-1 text-sm text-ink-2">
          {message}
        </p>
      )}
      {viewing && (
        <Viewer
          label={viewing.meta.label}
          url={viewing.url}
          onClose={() => {
            URL.revokeObjectURL(viewing.url);
            setViewing(null);
          }}
        />
      )}
    </div>
  );
}

/** 追加の欄: 名前と、ファイルかリンクのどちらか。 */
function AddVoucher({
  name,
  onAdd,
  onCancel,
}: {
  name: string;
  onAdd: (label: string, item: { url: string } | { file: File }) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => first.current?.focus(), []);

  const submit = async () => {
    const trimmed = url.trim();
    if (!file && !trimmed) return setError("ファイルを選ぶか、リンクを貼る。");
    if (!file && !isVoucherUrl(trimmed)) return setError("https:// で始まるリンクを貼る。");
    const fallback = file ? file.name.replace(/\.[^.]+$/, "") : "予約の確認";
    const text = (label.trim() || fallback).slice(0, VOUCHER_LABEL_MAX);
    setBusy(true);
    await onAdd(text, file ? { file } : { url: trimmed });
    setBusy(false);
  };

  return (
    <form
      aria-label={`${name}のバウチャー・QR を追加`}
      className="mt-2 grid gap-2 rounded-md bg-paper"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className={FIELD}>
        <span className="sr-only">名前</span>
        <input
          ref={first}
          type="text"
          value={label}
          maxLength={VOUCHER_LABEL_MAX}
          onChange={(event) => setLabel(event.target.value)}
          placeholder="名前（例: 入場QR、宿泊バウチャー）"
          className="w-full min-w-0 bg-transparent py-2 outline-none placeholder:text-ink-2"
        />
      </label>
      <div className="flex flex-wrap items-center gap-2">
        <input
          ref={fileInput}
          type="file"
          accept={VOUCHER_TYPES.join(",")}
          className="sr-only"
          tabIndex={-1}
          aria-hidden
          onChange={(event) => {
            const picked = event.target.files?.[0] ?? null;
            const problem = picked ? fileProblem(picked) : undefined;
            setError(problem ?? "");
            setFile(problem ? null : picked);
            if (picked && !problem) setUrl("");
          }}
        />
        <button
          type="button"
          onClick={() => fileInput.current?.click()}
          className="inline-flex min-h-tap max-w-full items-center gap-2 rounded-full bg-mist px-4 text-sm font-bold hover:bg-mist-2"
        >
          <Paperclip size={16} aria-hidden className="shrink-0 text-ink-2" />
          <span className="truncate">{file ? file.name : "画像・PDF を選ぶ"}</span>
        </button>
        {file && (
          <button
            type="button"
            onClick={() => setFile(null)}
            className="text-sm text-ink-2 underline underline-offset-4"
          >
            選び直す
          </button>
        )}
      </div>
      {!file && (
        <label className={FIELD}>
          <span className="sr-only">リンク</span>
          <Link2 size={16} aria-hidden className="mr-2 shrink-0 text-ink-2" />
          <input
            type="url"
            inputMode="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
            placeholder="またはリンクを貼る（https://…）"
            className="w-full min-w-0 bg-transparent py-2 outline-none placeholder:text-ink-2"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="text-sm font-bold text-caution">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="inline-flex min-h-tap items-center rounded-full px-4 text-sm font-bold text-ink-2 hover:bg-mist"
        >
          やめる
        </button>
        <button
          type="submit"
          disabled={busy || (!file && !url.trim())}
          className="inline-flex min-h-tap items-center gap-1 rounded-full bg-ink px-4 text-sm font-bold text-paper disabled:bg-mist disabled:text-ink-2"
        >
          <Plus size={16} aria-hidden />
          追加
        </button>
      </div>
    </form>
  );
}

/** 画像のバウチャーを画面いっぱいに出す。QR を読み取ってもらいやすいよう、白地に置く。 */
function Viewer({ label, url, onClose }: { label: string; url: string; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    dialog.current?.showModal();
  }, []);
  return (
    <dialog
      ref={dialog}
      onClose={onClose}
      aria-label={label}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-(--color-scan-paper) p-0 text-(--color-scan-ink) backdrop:bg-night"
    >
      <div className="flex h-full flex-col">
        <div className="flex items-center gap-2 px-4 pt-4">
          <p className="min-w-0 flex-1 truncate font-bold">{label}</p>
          <button
            type="button"
            onClick={() => dialog.current?.close()}
            className="inline-flex min-h-tap items-center gap-1 rounded-full bg-(--color-scan-mist) px-4 text-sm font-bold"
          >
            <X size={16} aria-hidden />
            閉じる
          </button>
        </div>
        <div className="grid min-h-0 flex-1 place-items-center p-4">
          <img src={url} alt={label} className="max-h-full w-full max-w-[560px] object-contain" />
        </div>
      </div>
    </dialog>
  );
}
