// 번호 통계 페이지(/stats)용 순수 계산 함수.
// 서버(page.tsx)와 클라이언트(StatsDashboard.tsx)가 같이 쓴다. 외부 데이터·부수효과 없음.

import type { LottoDraw } from "./lotto-data";

/** 화면에 넘기는 가벼운 회차 데이터 */
export type MiniDraw = {
  no: number;
  date: string;
  nums: number[]; // 당첨번호 6개(오름차순)
  bonus: number;
};

export function toMini(d: LottoDraw): MiniDraw {
  return { no: d.drwNo, date: d.drwNoDate, nums: [...d.numbers].sort((a, b) => a - b), bonus: d.bonus };
}

/** 번호 구간(공 색 기준) */
export const ZONES = [
  { label: "1~10", from: 1, to: 10, color: "#facc15" },
  { label: "11~20", from: 11, to: 20, color: "#3b82f6" },
  { label: "21~30", from: 21, to: 30, color: "#ef4444" },
  { label: "31~40", from: 31, to: 40, color: "#6b7280" },
  { label: "41~45", from: 41, to: 45, color: "#22c55e" },
] as const;

export function zoneColor(n: number): string {
  return (ZONES.find((z) => n >= z.from && n <= z.to) ?? ZONES[0]).color;
}

/** 번호별 출현 횟수. 인덱스 = 번호(0은 비움), 보너스 제외 */
export function countByNumber(draws: MiniDraw[]): number[] {
  const c = new Array<number>(46).fill(0);
  for (const d of draws) for (const n of d.nums) c[n]++;
  return c;
}

export type ZoneStat = { label: string; color: string; size: number; count: number; perNumber: number };

export function zoneStats(counts: number[]): ZoneStat[] {
  return ZONES.map((z) => {
    const size = z.to - z.from + 1;
    let count = 0;
    for (let n = z.from; n <= z.to; n++) count += counts[n];
    return { label: z.label, color: z.color, size, count, perNumber: count / size };
  });
}

export type Gap = {
  n: number;
  /** 마지막으로 나온 뒤 지난 회차 수(최신 회차에 나왔으면 0) */
  gap: number;
  /** 마지막으로 나온 회차(한 번도 없으면 null) */
  lastNo: number | null;
};

/** 전 회차(순서 무관)로 번호별 미출현 기간을 구한다. 보너스는 출현으로 치지 않는다. */
export function gapsByNumber(all: MiniDraw[]): Gap[] {
  const latestNo = all.reduce((m, d) => Math.max(m, d.no), 0);
  const last = new Array<number | null>(46).fill(null);
  for (const d of all) for (const n of d.nums) if (last[n] === null || d.no > (last[n] as number)) last[n] = d.no;
  return Array.from({ length: 45 }, (_, i) => {
    const n = i + 1;
    const lastNo = last[n];
    return { n, lastNo, gap: lastNo === null ? latestNo : latestNo - lastNo };
  });
}

/** 횟수 기준 상위/하위 번호. 경계 동점은 함께 넣되 최대 max개까지 */
export function topNumbers(counts: number[], k: number, dir: "high" | "low", max = 9): number[] {
  const nums = Array.from({ length: 45 }, (_, i) => i + 1);
  nums.sort((a, b) => (dir === "high" ? counts[b] - counts[a] : counts[a] - counts[b]) || a - b);
  const edge = counts[nums[Math.min(k, nums.length) - 1]];
  const picked = nums.filter((n, i) => i < k || counts[n] === edge);
  return picked.slice(0, max);
}
