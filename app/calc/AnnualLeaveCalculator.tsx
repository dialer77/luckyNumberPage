"use client";
// 연차 계산기. 계산식은 lib/annual-leave.ts (근로기준법 제60조, 조문·판례 출처는 그 파일 주석).
// 입사일 기준(법의 원칙)과 회계연도(1월 1일) 기준을 나란히 보여 주고, 퇴사 예정이면 두 방식의 총량을 비교해
// 정산 차이와 예상 연차수당을 계산한다.

import { useState, useSyncExternalStore } from "react";
import ShareButton from "@/app/components/ShareButton";
import { wonFull } from "@/lib/salary";
import {
  annualLeavePay,
  calcAnnualLeave,
  daysBetween,
  formatDateKo,
  formatDays,
  formatService,
  EXAMPLE_HIRE,
  MONTHLY_MAX,
  type Grant,
  type MethodResult,
} from "@/lib/annual-leave";
import { Card, NumberInput } from "./ui";

type Company = "hire" | "fiscal" | "unknown";

const METHOD_NAME = { hire: "입사일 기준", fiscal: "회계연도 기준" } as const;

// 오늘 날짜(한국 시간). 서버 렌더에는 빌드 날짜(fallbackToday)를 쓰고, 브라우저에서 오늘로 바꾼다.
const noopSubscribe = () => () => {};
function todayKST(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function shortDate(iso: string): string {
  const [y, m, d] = iso.split("-");
  return `${y.slice(2)}.${Number(m)}.${Number(d)}.`;
}

/** 발생했고 아직 소멸(사용 기한)이 지나지 않은 연차 합계 — 쓴 일수는 빼지 않은 값 */
function stillValid(m: MethodResult, base: string): number {
  return m.grants.filter((g) => g.expires >= base).reduce((s, g) => s + g.days, 0);
}

export default function AnnualLeaveCalculator({ fallbackToday }: { fallbackToday: string }) {
  const today = useSyncExternalStore(noopSubscribe, todayKST, () => null);
  const [hireDate, setHireDate] = useState(EXAMPLE_HIRE);
  const [baseInput, setBaseInput] = useState<string | null>(null);
  const [quitting, setQuitting] = useState(false);
  const [company, setCompany] = useState<Company>("unknown");
  const [fivePlus, setFivePlus] = useState(true);
  const [lowAttendance, setLowAttendance] = useState(false);
  const [wageMan, setWageMan] = useState(300); // 월 통상임금(만원)
  const [remaining, setRemaining] = useState(5); // 남은(안 쓴) 연차

  const baseDate = baseInput ?? today ?? fallbackToday;
  const r = calcAnnualLeave({
    hireDate,
    baseDate,
    quitting,
    attendance80: !lowAttendance,
    fivePlus,
  });

  const main = company === "fiscal" ? "fiscal" : "hire";
  const pay = annualLeavePay(wageMan * 10_000, remaining);

  return (
    <Card
      title="🌴 연차 계산기"
      desc="입사일을 넣으면 지금까지 생긴 연차를 입사일 기준과 회계연도(1월 1일) 기준으로 나란히 계산합니다. 퇴사 예정이면 정산 차이와 연차수당까지 보여 줘요."
    >
      {/* 입력 */}
      <div className="grid gap-3 sm:grid-cols-2">
        <DateField label="입사일" value={hireDate} onChange={(v) => v && setHireDate(v)} />
        <DateField
          label={quitting ? "마지막 근무일 (재직 마지막 날)" : "기준일 (기본: 오늘)"}
          value={baseDate}
          onChange={(v) => setBaseInput(v || null)}
        />
      </div>

      <div className="mt-4 space-y-3">
        <ChipRow label="지금 상황">
          <Chip on={!quitting} onClick={() => setQuitting(false)}>
            계속 다녀요
          </Chip>
          <Chip on={quitting} onClick={() => setQuitting(true)}>
            퇴사 예정
          </Chip>
        </ChipRow>
        <ChipRow label="우리 회사 연차 방식">
          <Chip on={company === "hire"} onClick={() => setCompany("hire")}>
            입사일 기준
          </Chip>
          <Chip on={company === "fiscal"} onClick={() => setCompany("fiscal")}>
            회계연도(1월 1일)
          </Chip>
          <Chip on={company === "unknown"} onClick={() => setCompany("unknown")}>
            모름
          </Chip>
        </ChipRow>
        <div className="flex flex-col gap-1.5 text-sm text-slate-600">
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={fivePlus}
              onChange={(e) => setFivePlus(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-indigo-600"
            />
            <span>상시 근로자 5명 이상 사업장</span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              checked={lowAttendance}
              onChange={(e) => setLowAttendance(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-indigo-600"
            />
            <span>결근이 많아 1년 출근율이 80%에 못 미쳐요</span>
          </label>
        </div>
      </div>

      {!r.ok ? (
        <p className="mt-4 rounded-xl bg-rose-50 p-4 text-sm text-rose-600">{r.error}</p>
      ) : !r.applicable ? (
        <section className="mt-4 rounded-2xl bg-amber-50 p-5 text-sm leading-relaxed text-amber-800 ring-1 ring-amber-100">
          <div className="font-bold">상시 4명 이하 사업장은 법정 연차가 없어요</div>
          <p className="mt-1">
            근로기준법의 연차 규정(제60조)은 상시 5명 이상 사업장에만 적용됩니다(제11조, 시행령 제7조 별표 1).
            회사 규정이나 근로계약서에 연차를 따로 정했다면 그에 따릅니다. 근로자 수는 아르바이트·계약직을
            포함해 세고, 연차는 달마다 센 인원이 직전 1년 동안 계속 5명 이상이었으면 적용 대상으로 봐요(시행령
            제7조의2).
          </p>
        </section>
      ) : (
        <>
          {/* 큰 결과 */}
          <section className="mt-4 rounded-2xl bg-gradient-to-br from-indigo-50 to-white p-6 ring-1 ring-indigo-100">
            <div className="text-sm text-slate-500">
              {quitting ? "마지막 근무일까지 생긴 연차" : "지금까지 생긴 연차"} ·{" "}
              {company === "unknown" ? "입사일 기준(법의 원칙)" : METHOD_NAME[main]}
            </div>
            <div className="mt-1 text-4xl font-extrabold tabular-nums text-indigo-600">
              {formatDays(r[main].total)}일
            </div>
            <div className="mt-1 text-sm text-slate-500">
              재직 {formatService(r.serviceMonths)} ({formatDateKo(r.hireDate)} ~ {formatDateKo(r.baseDate)}) · 1년
              미만 월차 {r[main].monthlyTotal}일 + 연차 {formatDays(r[main].total - r[main].monthlyTotal)}일
            </div>
            <div className="mt-2 text-xs text-slate-400">
              쓴 연차를 빼지 않은 &lsquo;생긴 일수&rsquo;의 합계예요. 남은 연차는 여기서 쓴 일수를 빼면 됩니다.
            </div>
          </section>

          {!r.attendance80 && (
            <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              출근율이 80% 미만인 해에는 15일 대신 그해 개근한 달마다 1일씩 생깁니다(제60조 제2항). 개근한 달 수를
              알 수 없어 1년 이상 연차를 0일로 두고 계산했어요. 업무상 부상·질병 휴업, 출산전후휴가, 육아휴직
              기간은 출근한 것으로 봅니다(제60조 제6항).
            </p>
          )}

          {/* 두 방식 나란히 */}
          <div className="mt-4 grid grid-cols-2 gap-2">
            {(["hire", "fiscal"] as const).map((m) => (
              <MethodColumn
                key={m}
                name={METHOD_NAME[m]}
                sub={m === "hire" ? "법의 원칙 · 입사 기념일마다" : "매년 1월 1일 일괄"}
                res={r[m]}
                base={r.baseDate}
                highlight={company === m}
                muted={company !== "unknown" && company !== m}
              />
            ))}
          </div>

          {/* 연도별 비교 */}
          <div className="mt-4 overflow-x-auto rounded-xl ring-1 ring-slate-100">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">연도</th>
                  <th className="px-3 py-2 text-right font-medium">입사일 기준</th>
                  <th className="px-3 py-2 text-right font-medium">회계연도 기준</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-50">
                {r.years.map((y) => (
                  <tr key={y.year}>
                    <td className="px-3 py-2 text-slate-600">{y.year}년</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <div className="font-medium text-slate-700">{formatDays(y.hire)}일</div>
                      <div className="text-xs text-slate-400">누적 {formatDays(y.hireCum)}</div>
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      <div className="font-medium text-slate-700">{formatDays(y.fiscal)}일</div>
                      <div className="text-xs text-slate-400">누적 {formatDays(y.fiscalCum)}</div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-1.5 text-xs text-slate-400">
            그해에 새로 생긴 일수입니다(기준일까지). 회계연도 기준 첫 1월 1일에는 입사 첫해 근무 일수에 비례한
            연차(15일 × 근무 일수 ÷ 365)가 생겨요.
          </p>

          {/* 1년 미만 월차 타임라인 */}
          <MonthlyTimeline grants={r.monthly.grants} base={r.baseDate} expires={r.monthly.expires} />

          {/* 퇴사 정산 */}
          {r.settlement && (
            <Settlement
              hireTotal={r.settlement.hireTotal}
              fiscalTotal={r.settlement.fiscalTotal}
              diff={r.settlement.diff}
              company={company}
              nextHire={r.hire.next}
              base={r.baseDate}
            />
          )}

          {/* 연차수당 */}
          <section className="mt-4 rounded-2xl bg-slate-50 p-4">
            <h3 className="text-sm font-bold text-slate-700">💰 연차수당 계산</h3>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <NumberInput label="월 통상임금 (만원)" value={wageMan} step={10} onChange={setWageMan} />
              <NumberInput label="남은(안 쓴) 연차 (일)" value={remaining} step={0.5} onChange={setRemaining} />
            </div>
            {wageMan > 0 ? (
              <div className="mt-3 space-y-1 text-sm text-slate-600">
                <div>
                  1일 통상임금 <b className="tabular-nums">{wonFull(pay.daily)}</b>
                  <span className="text-xs text-slate-400"> (월 {wonFull(wageMan * 10_000)} ÷ 209시간 × 8시간)</span>
                </div>
                <div>
                  남은 연차 {formatDays(remaining)}일 →{" "}
                  <b className="tabular-nums text-indigo-600">{wonFull(pay.total)}</b>
                </div>
                {r.settlement && r.settlement.diff > 0 && company !== "hire" && (
                  <div>
                    회계연도 기준 회사라면 정산 차이 {formatDays(r.settlement.diff)}일을 더해{" "}
                    <b className="tabular-nums text-indigo-600">
                      {wonFull(annualLeavePay(wageMan * 10_000, remaining + r.settlement.diff).total)}
                    </b>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-xs text-slate-400">월 통상임금을 넣으면 연차수당을 계산해요.</p>
            )}
            <p className="mt-2 text-xs leading-relaxed text-slate-400">
              통상임금은 기본급과 매달 정해진 대로 주는 고정 수당을 합한 금액입니다(주 40시간 기준). 회사가
              취업규칙으로 평균임금을 쓰기로 했다면 금액이 다를 수 있어요(제60조 제5항). 세전 금액입니다.
            </p>
          </section>

          <div className="mt-4">
            <ShareButton
              payload={{
                e: "🌴",
                t: quitting ? "퇴사 연차 정산" : "연차 계산",
                v: `${formatDays(r[main].total)}일`,
                s: `입사 ${formatDateKo(r.hireDate)} · ${company === "unknown" ? "입사일 기준" : METHOD_NAME[main]} · 재직 ${formatService(r.serviceMonths)}`,
              }}
            />
          </div>
        </>
      )}

      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        * 근로기준법 제60조(2026년 12월 시행 기준)로 계산한 참고용 결과이며, 매달 개근했다고 가정합니다. 회사
        취업규칙·근로계약이 법보다 유리하면 그에 따르고, 회계연도 방식의 세부(가산 시점·소수점 처리)는 회사마다
        다릅니다. 정확한 판단은 취업규칙을 확인하고 노무사나 고용노동부 고객상담센터(국번 없이 1350)에 문의하세요.
      </p>
    </Card>
  );
}

function DateField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label className="block text-sm text-slate-500">{label}</label>
      <input
        type="date"
        value={value}
        min="1990-01-01"
        max="2100-12-31"
        onChange={(e) => onChange(e.target.value)}
        className="mt-1 block w-full min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
      />
    </div>
  );
}

function ChipRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="text-sm text-slate-500">{label}</div>
      <div className="mt-1.5 flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`rounded-full px-3 py-1.5 text-sm transition ${
        on
          ? "bg-indigo-600 text-white"
          : "bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300"
      }`}
    >
      {children}
    </button>
  );
}

function MethodColumn({
  name,
  sub,
  res,
  base,
  highlight,
  muted,
}: {
  name: string;
  sub: string;
  res: MethodResult;
  base: string;
  highlight: boolean;
  muted: boolean;
}) {
  const valid = stillValid(res, base);
  return (
    <div
      className={`min-w-0 rounded-xl p-3 ring-1 ${
        highlight ? "bg-indigo-50 ring-indigo-200" : "bg-white ring-slate-100"
      } ${muted ? "opacity-70" : ""}`}
    >
      <div className="text-sm font-bold text-slate-700">{name}</div>
      <div className="text-[11px] leading-tight text-slate-400">{sub}</div>
      <div className="mt-2 text-2xl font-extrabold tabular-nums text-slate-800">{formatDays(res.total)}일</div>
      <div className="text-xs text-slate-500">지금까지 생긴 연차</div>
      <dl className="mt-2 space-y-1 text-xs text-slate-500">
        <div>
          <dt className="inline">아직 기한 안 지난 것 </dt>
          <dd className="inline font-medium tabular-nums text-slate-700">{formatDays(valid)}일</dd>
        </div>
        <div>
          <dt>다음 발생</dt>
          <dd className="font-medium text-slate-700">
            {res.next ? `${formatDateKo(res.next.date)}에 ${formatDays(res.next.days)}일` : "—"}
          </dd>
        </div>
      </dl>
    </div>
  );
}

function MonthlyTimeline({ grants, base, expires }: { grants: Grant[]; base: string; expires: string }) {
  const earned = grants.filter((g) => g.date <= base).length;
  const expired = base > expires;
  return (
    <section className="mt-4">
      <h3 className="text-sm font-bold text-slate-700">
        1년 미만 월차 {earned}/{MONTHLY_MAX}일
      </h3>
      <p className="mt-0.5 text-xs text-slate-500">
        입사 첫 1년 동안 한 달 개근할 때마다 다음 날 1일씩 생깁니다. 두 방식 모두 입사일 기준으로 생기고,{" "}
        <b>{formatDateKo(expires)}</b>까지 써야 해요{expired ? " (기한 지남)" : ""}. 2년차의 15일과는 별개예요.
      </p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5 sm:grid-cols-6">
        {grants.map((g, i) => {
          const on = g.date <= base;
          return (
            <li
              key={g.date}
              className={`rounded-lg px-1.5 py-1.5 text-center text-[11px] leading-tight ${
                on ? "bg-indigo-600 text-white" : "bg-slate-100 text-slate-400"
              }`}
            >
              <div className="font-semibold">{i + 1}개월</div>
              <div className="tabular-nums">{shortDate(g.date)}</div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Settlement({
  hireTotal,
  fiscalTotal,
  diff,
  company,
  nextHire,
  base,
}: {
  hireTotal: number;
  fiscalTotal: number;
  diff: number;
  company: Company;
  nextHire: Grant | null;
  base: string;
}) {
  const gap = nextHire ? daysBetween(base, nextHire.date) : Infinity;
  return (
    <section className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm leading-relaxed text-slate-700 ring-1 ring-amber-100">
      <h3 className="font-bold text-amber-900">🧾 퇴사 때 정산</h3>
      <div className="mt-2 grid grid-cols-2 gap-2 text-center">
        <div className="rounded-lg bg-white p-2">
          <div className="text-xs text-slate-400">입사일 기준 총량</div>
          <div className="text-lg font-bold tabular-nums">{formatDays(hireTotal)}일</div>
        </div>
        <div className="rounded-lg bg-white p-2">
          <div className="text-xs text-slate-400">회계연도 기준 총량</div>
          <div className="text-lg font-bold tabular-nums">{formatDays(fiscalTotal)}일</div>
        </div>
      </div>
      {company !== "hire" && (
        <p className="mt-2">
          {diff > 0 ? (
            <>
              입사일 기준이 <b>{formatDays(diff)}일</b> 더 많습니다. 회계연도 기준 회사라면 퇴사할 때 이 차이만큼을
              연차수당으로 정산받아야 해요(고용노동부 2018.5. 설명자료).
            </>
          ) : diff < 0 ? (
            <>
              회계연도 기준이 {formatDays(-diff)}일 더 많아 입사일 기준보다 불리하지 않습니다. 추가 정산은
              없어요. 더 받은 일수를 퇴사 때 다시 계산해 깎을 수 있는지는 취업규칙 규정에 따라 달라질 수 있어요.
            </>
          ) : (
            <>두 방식의 총량이 같아 추가 정산은 없어요.</>
          )}
        </p>
      )}
      {company !== "hire" && (
        <p className="mt-1 text-xs text-slate-500">
          회계연도 쪽은 흔히 쓰는 방식(첫해 비례분 + 이후 매년 1월 1일 15일)으로 계산한 값이에요. 실제로는 회사가
          지금까지 준 연차 합계와 입사일 기준 총량을 비교하면 됩니다.
        </p>
      )}
      {nextHire && gap <= 31 && (
        <p className="mt-2 rounded-lg bg-white p-2.5 text-sm">
          ⚠️ 재직이 <b>{formatDateKo(nextHire.date)}</b>까지 이어지면 입사일 기준 연차{" "}
          <b>{formatDays(nextHire.days)}일</b>이 더 생겨요({gap}일 차이). 연차는 1년(1년 미만은 1개월) 근로를 마친
          다음 날 생기고, 그날 재직 중이어야 합니다(대법원 2021다227100).
        </p>
      )}
      <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-slate-500">
        <li>쓰지 않은 연차는 퇴사할 때 수당으로 받습니다. 사용촉진을 했더라도 사용 기한 전에 퇴사하면 수당을 줘야 해요.</li>
        <li>퇴사 후 14일 안에 받는 것이 원칙입니다(제36조, 당사자 합의로 연장 가능).</li>
      </ul>
    </section>
  );
}
