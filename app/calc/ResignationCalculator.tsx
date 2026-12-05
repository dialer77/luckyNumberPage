"use client";
// 퇴사하면 받는 돈 계산기. 계산은 전부 lib/resignation.ts 가 한다(퇴직금 식·퇴직소득세는 lib/severance.ts).

import { useState } from "react";
import Link from "next/link";
import { wonFull } from "@/lib/salary";
import {
  calcResignation,
  fmtService,
  BENEFIT_DAYS_TABLE,
  MONTHLY_STANDARD_HOURS,
  type QuitReason,
} from "@/lib/resignation";
import ShareButton from "@/app/components/ShareButton";
import { Card, NumberInput } from "./ui";

const MAN = 10_000;

type Form = {
  startDate: string;
  lastDay: string;
  wageMan: number; // 최근 3개월 월평균 임금(만원)
  bonusMan: number; // 최근 1년 상여금 합계(만원)
  leaveDays: number;
  ordinarySame: boolean; // 월 통상임금 = 월급
  ordinaryMan: number;
  includeLastSalary: boolean;
  age: number;
  disabled: boolean;
  prevMonths: number;
  reason: QuitReason;
};

const DEFAULT_FORM: Form = {
  startDate: "2024-02-27",
  lastDay: "2027-02-26",
  wageMan: 350,
  bonusMan: 0,
  leaveDays: 5,
  ordinarySame: true,
  ordinaryMan: 350,
  includeLastSalary: true,
  age: 32,
  disabled: false,
  prevMonths: 0,
  reason: "voluntary",
};

const REASONS: { key: QuitReason; label: string; desc: string }[] = [
  { key: "voluntary", label: "개인 사정", desc: "이직·휴식 등 스스로 그만둠" },
  { key: "involuntary", label: "비자발적", desc: "권고사직·계약만료·해고·폐업" },
  { key: "exception", label: "정당한 사유", desc: "자발적이지만 예외 사유 해당" },
];

export default function ResignationCalculator() {
  const [f, setF] = useState<Form>(DEFAULT_FORM);
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) =>
      setF((p) => ({ ...p, [k]: v }));

  const monthlyWage = f.wageMan * MAN;
  const r = calcResignation({
    startDate: f.startDate,
    lastDay: f.lastDay,
    monthlyWage,
    annualBonus: f.bonusMan * MAN,
    leaveDays: f.leaveDays,
    ordinaryMonthly: f.ordinarySame ? monthlyWage : f.ordinaryMan * MAN,
    includeLastSalary: f.includeLastSalary,
    age: f.age,
    disabled: f.disabled,
    prevInsuredMonths: f.prevMonths,
    reason: f.reason,
  });
  const b = r.benefit;
  const t = r.retirementTax;
  const eligible = b.status === "eligible";
  const serviceStr = fmtService(r.service);

  return (
    <Card
      title="🚪 퇴사하면 받는 돈 계산기"
      desc="입사일·마지막 근무일·월급을 넣으면 퇴직금(세후), 남은 연차수당, 마지막 달 월급, 실업급여를 한 번에 추정합니다."
    >
      {/* ── 1. 근무 기간 ── */}
      <Group title="1. 근무 기간">
        <div className="grid grid-cols-2 gap-3">
          <DateInput label="입사일" value={f.startDate} onChange={set("startDate")} />
          <DateInput label="마지막 근무일" value={f.lastDay} onChange={set("lastDay")} />
        </div>
        {r.valid ? (
          <p className="mt-2 text-xs leading-relaxed text-slate-500">
            재직 <b className="text-slate-700">{serviceStr}</b> ({r.serviceDays.toLocaleString()}일) · 퇴직일(4대보험
            상실일) {r.exitDate}
          </p>
        ) : (
          <p className="mt-2 text-xs text-rose-500">{r.error}</p>
        )}
      </Group>

      {/* ── 2. 임금 ── */}
      <Group title="2. 임금 (세전)">
        <div className="grid grid-cols-2 items-end gap-3">
          <NumberInput label="최근 3개월 월평균 (만원)" value={f.wageMan} step={10} onChange={set("wageMan")} />
          <NumberInput label="최근 1년 상여금 합계 (만원)" value={f.bonusMan} step={50} onChange={set("bonusMan")} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          기본급·고정수당·연장수당 등 매달 받은 세전 금액의 평균(식대 같은 비과세도 임금이면 포함). 상여금·성과급은
          퇴직 전 1년 치 합계를 넣으면 3/12이 평균임금에 들어갑니다.
        </p>
      </Group>

      {/* ── 3. 연차·마지막 달 ── */}
      <Group title="3. 남은 연차 · 마지막 달 월급">
        <div className="grid grid-cols-2 items-end gap-3">
          <NumberInput label="못 쓴 연차 (일)" value={f.leaveDays} step={1} onChange={set("leaveDays")} />
          {f.ordinarySame ? (
            <div className="pb-2 text-xs leading-snug text-slate-400">
              1일 통상임금 {wonFull(Math.round(r.dailyOrdinary))} (월급 ÷ {MONTHLY_STANDARD_HOURS}시간 × 8)
            </div>
          ) : (
            <NumberInput label="월 통상임금 (만원)" value={f.ordinaryMan} step={10} onChange={set("ordinaryMan")} />
          )}
        </div>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            className="mt-1"
            checked={!f.ordinarySame}
            onChange={(e) => setF((p) => ({ ...p, ordinarySame: !e.target.checked, ordinaryMan: p.wageMan }))}
          />
          통상임금이 월급과 달라요 (상여·실적수당 등을 뺀 기본급+고정수당)
        </label>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-600">
          <input
            type="checkbox"
            className="mt-1"
            checked={f.includeLastSalary}
            onChange={(e) => set("includeLastSalary")(e.target.checked)}
          />
          마지막 달 월급(일할 계산)도 합계에 넣기
        </label>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          남은 연차 일수를 모르면{" "}
          <Link href="/calc/annual-leave" className="text-indigo-600 hover:underline">
            연차 계산기
          </Link>
          로 먼저 확인하세요. 연차를 퇴사 전에 다 쓰면 수당은 0원입니다.
        </p>
      </Group>

      {/* ── 4. 실업급여 ── */}
      <Group title="4. 실업급여 판정">
        <div className="grid grid-cols-3 gap-2">
          {REASONS.map((x) => (
            <button
              key={x.key}
              onClick={() => set("reason")(x.key)}
              className={`rounded-lg px-2 py-2 text-left transition ${
                f.reason === x.key
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-indigo-300"
              }`}
            >
              <span className="block text-sm font-medium">{x.label}</span>
              <span className={`mt-0.5 block text-[11px] leading-snug ${f.reason === x.key ? "text-indigo-100" : "text-slate-400"}`}>
                {x.desc}
              </span>
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 items-end gap-3">
          <NumberInput label="퇴사 때 만 나이" value={f.age} step={1} onChange={set("age")} />
          <NumberInput label="이전 직장 고용보험 (개월)" value={f.prevMonths} step={1} onChange={set("prevMonths")} />
        </div>
        <label className="mt-2 flex items-start gap-2 text-sm text-slate-600">
          <input type="checkbox" className="mt-1" checked={f.disabled} onChange={(e) => set("disabled")(e.target.checked)} />
          장애인(장애인고용촉진법상)이에요
        </label>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          이전 직장 가입기간은 그 직장을 그만둔 뒤 3년 안에 지금 직장에 가입했고, 그 기간으로 실업급여를 받은 적이 없을
          때만 더합니다(고용보험법 제50조④). 자발적 퇴사의 예외 사유는{" "}
          <a href="#exceptions" className="text-indigo-600 hover:underline">
            아래 목록
          </a>
          에서 확인하세요.
        </p>
      </Group>

      {/* ── 결과 ── */}
      <section className="mt-5 rounded-2xl bg-gradient-to-br from-indigo-50 to-white p-5 ring-1 ring-indigo-100 sm:p-6">
        <div className="text-sm text-slate-500">퇴사 후 받을 수 있는 돈 (추정)</div>
        <div className="mt-1 text-3xl font-extrabold break-keep text-indigo-600">{wonFull(r.total)}</div>
        <div className="mt-1 text-sm leading-relaxed text-slate-500">
          회사에서 {wonFull(r.fromCompany)}
          {eligible ? ` + 실업급여 ${wonFull(b.total)}` : " · 실업급여 제외"}
        </div>
      </section>

      <div className="mt-3 divide-y divide-slate-100 overflow-hidden rounded-xl bg-white ring-1 ring-slate-100">
        <Row
          title="퇴직금 (세후)"
          note={
            r.severanceEligible
              ? `세전 ${wonFull(r.severance)} − 퇴직소득세 ${wonFull(t.total)}`
              : "1년 미만 근무라 법정 퇴직금 없음"
          }
          value={r.severanceNet}
        />
        <Row
          title="못 쓴 연차수당 (세전)"
          note={`${f.leaveDays}일 × 1일 통상임금 ${wonFull(Math.round(r.dailyOrdinary))}`}
          value={r.leavePay}
        />
        <Row
          title="마지막 달 월급 (세전)"
          note={
            f.includeLastSalary
              ? `${r.lastMonth.monthDays}일 중 ${r.lastMonth.workedDays}일 근무 (일할)`
              : "합계에서 뺌"
          }
          value={f.includeLastSalary ? r.lastMonth.pay : 0}
          muted={!f.includeLastSalary}
        />
        <Row
          title="실업급여 (비과세)"
          note={
            eligible
              ? `1일 ${wonFull(b.daily)} × ${b.days}일`
              : b.status === "voluntary"
              ? "자발적 퇴사 — 원칙적으로 받을 수 없음"
              : "가입기간 요건 부족 가능"
          }
          value={b.total}
          muted={!eligible}
        />
      </div>

      {/* 실업급여 판정 */}
      <div
        className={`mt-4 rounded-xl p-4 text-sm leading-relaxed ring-1 ${
          eligible ? "bg-indigo-50/50 ring-indigo-100" : "bg-amber-50/60 ring-amber-100"
        }`}
      >
        <div className="font-semibold text-slate-700">
          {eligible ? "✅ 실업급여를 받을 수 있을 가능성이 높아요" : b.status === "voluntary" ? "⚠️ 자발적 퇴사는 원칙적으로 실업급여 불가" : "⚠️ 가입기간이 부족할 수 있어요"}
        </div>
        <p className="mt-1 text-slate-600">{b.message}</p>
        {eligible && (
          <ul className="mt-2 space-y-1 text-slate-600">
            <li>
              · 1일 금액: 평균임금 {wonFull(b.baseDaily)} × 60% = {wonFull(b.rawDaily)}
              {b.limitedBy === "cap" && ` → 상한 ${wonFull(b.cap)} 적용`}
              {b.limitedBy === "floor" &&
                (b.rawDaily > b.cap
                  ? ` → 현행 상한 ${wonFull(b.cap)}이 하한보다 낮아 하한 ${wonFull(b.floor)} 적용`
                  : ` → 하한 ${wonFull(b.floor)} 적용`)}
            </li>
            <li>
              · 받는 기간: {f.age >= 50 || f.disabled ? "50세 이상·장애인" : "50세 미만"}, 가입기간{" "}
              {BENEFIT_DAYS_TABLE.bands[b.band]} → <b>{b.days}일</b>
            </li>
            <li>
              · 기준: {b.rule.year}년 이직자 (1일 상한 {wonFull(b.cap)}, 하한 {wonFull(b.floor)}, 하루 8시간 근무)
            </li>
          </ul>
        )}
        {eligible && b.proposed && (
          <p className="mt-2 rounded-lg bg-white/70 p-2.5 text-xs leading-relaxed text-slate-500 ring-1 ring-slate-100">
            📌 {b.rule.year}년 이직자는 최저임금 인상으로 하한({wonFull(b.floor)})이 지금 시행 중인 상한({wonFull(b.cap)})보다
            높아, 현행 규정대로면 하루 8시간 근무자는 모두 하한을 받습니다. 정부가 상한을 최저임금에 연동하는 시행령
            개정안(1일 최대 약 {wonFull(b.proposed.cap)}, 2027년 1월 1일 시행 예정)을 입법예고했지만 아직 공포 전이라 위
            계산에는 넣지 않았어요.
            {b.proposed.daily !== b.daily &&
              ` 개정안대로 확정되면 1일 ${wonFull(b.proposed.daily)} × ${b.days}일 = ${wonFull(b.proposed.total)}입니다.`}
          </p>
        )}
        {!b.rule.inTable && <p className="mt-2 text-xs text-slate-500">📌 {b.rule.note}</p>}
        {b.status === "voluntary" && (
          <p className="mt-2 text-slate-600">
            임금체불·통근 왕복 3시간 이상·질병·직장 내 괴롭힘 등{" "}
            <a href="#exceptions" className="text-indigo-600 hover:underline">
              예외 사유
            </a>
            에 해당하면 위에서 &lsquo;정당한 사유&rsquo;를 골라 다시 계산해 보세요.
          </p>
        )}
      </div>

      {/* 계산 과정 */}
      {r.valid && (
        <details className="mt-4 rounded-xl ring-1 ring-slate-100">
          <summary className="cursor-pointer px-3 py-2.5 text-sm font-medium text-slate-700">계산 과정 보기</summary>
          <table className="w-full text-sm">
            <tbody className="divide-y divide-slate-50">
              <Tr k={`평균임금 산정기간 (${r.avgPeriodDays}일)`} v={wonFull(Math.round(r.avgWageTotal))} />
              <Tr k="1일 평균임금" v={wonFull(Math.floor(r.dailyAvgWage))} strong />
              <Tr k={`재직일수`} v={`${r.serviceDays.toLocaleString()}일`} />
              <Tr k="퇴직금 (세전)" v={wonFull(r.severance)} strong />
              {r.severanceEligible && (
                <>
                  <Tr k={`근속연수공제 (${r.serviceYearsForTax}년)`} v={wonFull(t.serviceDeduction)} />
                  <Tr k="퇴직소득세" v={wonFull(t.incomeTax)} />
                  <Tr k="지방소득세" v={wonFull(t.localTax)} />
                  <Tr k="퇴직금 (세후)" v={wonFull(r.severanceNet)} strong />
                </>
              )}
              <Tr k={`시간급 통상임금 (÷${MONTHLY_STANDARD_HOURS}시간)`} v={wonFull(Math.round(r.hourlyOrdinary))} />
              <Tr k={`연차수당 (${f.leaveDays}일 × 8시간)`} v={wonFull(r.leavePay)} strong />
              <Tr k={`기준기간 18개월 피보험단위기간 (추정)`} v={`약 ${r.benefit.unitDaysEstimate}일`} />
            </tbody>
          </table>
        </details>
      )}

      <div className="mt-4">
        <ShareButton
          payload={{
            e: "🚪",
            t: "퇴사하면 받는 돈",
            v: wonFull(r.total),
            s: `근속 ${serviceStr} · 퇴직금 ${wonFull(r.severanceNet)}${eligible ? ` · 실업급여 ${wonFull(b.total)}` : ""}`,
          }}
        />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        * 법령 공식에 따른 참고용 추정치입니다. 퇴직금은 퇴직 전 3개월 임금으로 구한 평균임금 기준이며, IRP로 받으면
        퇴직소득세는 나중에 꺼낼 때 냅니다. 연차수당·마지막 월급은 세전(4대보험·소득세가 빠지기 전) 금액입니다.
        실업급여 수급 여부는 고용센터가 이직 사유와 구직 활동을 확인해 정합니다(고용노동부 고객상담센터 1350).
      </p>
    </Card>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mt-5 first:mt-0">
      <h3 className="mb-2 text-sm font-semibold text-slate-700">{title}</h3>
      {children}
    </div>
  );
}

function DateInput({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <div className="min-w-0">
      <label className="block text-sm text-slate-500">{label}</label>
      <input
        type="date"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-2 py-2 text-sm outline-none focus:border-indigo-400"
      />
    </div>
  );
}

function Row({ title, note, value, muted }: { title: string; note: string; value: number; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-3 px-4 py-3">
      <div className="min-w-0">
        <div className={`text-sm font-medium ${muted ? "text-slate-400" : "text-slate-700"}`}>{title}</div>
        <div className="mt-0.5 text-xs leading-snug text-slate-400">{note}</div>
      </div>
      <div className={`shrink-0 text-right text-sm font-bold tabular-nums ${muted ? "text-slate-300" : "text-slate-800"}`}>
        {wonFull(value)}
      </div>
    </div>
  );
}

function Tr({ k, v, strong }: { k: string; v: string; strong?: boolean }) {
  return (
    <tr className={strong ? "bg-slate-50/60" : undefined}>
      <td className={`px-3 py-2 ${strong ? "font-medium text-slate-700" : "text-slate-500"}`}>{k}</td>
      <td className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${strong ? "font-medium text-slate-800" : "text-slate-700"}`}>
        {v}
      </td>
    </tr>
  );
}
