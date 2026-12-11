import { DatabaseSync } from "node:sqlite";
import fs from "node:fs";
import path from "node:path";

// 로컬 키-값 저장소 (SQLite 파일 하나). 미니PC 자체 호스팅용 — Upstash Redis 대신 쓴다.
// lib/redis.ts 의 KV 인터페이스(get/set/del/mget)만 흉내 낸다.
// 값은 JSON 문자열로 저장 (@upstash/redis 와 같은 방식이라 옮겨 온 데이터를 그대로 읽는다).
// WAL 모드라 서비스 중인 서버와 다른 사본의 빌드가 같은 파일을 동시에 써도 된다.

type SetOpts = { ex?: number; nx?: boolean };

function decode<T>(v: string): T {
  try {
    return JSON.parse(v) as T;
  } catch {
    return v as T;
  }
}

export class LocalKV {
  private db: DatabaseSync;

  constructor(file: string) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec(
      "PRAGMA journal_mode=WAL; PRAGMA busy_timeout=10000; PRAGMA synchronous=NORMAL;" +
        "CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER)",
    );
  }

  async get<T>(key: string): Promise<T | null> {
    const row = this.db.prepare("SELECT v, exp FROM kv WHERE k = ?").get(key) as
      | { v: string; exp: number | null }
      | undefined;
    if (!row) return null;
    if (row.exp != null && row.exp <= Date.now()) return null;
    return decode<T>(row.v);
  }

  async set(key: string, value: unknown, opts: SetOpts = {}): Promise<"OK" | null> {
    const v = typeof value === "string" ? value : JSON.stringify(value);
    const exp = opts.ex ? Date.now() + opts.ex * 1000 : null;
    if (opts.nx) {
      // 없거나 만료된 경우에만 쓴다
      const r = this.db
        .prepare(
          "INSERT INTO kv (k, v, exp) VALUES (?, ?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v, exp = excluded.exp WHERE kv.exp IS NOT NULL AND kv.exp <= ?",
        )
        .run(key, v, exp, Date.now());
      return Number(r.changes) > 0 ? "OK" : null;
    }
    this.db.prepare("INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)").run(key, v, exp);
    return "OK";
  }

  async del(...keys: string[]): Promise<number> {
    let n = 0;
    const st = this.db.prepare("DELETE FROM kv WHERE k = ?");
    for (const k of keys) n += Number(st.run(k).changes);
    return n;
  }

  async mget<T extends unknown[]>(...keys: string[]): Promise<T> {
    return (await Promise.all(keys.map((k) => this.get(k)))) as T;
  }
}
