import { Redis } from "@upstash/redis";
import { LocalKV } from "./kv-local";

// 사이트 데이터 저장소 (로또 회차·시세 캐시).
//   · LOCAL_KV_PATH 가 있으면 → 로컬 SQLite 파일 (미니PC 자체 호스팅, 2026-12-11~)
//   · 아니면 Upstash Redis (Vercel 예비 배포)
//   · 둘 다 없으면 null → 로또·시세는 내장 데이터로 폴백 (DB 없이도 빌드·배포됨)
//
// Upstash 는 Vercel 통합 방식에 따라 변수 이름이 두 가지라서 둘 다 인식:
//   · Upstash 네이티브 통합: UPSTASH_REDIS_REST_URL / _TOKEN
//   · Vercel KV(구) 통합:    KV_REST_API_URL / _TOKEN
//
// ⚠️ 이 파일은 서버 전용입니다. 클라이언트 컴포넌트에서 import 하지 마세요.

export interface KV {
  get<T>(key: string): Promise<T | null>;
  set(key: string, value: unknown, opts?: { ex?: number; nx?: boolean }): Promise<"OK" | null>;
  del(...keys: string[]): Promise<number>;
  mget<T extends unknown[]>(...keys: string[]): Promise<T>;
}

function upstash(url: string, token: string): KV {
  const r = new Redis({ url, token });
  return {
    get: (k) => r.get(k),
    set: async (k, v, o) => (await r.set(k, v, o as Parameters<Redis["set"]>[2])) as "OK" | null,
    del: (...k) => r.del(...k),
    mget: (...k) => r.mget(...k),
  };
}

function create(): KV | null {
  const local = process.env.LOCAL_KV_PATH;
  if (local) return new LocalKV(local);
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? upstash(url, token) : null;
}

export const redis = create();
