"use client";
// 회차별 추이 대시보드 — 기간을 고르면 요약 숫자와 그래프 3개가 함께 바뀐다.
// 기본은 최근 1년(52회). 서버(page.tsx)가 전 회차를 가벼운 배열로 넘긴다.

import { useState } from "react";
import TrendChart, { type TrendPoint } from "./TrendChart";
import { DRAW_BASELINE } from "@/lib/lotto-data";

/** [회차, 추첨일, 1등 1게임당 당첨금, 1등 당첨자 수, 당첨번호 합계] — 회차 오름차순 */
export type TrendRow = [number, string, number, number, number];

const PRESETS = [
  { key: "26", label: "6개월", count: 26 },
  { key: "52", label: "1년", count: 52 },
  { key: "104", label: "2년", count: 104 },
  { key: "260", label: "5년", count: 260 },
  { key: "520", label: "10년", count: 520 },
  { key: "all", label: "전체", count: Infinity },
] as const;

function krw(v: number): string {
  const eok = Math.floor(v / 100_000_000);
  const man = Math.floor((v % 100_000_000) / 10_000);
  const parts: string[] = [];
  if (eok > 0) parts.push(`${eok.toLocaleString()}억`);
  if (man > 0) parts.push(`${man.toLocaleString()}만`);
  return (parts.join(" ") || "0") + "원";
}

const card = "rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 sm:p-5";

export default function TrendsDashboard({ rows, defaultKey = "52" }: { rows: TrendRow[]; defaultKey?: string }) {
  const firstNo = rows[0]?.[0] ?? 1;
  const lastNo = rows[rows.length - 1]?.[0] ?? 1;
  const [key, setKey] = useState<string>(defaultKey);
  const [from, setFrom] = useState<number>(Math.max(firstNo, lastNo - 51));
  const [to, setTo] = useState<number>(lastNo);

  let view: TrendRow[];
  if (key === "custom") {
    const lo = Math.max(firstNo, Math.min(from, to));
    const hi = Math.min(lastNo, Math.max(from, to));
    view = rows.filter((r) => r[0] >= lo && r[0] <= hi);
  } else {
    const p = PRESETS.find((x) => x.key === key) ?? PRESETS[1];
    view = p.count === Infinity ? rows : rows.slice(-p.count);
  }
  if (view.length === 0) view = rows.slice(-1);

  const n = view.length;
  const prizePts: TrendPoint[] = view.map((r) => ({ drwNo: r[0], date: r[1], value: r[2] }));
  const winnerPts: TrendPoint[] = view.map((r) => ({ drwNo: r[0], date: r[1], value: r[3] }));
  const sumPts: TrendPoint[] = view.map((r) => ({ drwNo: r[0], date: r[1], value: r[4] }));

  // 1등이 없던(이월) 회차는 당첨금 0이라 평균에서 뺀다
  const withWinner = view.filter((r) => r[3] > 0);
  const avgPrize = Math.round(withWinner.reduce((s, r) => s + r[2], 0) / (withWinner.length || 1));
  const avgWinner = Math.round((view.reduce((s, r) => s + r[3], 0) / n) * 10) / 10;
  const avgSum = Math.round((view.reduce((s, r) => s + r[4], 0) / n) * 10) / 10;
  const maxPrize = view.reduce((a, b) => (b[2] > a[2] ? b : a), view[0]);
  const minPrize = withWinner.length ? withWinner.reduce((a, b) => (b[2] < a[2] ? b : a), withWinner[0]) : null;
  const maxWinner = view.reduce((a, b) => (b[3] > a[3] ? b : a), view[0]);
  const noWinner = n - withWinner.length;

  function pick(k: string) {
    setKey(k);
    if (k !== "custom") return;
    // 직접 지정을 처음 열면 지금 보이는 구간을 그대로 채워 둔다
    setFrom(view[0][0]);
    setTo(view[n - 1][0]);
  }

  const chip = (active: boolean) =>
    `rounded-full px-3 py-1.5 text-sm transition ${
      active ? "bg-indigo-600 text-white" : "bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300"
    }`;
  const numInput =
    "w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-sm tabular-nums outline-none focus:border-indigo-400";

  return (
    <div className="space-y-6">
      {/* 기간 선택 */}
      <div className={card}>
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-slate-700">기간</span>
          {PRESETS.map((p) => (
            <button key={p.key} onClick={() => pick(p.key)} className={chip(key === p.key)}>
              {p.label}
              {p.count !== Infinity && <span className="ml-1 text-xs opacity-70">{p.count}회</span>}
            </button>
          ))}
          <button onClick={() => pick("custom")} className={chip(key === "custom")}>
            직접 지정
          </button>
        </div>
        {key === "custom" && (
          <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-600">
            <label className="flex items-center gap-1.5">
              제
              <input
                type="number"
                className={numInput}
                value={from}
                min={firstNo}
                max={lastNo}
                onChange={(e) => setFrom(Number(e.target.value) || firstNo)}
                aria-label="시작 회차"
              />
              회
            </label>
            <span>~</span>
            <label className="flex items-center gap-1.5">
              제
              <input
                type="number"
                className={numInput}
                value={to}
                min={firstNo}
                max={lastNo}
                onChange={(e) => setTo(Number(e.target.value) || lastNo)}
                aria-label="끝 회차"
              />
              회
            </label>
          </div>
        )}
        <p className="mt-2 text-xs text-slate-400">
          제{view[0][0]}회({view[0][1]}) ~ 제{view[n - 1][0]}회({view[n - 1][1]}) · {n.toLocaleString()}회
        </p>
      </div>

      {/* 요약 */}
      <dl className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <dt className="text-slate-500">평균 1등 당첨금</dt>
          <dd className="mt-1 text-lg font-bold">{krw(avgPrize)}</dd>
        </div>
        <div className="rounded-xl bg-indigo-50 p-4 shadow-sm ring-1 ring-indigo-100">
          <dt className="text-slate-500">최고 1등 당첨금</dt>
          <dd className="mt-1 text-lg font-bold text-indigo-600">{krw(maxPrize[2])}</dd>
          <dd className="text-xs text-slate-400">{maxPrize[0]}회</dd>
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <dt className="text-slate-500">최저 1등 당첨금</dt>
          <dd className="mt-1 text-lg font-bold">{minPrize ? krw(minPrize[2]) : "-"}</dd>
          {minPrize && <dd className="text-xs text-slate-400">{minPrize[0]}회</dd>}
        </div>
        <div className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <dt className="text-slate-500">평균 1등 당첨자</dt>
          <dd className="mt-1 text-lg font-bold">{avgWinner}명</dd>
          <dd className="text-xs text-slate-400">
            최다 {maxWinner[0]}회 {maxWinner[3]}명{noWinner > 0 ? ` · 이월 ${noWinner}회` : ""}
          </dd>
        </div>
      </dl>

      {/* 차트 1: 1등 당첨금 */}
      <section className={card}>
        <h2 className="text-base font-bold text-slate-800">1등 1게임당 당첨금 추이</h2>
        <p className="mt-1 text-xs text-slate-500">
          회차별 1등 1인 당첨금. 판매액과 당첨자 수에 따라 크게 달라집니다. 점선은 이 기간 평균(
          {krw(avgPrize)}).
        </p>
        <div className="mt-3">
          <TrendChart data={prizePts} format="krw" baseline={{ value: avgPrize, label: "기간 평균" }} />
        </div>
      </section>

      {/* 차트 2: 1등 당첨자 수 */}
      <section className={card}>
        <h2 className="text-base font-bold text-slate-800">1등 당첨자 수 추이</h2>
        <p className="mt-1 text-xs text-slate-500">
          회차별 1등 당첨자 수. 당첨자가 많을수록 1인당 당첨금은 줄어듭니다. 점선은 이 기간 평균({avgWinner}명).
        </p>
        <div className="mt-3">
          <TrendChart
            data={winnerPts}
            format="count"
            accent="#0ea5e9"
            baseline={{ value: avgWinner, label: "기간 평균" }}
          />
        </div>
      </section>

      {/* 차트 3: 당첨번호 합계 */}
      <section className={card}>
        <h2 className="text-base font-bold text-slate-800">당첨번호 합계 추이</h2>
        <p className="mt-1 text-xs text-slate-500">
          회차별 당첨번호 6개의 합계. 점선은 이론상 평균({DRAW_BASELINE.sum}), 이 기간 실제 평균은 {avgSum}입니다.
        </p>
        <div className="mt-3">
          <TrendChart
            data={sumPts}
            format="sum"
            accent="#10b981"
            baseline={{ value: DRAW_BASELINE.sum, label: `이론 평균 ${DRAW_BASELINE.sum}` }}
          />
        </div>
      </section>
    </div>
  );
}
