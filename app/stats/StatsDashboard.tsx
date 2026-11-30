"use client";
// 로또 번호 통계 대시보드 — 기간을 고르면 요약·용지 히트맵·구간별·타점 패턴표·번호별 목록이 함께 바뀐다.
// 데이터는 서버(page.tsx)가 최근 100회와 전 회차 미출현 기간을 계산해 넘긴다.

import { useState } from "react";
import Link from "next/link";
import NumberBall from "../components/NumberBall";
import {
  ZONES,
  countByNumber,
  topNumbers,
  zoneColor,
  zoneStats,
  type Gap,
  type MiniDraw,
} from "@/lib/lotto-stats";

const PERIODS = [10, 20, 50, 100] as const;

const card = "rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 sm:p-5";
const h2 = "text-base font-bold text-slate-800";

export default function StatsDashboard({
  recent,
  gaps,
  defaultPeriod = 50,
}: {
  recent: MiniDraw[]; // 최신순, 최대 100회
  gaps: Gap[]; // 1~45번, 전 회차 기준
  defaultPeriod?: number;
}) {
  // 기본 기간: defaultPeriod 이하 중 데이터가 충분한 가장 긴 기간(데이터가 아주 적으면 있는 만큼)
  const initial = [...PERIODS].reverse().find((p) => p <= defaultPeriod && p <= recent.length) ?? recent.length;
  const [period, setPeriod] = useState<number>(initial);
  const draws = recent.slice(0, period);
  const n = draws.length;
  const counts = countByNumber(draws);
  const expected = (n * 6) / 45;
  const maxCount = Math.max(1, ...counts.slice(1));
  const hot = topNumbers(counts, 6, "high", 8);
  const zeros = Array.from({ length: 45 }, (_, i) => i + 1).filter((x) => counts[x] === 0);
  const cold = zeros.length > 0 ? zeros : topNumbers(counts, 6, "low", 8);
  const longGap = [...gaps].sort((a, b) => b.gap - a.gap || a.n - b.n).slice(0, 6);
  const zones = zoneStats(counts);
  const first = draws[n - 1];
  const last = draws[0];
  const gapOf = (x: number) => gaps[x - 1];

  return (
    <div className="space-y-6">
      {/* 기간 선택 */}
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-slate-500">기간</span>
        {PERIODS.filter((p) => p <= recent.length || p === PERIODS[0]).map((p) => (
          <button
            key={p}
            onClick={() => setPeriod(Math.min(p, recent.length))}
            className={`rounded-full px-3 py-1.5 text-sm transition ${
              period === Math.min(p, recent.length)
                ? "bg-indigo-600 text-white"
                : "bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300"
            }`}
          >
            최근 {p}회
          </button>
        ))}
        {first && last && (
          <span className="w-full text-xs text-slate-400 sm:w-auto">
            제{first.no}회({first.date}) ~ 제{last.no}회({last.date})
          </span>
        )}
      </div>

      {/* 요약 */}
      <div className="grid gap-3 sm:grid-cols-3">
        <section className={card}>
          <h2 className="text-sm font-bold text-slate-700">🔥 많이 나온 번호</h2>
          <p className="mt-0.5 text-xs text-slate-400">최근 {n}회 · 번호당 평균 {expected.toFixed(1)}회</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {hot.map((x) => (
              <li key={x} className="flex flex-col items-center gap-0.5">
                <NumberBall n={x} size="sm" />
                <span className="text-xs tabular-nums text-slate-500">{counts[x]}회</span>
              </li>
            ))}
          </ul>
        </section>
        <section className={card}>
          <h2 className="text-sm font-bold text-slate-700">
            🧊 {zeros.length > 0 ? "한 번도 안 나온 번호" : "적게 나온 번호"}
          </h2>
          <p className="mt-0.5 text-xs text-slate-400">최근 {n}회 기준</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {cold.slice(0, 8).map((x) => (
              <li key={x} className="flex flex-col items-center gap-0.5">
                <NumberBall n={x} size="sm" />
                <span className="text-xs tabular-nums text-slate-500">{counts[x]}회</span>
              </li>
            ))}
          </ul>
          {cold.length > 8 && (
            <p className="mt-2 text-xs text-slate-400">
              외 {cold.slice(8).join("·")}번
            </p>
          )}
        </section>
        <section className={card}>
          <h2 className="text-sm font-bold text-slate-700">⏳ 오래 안 나온 번호</h2>
          <p className="mt-0.5 text-xs text-slate-400">전 회차 기준 · 마지막 출현 뒤 지난 회차</p>
          <ul className="mt-3 flex flex-wrap gap-2">
            {longGap.map((g) => (
              <li key={g.n} className="flex flex-col items-center gap-0.5">
                <NumberBall n={g.n} size="sm" />
                <span className="text-xs tabular-nums text-slate-500">{g.gap}회째</span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* 로또 용지 히트맵 */}
      <section className={card}>
        <h2 className={h2}>로또 용지로 본 출현 횟수</h2>
        <p className="mt-1 text-sm text-slate-500">
          실제 로또 용지처럼 7칸씩 놓고, 최근 {n}회 동안 많이 나온 번호일수록 진하게 칠했습니다.
        </p>
        <div className="mx-auto mt-4 grid max-w-md grid-cols-7 gap-1.5">
          {Array.from({ length: 45 }, (_, i) => i + 1).map((x) => {
            const t = counts[x] / maxCount; // 0~1
            return (
              <div
                key={x}
                className="flex aspect-square flex-col items-center justify-center rounded-md ring-1 ring-slate-200"
                style={{ backgroundColor: `rgba(79, 70, 229, ${0.06 + t * 0.84})` }}
                title={`${x}번: ${counts[x]}회`}
              >
                <span className={`text-sm font-bold ${t > 0.55 ? "text-white" : "text-slate-800"}`}>{x}</span>
                <span className={`text-[10px] tabular-nums ${t > 0.55 ? "text-indigo-100" : "text-slate-500"}`}>
                  {counts[x]}
                </span>
              </div>
            );
          })}
        </div>
        <div className="mx-auto mt-3 flex max-w-md items-center gap-2 text-xs text-slate-400">
          <span>적게</span>
          <span
            className="h-2 flex-1 rounded-full"
            style={{ background: "linear-gradient(to right, rgba(79,70,229,0.06), rgba(79,70,229,0.9))" }}
          />
          <span>많이</span>
        </div>
      </section>

      {/* 구간별 */}
      <section className={card}>
        <h2 className={h2}>구간별 출현</h2>
        <p className="mt-1 text-sm text-slate-500">
          공 색깔 구간별로 나온 횟수입니다. 41~45는 번호가 5개뿐이라 번호당 평균으로 비교합니다(기대값{" "}
          {expected.toFixed(1)}회).
        </p>
        <ul className="mt-4 space-y-2.5">
          {zones.map((z) => {
            const ratio = expected > 0 ? z.perNumber / expected : 0;
            return (
              <li key={z.label} className="text-sm">
                <div className="flex items-baseline justify-between gap-2">
                  <span className="font-medium text-slate-700">
                    <span className="mr-1.5 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: z.color }} />
                    {z.label}
                  </span>
                  <span className="tabular-nums text-slate-500">
                    {z.count}회 · 번호당 {z.perNumber.toFixed(1)}회
                    <span className={ratio >= 1 ? "text-indigo-600" : "text-rose-500"}>
                      {" "}
                      ({ratio >= 1 ? "+" : ""}
                      {Math.round((ratio - 1) * 100)}%)
                    </span>
                  </span>
                </div>
                <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.min(100, (ratio / 1.6) * 100)}%`, background: z.color }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
        <p className="mt-2 text-xs text-slate-400">괄호 안은 기대값(모든 번호가 똑같이 나올 때) 대비 차이입니다.</p>
      </section>

      {/* 타점 패턴표 */}
      <section className={card}>
        <h2 className={h2}>회차별 타점 패턴표</h2>
        <p className="mt-1 text-sm text-slate-500">
          한 줄이 한 회차입니다(위가 최신, 왼쪽 숫자는 회차). 당첨번호는 색 점, 보너스 번호는 빈 원으로
          찍었습니다. 세로로 점이 몰린 줄이 그 기간에 자주 나온 번호입니다.
        </p>
        <div className="mt-3">
          <DotChart draws={draws} />
        </div>
      </section>

      {/* 번호별 목록 */}
      <section className={card}>
        <h2 className={h2}>번호별 출현 횟수와 미출현 기간</h2>
        <p className="mt-1 text-sm text-slate-500">
          최근 {n}회 출현 횟수가 많은 순입니다. 오른쪽 숫자는 전 회차 기준 마지막 출현 뒤 지난 회차 수입니다.
        </p>
        <ul className="mt-3 space-y-1.5">
          {Array.from({ length: 45 }, (_, i) => i + 1)
            .sort((a, b) => counts[b] - counts[a] || a - b)
            .map((x) => {
              const g = gapOf(x);
              return (
                <li key={x} className="flex items-center gap-3">
                  <NumberBall n={x} size="sm" />
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full bg-indigo-500"
                      style={{ width: `${(counts[x] / maxCount) * 100}%` }}
                    />
                  </div>
                  <span className="w-10 shrink-0 text-right text-sm tabular-nums text-slate-600">{counts[x]}회</span>
                  <span className="w-24 shrink-0 whitespace-nowrap text-right text-xs tabular-nums text-slate-400">
                    {g.gap === 0 ? "이번 회차 출현" : g.lastNo === null ? "기록 없음" : `${g.gap}회째 안 나옴`}
                  </span>
                </li>
              );
            })}
        </ul>
        <p className="mt-3 text-xs text-slate-400">
          회차별 당첨번호는{" "}
          <Link href="/lotto/list" className="text-indigo-600 hover:underline">
            회차별 당첨번호 전체보기
          </Link>
          에서 확인할 수 있어요.
        </p>
      </section>
    </div>
  );
}

// 회차 × 번호 점 그래프(SVG). 휴대폰에서는 가로로 밀어 볼 수 있게 최소 폭을 둔다.
function DotChart({ draws }: { draws: MiniDraw[] }) {
  const cell = 12;
  const left = 38; // 회차 라벨 폭
  const top = 26; // 번호 라벨 높이
  const w = left + cell * 45;
  const h = top + cell * draws.length + 4;
  const x = (num: number) => left + (num - 0.5) * cell;
  const y = (row: number) => top + (row + 0.5) * cell;
  const labelEvery = draws.length > 50 ? 10 : draws.length > 20 ? 5 : draws.length > 10 ? 2 : 1;

  return (
    <svg
      viewBox={`0 0 ${w} ${h}`}
      className="block w-full"
      role="img"
      aria-label={`최근 ${draws.length}회 당첨번호 타점 패턴표`}
    >
      {/* 구간 배경 띠 */}
      {ZONES.map((z) => (
        <rect
          key={z.label}
          x={left + (z.from - 1) * cell}
          y={top}
          width={(z.to - z.from + 1) * cell}
          height={cell * draws.length}
          fill={z.color}
          opacity={0.07}
        />
      ))}
      {/* 번호 라벨과 구간 색 막대 */}
      {ZONES.map((z) => (
        <rect key={`bar-${z.label}`} x={left + (z.from - 1) * cell} y={top - 5} width={(z.to - z.from + 1) * cell} height={3} fill={z.color} />
      ))}
      {Array.from({ length: 45 }, (_, i) => i + 1)
        .filter((num) => num === 1 || num % 5 === 0)
        .map((num) => (
          <text key={num} x={x(num)} y={top - 9} textAnchor="middle" fontSize={13} fill="#64748b">
            {num}
          </text>
        ))}
      {/* 5칸마다 세로 보조선 */}
      {Array.from({ length: 8 }, (_, i) => (i + 1) * 5).map((num) => (
        <line key={num} x1={left + num * cell} x2={left + num * cell} y1={top} y2={top + cell * draws.length} stroke="#e2e8f0" strokeWidth={0.6} />
      ))}
      {draws.map((d, row) => (
        <g key={d.no}>
          {row % labelEvery === 0 && (
            <>
              <text x={left - 4} y={y(row) + 4} textAnchor="end" fontSize={12} fill="#64748b">
                {d.no}
              </text>
              <line x1={left} x2={w} y1={y(row)} y2={y(row)} stroke="#f1f5f9" strokeWidth={0.6} />
            </>
          )}
          {d.nums.map((num) => (
            <circle key={num} cx={x(num)} cy={y(row)} r={cell * 0.46} fill={zoneColor(num)}>
              <title>{`${d.no}회 ${num}번`}</title>
            </circle>
          ))}
          <circle cx={x(d.bonus)} cy={y(row)} r={cell * 0.32} fill="none" stroke={zoneColor(d.bonus)} strokeWidth={1.6}>
            <title>{`${d.no}회 보너스 ${d.bonus}번`}</title>
          </circle>
        </g>
      ))}
    </svg>
  );
}
