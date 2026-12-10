import { useCallback, useMemo, useState } from "react";
import {
  apiUrl,
  getJson,
  readJson,
  send,
  storageKey,
  useSharedRefresh,
  writeJson,
  type SyncMode,
  type NoteContent,
} from "./sync";
import {
  isVoucherList,
  newVoucherBase,
  VOUCHER_FILE_MAX,
  VOUCHER_TYPES,
  type VoucherMeta,
} from "./voucher-meta";

/*
 * バウチャー・QR の保存先（src/lib/sync.ts の SyncMode）。
 * - shared:  Worker が Cloudflare Access のサインインを確かめて答えた。同行者全員で 1 つの一覧。
 *            ファイルは端末にも控えを残すので、あとで通信がなくても出せる。
 * - offline: 共有の一覧を前に読んだが、いまは通信がない。控えだけを表示し、編集はできない。
 * - local:   Worker がない（Drop）か、Access が設定されていない。この端末の中にだけ保存する。
 */
export type LocalReason = "no-worker" | "no-access";

type LocalRecord = { meta: VoucherMeta; blob?: Blob };
type State = { mode: SyncMode; list: VoucherMeta[]; reason?: LocalReason };

const ENDPOINT = "api/vouchers";

/** Open databases, by name. Shared by every mount of the bookings screen; a failed open is retried. */
const databases = new Map<string, Promise<IDBDatabase>>();

function openDb(name: string): Promise<IDBDatabase> {
  let db = databases.get(name);
  if (!db) {
    db = new Promise((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("local"); // id → LocalRecord (device only)
        request.result.createObjectStore("cache"); // id → Blob (copies of shared files)
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
    db.catch(() => databases.delete(name));
    databases.set(name, db);
  }
  return db;
}

function run<T>(
  db: IDBDatabase,
  store: "local" | "cache",
  mode: IDBTransactionMode,
  fn: (s: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const request = fn(db.transaction(store, mode).objectStore(store));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/** Downloads in flight, keyed by database and id. Shared by every mount of the bookings screen. */
const pending = new Map<string, Promise<Blob | undefined>>();

/** Why a file cannot be added, in the interface's words; undefined when it can. */
export function fileProblem(file: File): string | undefined {
  if (!VOUCHER_TYPES.includes(file.type)) return "画像（PNG・JPEG・WebP・GIF）か PDF を選ぶ。";
  if (file.size > VOUCHER_FILE_MAX) return "8MB までのファイルを選ぶ。";
  return undefined;
}

export function useVouchers(trip: string) {
  const dbName = storageKey(trip, "vouchers");
  const listKey = `${dbName}:list`;
  const [mode, setMode] = useState<SyncMode>("loading");
  const [reason, setReason] = useState<LocalReason>("no-worker");
  const [list, setList] = useState<VoucherMeta[]>([]);
  const db = useMemo(() => openDb(dbName), [dbName]);

  const localList = useCallback(
    async () =>
      (await run<LocalRecord[]>(await db, "local", "readonly", (s) => s.getAll()))
        .map((r) => r.meta)
        .sort((a, b) => a.addedAt.localeCompare(b.addedAt)),
    [db],
  );

  /**
   * The device copy of a shared file, downloaded and kept when missing. Calls for the same id
   * share one download, so syncCache and the screen never fetch the same file twice.
   */
  const copy = useCallback(
    (id: string) => {
      const key = `${dbName}/${id}`;
      let job = pending.get(key);
      if (!job) {
        job = (async () => {
          // 端末に保存できなくても（容量の超過、プライベートブラウズ）、取得したファイルはいま開ける。
          const store = await db.catch(() => undefined);
          const have =
            store &&
            (await run<Blob | undefined>(store, "cache", "readonly", (s) => s.get(id)).catch(
              () => undefined,
            ));
          if (have) return have;
          const response = await fetch(apiUrl(`${ENDPOINT}/${id}/file`), { cache: "no-store" });
          if (!response.ok) return undefined;
          const blob = await response.blob();
          if (store) {
            await run(store, "cache", "readwrite", (s) => s.put(blob, id)).catch(() => undefined);
          }
          return blob;
        })().finally(() => pending.delete(key));
        pending.set(key, job);
      }
      return job;
    },
    [db, dbName],
  );

  /** Keeps a copy of every shared file on this device, and drops copies of removed ones. */
  const syncCache = useCallback(
    async (shared: VoucherMeta[]) => {
      const store = await db;
      const have = (await run(store, "cache", "readonly", (s) => s.getAllKeys())) as string[];
      const files = shared.filter((v) => v.kind === "file").map((v) => v.id);
      for (const id of have.filter((k) => !files.includes(k))) {
        await run(store, "cache", "readwrite", (s) => s.delete(id));
      }
      // 1 件が取れなくても（通信が途切れたなど）、続きのファイルは取りに行く。
      for (const id of files.filter((k) => !have.includes(k))) {
        await copy(id).catch(() => undefined);
      }
    },
    [db, copy],
  );

  const adopt = useCallback(
    (shared: VoucherMeta[]) => {
      setMode("shared");
      setList(shared);
      writeJson(listKey, shared);
      void syncCache(shared).catch(() => undefined);
    },
    [listKey, syncCache],
  );

  useSharedRefresh(
    useCallback(async (): Promise<State> => {
      try {
        const { ok, status, isJson, value } = await getJson(ENDPOINT);
        if (ok && isVoucherList(value)) return { mode: "shared", list: value };
        const denied = status === 403 && isJson;
        return {
          mode: "local",
          list: await localList(),
          reason: denied ? "no-access" : "no-worker",
        };
      } catch {
        const cached = readJson(listKey, isVoucherList);
        return cached
          ? { mode: "offline", list: cached }
          : { mode: "local", list: await localList(), reason: "no-worker" };
      }
    }, [listKey, localList]),
    useCallback(
      (next: State) => {
        if (next.mode === "shared") return adopt(next.list);
        setMode(next.mode);
        setList(next.list);
        if (next.reason) setReason(next.reason);
      },
      [adopt],
    ),
  );

  /** Adds a link or a file. Resolves to false when it could not be saved. */
  const add = async (
    booking: string,
    label: string,
    item: { url: string } | { file: File },
  ): Promise<boolean> => {
    try {
      if (mode === "local") {
        const record: LocalRecord =
          "url" in item
            ? { meta: { ...newVoucherBase(booking, label), kind: "link", url: item.url } }
            : {
                meta: {
                  ...newVoucherBase(booking, label),
                  kind: "file",
                  name: item.file.name,
                  type: item.file.type,
                  size: item.file.size,
                },
                blob: item.file,
              };
        await run(await db, "local", "readwrite", (s) => s.put(record, record.meta.id));
        setList(await localList());
        return true;
      }
      if (mode !== "shared") return false;
      const value =
        "url" in item
          ? await send(ENDPOINT, {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ booking, label, url: item.url }),
            })
          : await send(
              `${ENDPOINT}/file?${new URLSearchParams({ booking, label, name: item.file.name }).toString()}`,
              { method: "POST", headers: { "content-type": item.file.type }, body: item.file },
            );
      if (!isVoucherList(value)) return false;
      adopt(value);
      return true;
    } catch {
      return false;
    }
  };

  const remove = async (id: string): Promise<boolean> => {
    try {
      if (mode === "local") {
        await run(await db, "local", "readwrite", (s) => s.delete(id));
        setList(await localList());
        return true;
      }
      if (mode !== "shared") return false;
      const value = await send(`${ENDPOINT}/${id}`, { method: "DELETE" });
      if (!isVoucherList(value)) return false;
      adopt(value);
      return true;
    } catch {
      return false;
    }
  };

  /** The file itself: from this device when there is a copy, else from the Worker. */
  const file = async (voucher: VoucherMeta): Promise<Blob | undefined> => {
    if (mode !== "local") return copy(voucher.id);
    return (
      await run<LocalRecord | undefined>(await db, "local", "readonly", (s) => s.get(voucher.id))
    )?.blob;
  };

  return { mode, reason, list, add, remove, file };
}

export type Vouchers = ReturnType<typeof useVouchers>;

/** 予約の画面の上に 1 回だけ出す、保存先の説明（Note で出す）。 */
export function voucherNote({ mode, reason }: Vouchers): NoteContent | undefined {
  if (mode === "shared")
    return {
      kind: "shared",
      text: "バウチャー・QR は同行者全員で共有",
      sub: "見られるのはサインインした同行者だけ",
    };
  if (mode === "offline")
    return {
      kind: "offline",
      text: "通信がないため、保存済みのバウチャー・QR だけを表示",
      sub: "追加と削除は通信が戻ってから",
    };
  if (mode === "local" && reason === "no-access")
    return {
      kind: "local",
      text: "バウチャー・QR はこの端末にだけ保存",
      sub: "閲覧制限を設定すると全員で共有できる",
    };
  if (mode === "local") return { kind: "local", text: "バウチャー・QR はこの端末にだけ保存" };
  return undefined;
}
