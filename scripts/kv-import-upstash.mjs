// Upstash Redis → 로컬 SQLite(LOCAL_KV_PATH) 로 전부 복사 (lib/kv-local.ts 와 같은 형식).
//
//   UPSTASH_REDIS_REST_URL=... UPSTASH_REDIS_REST_TOKEN=... node scripts/kv-import-upstash.mjs <kv.sqlite>
//
// 만료(TTL)가 있는 캐시 키는 남은 시간 그대로 옮긴다. 이미 있는 키는 덮어쓴다.
import { DatabaseSync } from "node:sqlite";

const URL_ = (process.env.UPSTASH_REDIS_REST_URL || process.env.KV_REST_API_URL || "").trim();
const TOKEN = (process.env.UPSTASH_REDIS_REST_TOKEN || process.env.KV_REST_API_TOKEN || "").trim();
const out = process.argv[2];
if (!URL_ || !TOKEN || !out) {
  console.error("사용법: UPSTASH_REDIS_REST_URL·_TOKEN 설정 후 node scripts/kv-import-upstash.mjs <kv.sqlite>");
  process.exit(1);
}

async function cmd(args) {
  const res = await fetch(URL_, {
    method: "POST",
    headers: { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" },
    body: JSON.stringify(args),
  });
  const j = await res.json();
  if (!res.ok || j.error) throw new Error(`Upstash 오류: ${j.error || res.status}`);
  return j.result;
}

const keys = [];
let cursor = "0";
do {
  const [next, batch] = await cmd(["SCAN", cursor, "COUNT", "1000"]);
  keys.push(...batch);
  cursor = String(next);
} while (cursor !== "0");

const db = new DatabaseSync(out);
db.exec(
  "PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL, exp INTEGER)",
);
const put = db.prepare("INSERT OR REPLACE INTO kv (k, v, exp) VALUES (?, ?, ?)");

let n = 0;
for (let i = 0; i < keys.length; i += 100) {
  const slice = keys.slice(i, i + 100);
  const vals = await cmd(["MGET", ...slice]);
  const ttls = await Promise.all(slice.map((k) => cmd(["PTTL", k])));
  const now = Date.now();
  db.exec("BEGIN");
  slice.forEach((k, j) => {
    if (vals[j] == null) return; // 문자열이 아닌 키·사이에 지워진 키
    put.run(k, vals[j], ttls[j] > 0 ? now + ttls[j] : null);
    n++;
  });
  db.exec("COMMIT");
}
db.close();
console.log(`키 ${keys.length}개 중 ${n}개 복사 → ${out}`);
