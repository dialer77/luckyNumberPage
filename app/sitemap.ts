import type { MetadataRoute } from "next";
import { ASSETS } from "@/lib/invest-data";
import { GUIDES } from "@/lib/guides";
import { SITE } from "@/lib/brand";
import { getLiveLatestNo } from "@/lib/lotto-live";
import { NOTABLE_ROUNDS, RECENT_INDEXED_ROUNDS } from "@/lib/lotto-index";
import { hasLivePriceSource } from "@/lib/real-prices";

// sitemap.xml 을 코드로 자동 생성 → 검색엔진이 핵심 페이지를 빠르게 수집.
// 하루마다 재생성해 새 회차(cron 갱신분)를 자동으로 색인에 포함.
export const revalidate = 86400;

const BASE_URL = SITE.url;

const ROUND1_UTC = Date.UTC(2002, 11, 7); // 1회차 추첨일 2002-12-07(토)
const WEEK = 7 * 24 * 3600 * 1000;

// 회차 상세는 "최근 N회 + 기록 회차"만 sitemap에 노출한다(lib/lotto-index.ts).
// 이유(2026-08 서치콘솔): 전 1232회를 올렸더니 신생 도메인의 적은 크롤링
// 예산 탓에 1,249개가 "발견됨-색인 안 됨"으로 보류 → 사이트 품질 신호가
// 깎임. 2026-11부터는 이 범위 밖 회차 페이지에 noindex 도 붙인다.
// (과거 회차 페이지는 그대로 살아있어 직접 접속·회차검색으로 접근 가능)

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  // 최신 회차 번호는 Upstash에서, 실패하면 날짜로 추정해 폴백.
  let latestNo: number;
  try {
    latestNo = await getLiveLatestNo();
  } catch {
    latestNo = Math.floor((Date.now() - ROUND1_UTC) / WEEK); // 보수적 추정
  }
  const latestDrawDate = new Date(ROUND1_UTC + (latestNo - 1) * WEEK);

  // 내용이 바뀌는 페이지는 실제 갱신일을 알려 재크롤링을 유도.
  // 회차 데이터로 그려지는 페이지 = 최신 추첨일, 신뢰 페이지 = 개정일.
  const STATIC_UPDATED: Record<string, Date> = {
    "/lotto": latestDrawDate,
    "/lotto/list": latestDrawDate,
    "/lotto/trends": latestDrawDate,
    "/lotto/what-if": latestDrawDate,
    "/calc/prize": latestDrawDate,
    "/calc/year-end-tax": new Date("2026-12-05"),
    "/calc/annual-leave": new Date("2026-12-05"),
    "/calc/resignation": new Date("2026-12-05"),
    "/calc/salary-table": new Date("2026-12-05"),
    "/stats": latestDrawDate,
    "/about": new Date("2026-11-24"),
    "/calc/salary-rank": new Date("2026-11-24"),
    "/calc/salary-by-age": new Date("2026-11-24"),
    "/calc/prize-table": new Date("2026-11-24"),
    "/calc/savings-table": new Date("2026-11-24"),
    "/calc/severance-table": new Date("2026-11-24"),
    "/data-sources": new Date("2026-11-24"),
    "/contact": new Date("2026-10-19"),
    "/privacy": new Date("2026-11-24"),
    "/terms": new Date("2026-11-24"),
  };

  const staticPages = [
    "",
    "/lotto",
    "/lotto/my",
    "/lotto/list",
    "/lotto/trends",
    "/lotto/what-if",
    "/stats",
    "/invest",
    "/invest/dividend",
    "/calc",
    "/calc/prize",
    "/calc/prize-table",
    "/calc/compound",
    "/calc/salary",
    "/calc/year-end-tax",
    "/calc/take-home",
    "/calc/salary-table",
    "/calc/savings",
    "/calc/savings-table",
    "/calc/inflation",
    "/calc/loan",
    "/calc/average",
    "/calc/severance",
    "/calc/severance-table",
    "/calc/annual-leave",
    "/calc/resignation",
    "/calc/salary-rank",
    "/calc/salary-by-age",
    "/guide",
    "/about",
    "/data-sources",
    "/contact",
    "/privacy",
    "/terms",
  ].map((path) => ({
    url: `${BASE_URL}${path}`,
    lastModified: STATIC_UPDATED[path] ?? new Date("2026-07-17"),
  }));

  // 회차별 상세 페이지 — 최근 N회 + 기록 회차만 sitemap에 노출(크롤링 예산 집중).
  const firstDraw = Math.max(1, latestNo - RECENT_INDEXED_ROUNDS + 1);
  const drawNos = [
    ...[...NOTABLE_ROUNDS].filter((n) => n < firstDraw).sort((a, b) => a - b),
    ...Array.from({ length: latestNo - firstDraw + 1 }, (_, i) => firstDraw + i),
  ];
  const drawPages = drawNos.map((n) => ({
    url: `${BASE_URL}/lotto/${n}`,
    lastModified: new Date(ROUND1_UTC + (n - 1) * WEEK),
  }));

  // 자산별 "그때샀으면" 페이지 — 실시세 소스가 없는 자산(noindex)은 제외
  const assetPages = ASSETS.filter((a) => hasLivePriceSource(a.key)).map((a) => ({
    url: `${BASE_URL}/invest/${a.key}`,
    lastModified: new Date("2026-07-17"),
  }));

  // 가이드 글
  const guidePages = GUIDES.map((g) => ({
    url: `${BASE_URL}/guide/${g.slug}`,
    lastModified: new Date(g.updated),
  }));

  return [...staticPages, ...drawPages, ...assetPages, ...guidePages];
}
