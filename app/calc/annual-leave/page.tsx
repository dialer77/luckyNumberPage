import type { Metadata } from "next";
import Link from "next/link";
import AnnualLeaveCalculator from "../AnnualLeaveCalculator";
import Faq from "../../components/Faq";
import { wonFull } from "@/lib/salary";
import {
  annualLeavePay,
  calcAnnualLeave,
  formatDateKo,
  formatDays,
  leaveDaysForYears,
  ANNUAL_LEAVE_SOURCES,
  EXAMPLE_HIRE,
  type LeaveInput,
} from "@/lib/annual-leave";

export const metadata: Metadata = {
  title: "연차 계산기 — 입사일 기준 vs 회계연도 기준, 퇴사 시 연차수당까지",
  description:
    "입사일만 넣으면 지금까지 생긴 연차를 입사일 기준과 회계연도(1월 1일) 기준으로 나란히 계산합니다. 연차는 1월에 리셋되는지, 1년 미만 월차 11일, 1년 채우고 퇴사하면 15일이 생기는지, 퇴사할 때 두 방식 차이 정산과 미사용 연차수당까지 근로기준법·판례 기준으로 정리했습니다.",
  keywords: [
    "연차 계산기",
    "연차 회계연도 기준",
    "연차 1월 리셋",
    "연차수당 계산",
    "퇴사 연차 정산",
    "연차 입사일 기준",
    "1년 미만 연차",
    "연차 소멸",
  ],
  alternates: { canonical: "/calc/annual-leave" },
};

// 아래 예시 숫자는 모두 lib/annual-leave.ts(계산기와 같은 함수)로 빌드 때 계산한다.
function calc(i: LeaveInput) {
  const r = calcAnnualLeave(i);
  if (!r.ok || !r.applicable) throw new Error(`annual-leave example failed: ${JSON.stringify(i)}`);
  return r;
}

// 서버 렌더용 '오늘'(빌드 날짜, 한국 시간). 브라우저에서는 계산기가 실제 오늘로 바꾼다.
const BUILD_TODAY = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Asia/Seoul",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
}).format(new Date());

// 2025년 7월 1일 입사자, 2031년 말까지
const EX = calc({ hireDate: EXAMPLE_HIRE, baseDate: "2031-12-31" });
const exHireAnnual = EX.hire.grants.filter((g) => g.kind !== "monthly");
const exFiscalAnnual = EX.fiscal.grants.filter((g) => g.kind !== "monthly");
const exProrated = exFiscalAnnual.find((g) => g.kind === "prorated")!;
const exMonthlyFirst = EX.monthly.grants[0];
const exMonthlyLast = EX.monthly.grants[EX.monthly.grants.length - 1];
const ex2026 = EX.years.find((y) => y.year === 2026)!;

// 퇴사 정산: 같은 입사자가 언제 그만두느냐에 따라
const QUIT_DAYS = ["2026-06-30", "2026-07-01", "2026-12-31", "2027-06-30", "2027-07-01"];
const QUITS = QUIT_DAYS.map((d) => {
  const r = calc({ hireDate: EXAMPLE_HIRE, baseDate: d, quitting: true });
  return { date: d, ...r.settlement! };
});
const q1231 = QUITS.find((q) => q.date === "2026-12-31")!;

// 1년 계약직 (2026.1.1.~2026.12.31.)
const contract365 = calc({ hireDate: "2026-01-01", baseDate: "2026-12-31", quitting: true });
const contract366 = calc({ hireDate: "2026-01-01", baseDate: "2027-01-01", quitting: true });

// 근속연수별 일수 (제60조 제1항·제4항)
const SERVICE_ROWS = [1, 3, 5, 7, 9, 11, 13, 15, 17, 19].map((n) => ({
  range: `${n}~${n + 1}년`,
  days: leaveDaysForYears(n),
}));

// 연차수당 예시
const WAGES = [2_500_000, 3_000_000, 4_000_000];
const PAY_DAYS = [1, 5, 15];
const pay300 = annualLeavePay(3_000_000, 1);
const pay300settle = annualLeavePay(3_000_000, q1231.diff);

const FAQ = [
  {
    q: "연차는 1월 1일에 리셋되나요?",
    a: `법은 입사일 기준이라 1월에 리셋되지 않습니다. 입사 기념일마다 새 연차가 생기고 1년 동안 씁니다. 다만 회사가 취업규칙·단체협약으로 회계연도(1월 1일) 기준을 쓰면 매년 1월 1일에 새 연차를 주고, 그해 12월 31일까지 못 쓴 연차는 소멸합니다(수당은 사용촉진 여부에 따라). 회계연도 회사라도 입사 첫 1년의 월차(최대 11일)는 입사일 기준이고, 퇴사할 때 입사일 기준보다 덜 받았으면 차이를 수당으로 정산합니다.`,
  },
  {
    q: "입사하고 딱 1년 채우고 퇴사하면 연차 15일이 생기나요?",
    a: `아니요. 대법원은 연차가 1년 근로를 마친 '다음 날' 생긴다고 보고(2021다227100), 고용노동부도 2021년 12월부터 1년 근로 뒤 다음 날(366일째)까지 근로관계가 있어야 15일이 생긴다고 해석합니다. 그래서 1년 계약이 끝나 퇴사하면 1년 미만 월차 최대 ${contract365.hire.total}일만 생기고, 재직이 하루 더 이어지면 ${contract366.hire.total}일(${contract366.hire.monthlyTotal}일 + 15일)이 됩니다.`,
  },
  {
    q: "1년 미만 때 쓴 연차가 2년차 15일에서 빠지나요?",
    a: "아니요. 2017년 11월 개정(2018년 5월 29일 시행)으로 빼는 조항(옛 제60조 제3항)이 삭제되어, 입사 첫해 월차 최대 11일과 1년을 채운 뒤의 15일을 따로 받습니다. 법제처 법령해석(24-0345)도 같은 결론입니다.",
  },
  {
    q: "연차수당은 어떻게 계산하나요?",
    a: `미사용 연차수당 = 1일 통상임금 × 쓰지 않은 일수입니다. 주 40시간 근무자의 1일 통상임금은 월 통상임금 ÷ 209시간 × 8시간으로 구합니다. 월 통상임금 300만원이면 1일 약 ${wonFull(pay300.daily)}, 5일이면 약 ${wonFull(annualLeavePay(3_000_000, 5).total)}입니다(세전). 회사가 평균임금으로 주기로 정했다면 그 기준을 따릅니다.`,
  },
  {
    q: "회사가 연차 사용촉진을 하면 연차수당을 못 받나요?",
    a: "회사가 법에 정한 절차(사용 기한 6개월 전 기준 10일 안에 남은 일수를 알리고 사용 시기를 정하라고 서면 촉구 → 근로자가 10일 안에 안 정하면 기한 2개월 전까지 회사가 사용일을 서면으로 지정)를 모두 지켰는데도 쓰지 않아 소멸했다면 수당이 없습니다(제61조). 하지만 지정된 휴가일에 출근해 일했는데 회사가 노무 수령을 분명히 거부하지 않았다면 수당 의무가 남고(대법원 2019다279283), 사용 기한 전에 퇴사하면 남은 연차는 수당으로 받습니다.",
  },
  {
    q: "5인 미만 회사도 연차가 있나요?",
    a: "상시 근로자 4명 이하 사업장에는 근로기준법 연차 규정(제60조)이 적용되지 않아 법정 연차가 없습니다(시행령 제7조 별표 1). 회사 규정이나 근로계약으로 따로 정했다면 그에 따릅니다. 5인 미만 사업장에 근로기준법을 넓혀 적용하는 방안이 논의되고 있지만, 2026년 12월 5일 현재 법령은 바뀌지 않았습니다.",
  },
  {
    q: "아르바이트(단시간 근로자)도 연차가 있나요?",
    a: "4주 평균 주 15시간 이상 일하면 연차가 생깁니다(주 15시간 미만은 미적용, 제18조 제3항). 단시간 근로자의 연차는 통상 근로자의 연차를 소정근로시간 비율로 줄여 시간 단위로 계산합니다(시행령 별표 2). 이 계산기는 주 40시간 통상 근로자 기준입니다.",
  },
  {
    q: "연차를 시간 단위로 쪼개 쓸 수 있게 바뀐다던데요?",
    a: "2026년 6월 공포된 개정 근로기준법(법률 제21784호)이 2027년 6월 10일부터 근로자가 대통령령으로 정하는 시간 단위로 연차를 나눠 청구할 수 있게 하고, 연차 사용을 이유로 한 불리한 처우를 금지합니다. 연차가 생기는 일수 규칙은 그대로라 이 계산 결과는 바뀌지 않습니다.",
  },
];

const card =
  "rounded-2xl bg-white p-5 text-sm leading-relaxed text-slate-600 shadow-sm ring-1 ring-slate-100";
const h2 = "text-base font-bold text-slate-800";
const link = "text-indigo-600 hover:underline";
// 390px 휴대폰에서도 표가 카드 폭(약 318px) 안에 들어가도록 좌우 여백을 좁게 둔다.
const th = "px-2 py-2 font-medium";
const td = "px-2 py-1.5 text-right tabular-nums";

export default function AnnualLeavePage() {
  return (
    <div className="space-y-6">
      <Link href="/calc" className="text-sm text-indigo-600 hover:underline">
        ← 머니계산기
      </Link>

      <div>
        <h1 className="text-2xl font-bold leading-snug">🌴 연차 계산기 — 입사일 기준 vs 회계연도 기준</h1>
        <p className="mt-1 text-sm text-slate-500">
          근로기준법 제60조 · 2026년 12월 시행 기준 · 상시 5인 이상 사업장, 주 40시간 근로자
        </p>
      </div>

      <AnnualLeaveCalculator fallbackToday={BUILD_TODAY} />

      {/* 직답 */}
      <section className={card}>
        <h2 className={h2}>연차는 1월에 리셋되나요?</h2>
        <p className="mt-2">
          <b>법은 입사일 기준이라 1월에 리셋되지 않습니다.</b> 연차는 입사 1년을 채운 다음 날 15일이 생기고, 그날부터
          1년 동안 씁니다(근로기준법 제60조 제1항·제7항). 그래서 12월이든 1월이든 달력과는 상관이 없고, 내 입사
          기념일이 기준입니다.
        </p>
        <p className="mt-2">
          다만 많은 회사가 모든 직원의 연차를 한꺼번에 관리하려고 <b>회계연도(1월 1일~12월 31일) 기준</b>을 씁니다.
          판례와 고용노동부 행정해석은 취업규칙·단체협약으로 정하면 이 방식을 허용합니다. 이런 회사라면 매년 1월
          1일에 새 연차가 생기고, 지난해 연차는 12월 31일까지 쓰지 않으면 소멸합니다. &lsquo;1월 리셋&rsquo;은 이
          경우의 이야기입니다.
        </p>
        <p className="mt-2">
          회계연도 회사라도 두 가지는 입사일을 따릅니다. 첫째, 입사 첫 1년의 월차(한 달 개근마다 1일, 최대 11일)는
          회계연도로 줄 수 없고 입사 1년이 되는 날 소멸합니다(고용노동부 2020년 QA). 둘째, 퇴사할 때 입사일 기준으로
          센 연차보다 덜 받았다면 부족한 일수를 수당으로 정산해야 합니다(고용노동부 2018.5. 설명자료). 회계연도
          방식이 근로자에게 불리하면 안 되기 때문입니다.
        </p>
      </section>

      {/* 핵심 규칙 */}
      <section className={card}>
        <h2 className={h2}>연차 핵심 규칙</h2>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>구분</th>
                <th className={`${th} text-left`}>연차</th>
                <th className={`${th} text-left`}>근거</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white align-top">
              <tr>
                <td className="px-2 py-2 text-slate-700">입사 1년 미만</td>
                <td className="px-2 py-2">1개월 개근마다 1일, 최대 11일 · 입사 1년이 되는 날 소멸</td>
                <td className="px-2 py-2">제60조 ②⑦</td>
              </tr>
              <tr>
                <td className="px-2 py-2 text-slate-700">1년 근무(출근율 80% 이상)</td>
                <td className="px-2 py-2">15일 · 1년 근로를 마친 다음 날 발생, 그날 재직 중이어야 함</td>
                <td className="px-2 py-2">제60조 ①, 2021다227100</td>
              </tr>
              <tr>
                <td className="px-2 py-2 text-slate-700">3년 이상</td>
                <td className="px-2 py-2">최초 1년을 넘는 근속 2년마다 1일 가산, 최대 25일</td>
                <td className="px-2 py-2">제60조 ④</td>
              </tr>
              <tr>
                <td className="px-2 py-2 text-slate-700">출근율 80% 미만인 해</td>
                <td className="px-2 py-2">15일 대신 그해 개근한 달마다 1일</td>
                <td className="px-2 py-2">제60조 ②</td>
              </tr>
              <tr>
                <td className="px-2 py-2 text-slate-700">사용 기한</td>
                <td className="px-2 py-2">생긴 날부터 1년. 못 쓰면 소멸하고 미사용 수당 지급(사용촉진을 다 했으면 면제)</td>
                <td className="px-2 py-2">제60조 ⑦, 제61조</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="mt-3">근속연수별 1년 연차 일수는 다음과 같습니다(입사일 기준, 출근율 80% 이상).</p>
        <div className="mt-2 grid grid-cols-3 gap-1.5 text-center sm:grid-cols-6">
          {SERVICE_ROWS.map((s) => (
            <div key={s.range} className="rounded-lg bg-slate-50 px-1 py-2">
              <div className="text-xs text-slate-400">근속 {s.range}</div>
              <div className="font-semibold tabular-nums text-slate-700">{s.days}일</div>
            </div>
          ))}
          <div className="rounded-lg bg-indigo-50 px-1 py-2">
            <div className="text-xs text-slate-400">21년 이상</div>
            <div className="font-semibold tabular-nums text-indigo-600">{leaveDaysForYears(21)}일</div>
          </div>
        </div>
        <p className="mt-3 text-slate-500">
          업무상 부상·질병으로 쉰 기간, 출산전후휴가, 육아휴직, 육아기·임신기 근로시간 단축으로 줄어든 시간은
          출근율을 셀 때 출근한 것으로 봅니다(제60조 제6항).
        </p>
      </section>

      {/* 비교 예시 */}
      <section className={card}>
        <h2 className={h2}>예시 — 2025년 7월 1일 입사자의 연차, 두 방식으로</h2>
        <p className="mt-2">
          두 방식 모두 입사 첫 1년에는 {formatDateKo(exMonthlyFirst.date)}부터 {formatDateKo(exMonthlyLast.date)}
          까지 한 달 개근마다 1일씩, 월차 11일이 생깁니다. 차이는 그다음부터입니다.
        </p>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <b>입사일 기준</b>: 입사 기념일마다 생깁니다 —{" "}
            {exHireAnnual.map((g) => `${formatDateKo(g.date)}에 ${formatDays(g.days)}일`).join(", ")}
          </li>
          <li>
            <b>회계연도 기준</b>: {formatDateKo(exProrated.date)}에 입사 첫해(2025년) 근무 184일에 비례한{" "}
            {formatDays(exProrated.days)}일(15일 × 184 ÷ 365)이 먼저 생기고, 그 뒤 매년 1월 1일에 생깁니다 —{" "}
            {exFiscalAnnual
              .filter((g) => g.kind !== "prorated")
              .map((g) => `${formatDateKo(g.date)}에 ${formatDays(g.days)}일`)
              .join(", ")}
          </li>
        </ul>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>연도</th>
                <th className={`${th} text-right`}>입사일 기준</th>
                <th className={`${th} text-right`}>누적</th>
                <th className={`${th} text-right`}>회계연도 기준</th>
                <th className={`${th} text-right`}>누적</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {EX.years.map((y) => (
                <tr key={y.year}>
                  <td className="px-2 py-1.5 text-slate-700">{y.year}</td>
                  <td className={`${td} font-medium text-slate-700`}>{formatDays(y.hire)}일</td>
                  <td className={`${td} text-slate-400`}>{formatDays(y.hireCum)}</td>
                  <td className={`${td} font-medium text-slate-700`}>{formatDays(y.fiscal)}일</td>
                  <td className={`${td} text-slate-400`}>{formatDays(y.fiscalCum)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2">
          2026년 한 해에 생기는 연차는 입사일 기준 {formatDays(ex2026.hire)}일(월차 6일 + 7월 1일 15일), 회계연도 기준{" "}
          {formatDays(ex2026.fiscal)}일(월차 6일 + 1월 1일 비례분)입니다. 회계연도 기준은 15일을 1월에 앞당겨 받는
          대신 첫해 몫이 비례분으로 줄어, 같은 날 비교하면 대개 입사일 기준보다 적습니다. 그 차이를 퇴사 때
          정산합니다.
        </p>
        <p className="mt-2 text-xs text-slate-400">
          회계연도 쪽 가산휴가(16일~)는 그 1월 1일까지 실제로 채운 근속연수로 셌습니다. 입사 첫해를 1년으로 쳐서
          가산을 1년 일찍 주는 회사도 있어, 회사마다 다를 수 있습니다. 비례분 소수점도 회사에 따라 올림하거나 시간
          단위로 줍니다(고용노동부 설명자료 예시는 7.5일).
        </p>
      </section>

      {/* 퇴사 정산 예시 */}
      <section className={card}>
        <h2 className={h2}>퇴사 정산 예시 — 언제 그만두느냐에 따라</h2>
        <p className="mt-2">
          같은 2025년 7월 1일 입사자가 회계연도 기준 회사에서 퇴사한다면, 그때까지 생긴 연차 총량을 두 방식으로 세어
          비교합니다. 입사일 기준이 더 많으면 그 차이를 수당으로 받습니다. 아래 날짜는 마지막 근무일(재직 마지막
          날)입니다.
        </p>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>마지막 근무일</th>
                <th className={`${th} text-right`}>입사일</th>
                <th className={`${th} text-right`}>회계연도</th>
                <th className={`${th} text-right`}>정산</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {QUITS.map((q) => (
                <tr key={q.date}>
                  <td className="px-2 py-1.5 whitespace-nowrap text-slate-700">{formatDateKo(q.date)}</td>
                  <td className={td}>{formatDays(q.hireTotal)}일</td>
                  <td className={td}>{formatDays(q.fiscalTotal)}일</td>
                  <td className={`${td} font-semibold ${q.diff > 0 ? "text-indigo-600" : "text-slate-400"}`}>
                    {q.diff > 0 ? `+${formatDays(q.diff)}일` : "없음"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="mt-3 list-disc space-y-1 pl-5">
          <li>
            <b>2026. 6. 30.</b>에 그만두면 입사 1년을 다 채웠어도 15일은 생기지 않습니다. 1년 근로를 마친 다음
            날(7월 1일)에 재직 중이어야 하기 때문입니다. 이때는 회계연도 쪽이 1월 1일 비례분만큼 더 많습니다.
          </li>
          <li>
            <b>2026. 12. 31.</b>에 그만두면 입사일 기준 {formatDays(q1231.hireTotal)}일, 회계연도 기준{" "}
            {formatDays(q1231.fiscalTotal)}일이라 차이 {formatDays(q1231.diff)}일을 수당으로 정산합니다. 월 통상임금
            300만원이면 약 {wonFull(pay300settle.total)}입니다.
          </li>
          <li>
            남은(쓰지 않은) 연차가 있다면 그 수당은 이 정산과 별도로 받습니다. 사용촉진을 했더라도 사용 기한 전에
            퇴사하면 남은 연차는 수당으로 줘야 합니다(고용노동부 2020년 설명자료).
          </li>
        </ul>
        <p className="mt-3">
          <b>1년 계약직</b>도 같은 원리입니다. 2026년 1월 1일부터 12월 31일까지 1년 계약이 끝나 퇴사하면 연차는 월차{" "}
          {contract365.hire.total}일뿐이고, 재직이 2027년 1월 1일까지 이어지면 {contract366.hire.total}일이 됩니다.
          대법원은 1년 기간제 근로자의 연차를 최대 11일로 봤습니다(2021다227100).
        </p>
      </section>

      {/* 연차수당 */}
      <section className={card}>
        <h2 className={h2}>연차수당 계산 예시</h2>
        <p className="mt-2">
          미사용 연차수당 = <b>1일 통상임금 × 쓰지 않은 일수</b>. 주 40시간 근무자의 1일 통상임금은{" "}
          <b>월 통상임금 ÷ 209시간 × 8시간</b>입니다. 209시간은 주 40시간에 유급 주휴 8시간을 더한 48시간을 한 달
          평균으로 바꾼 값입니다(근로기준법 시행령 제6조).
        </p>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left whitespace-nowrap`}>월 통상임금</th>
                <th className={`${th} text-right whitespace-nowrap`}>1일</th>
                {PAY_DAYS.filter((d) => d > 1).map((d) => (
                  <th key={d} className={`${th} text-right whitespace-nowrap`}>
                    {d}일
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {WAGES.map((w) => (
                <tr key={w}>
                  <td className="px-2 py-1.5 whitespace-nowrap text-slate-700">{wonFull(w)}</td>
                  {PAY_DAYS.map((d) => (
                    <td key={d} className={`${td} ${d === 1 ? "font-semibold text-indigo-600" : ""}`}>
                      {wonFull(annualLeavePay(w, d).total)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          세전 금액입니다. 연차수당도 근로소득이라 세금이 붙습니다. 통상임금은 기본급과 매달 정해진 대로
          주는 고정 수당을 합한 금액이고, 회사가 평균임금으로 주기로 정했다면 그 기준을 따릅니다(제60조 제5항).
        </p>
      </section>

      {/* 12월 */}
      <section className={card}>
        <h2 className={h2}>12월에 남은 연차는 어떻게 되나요?</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <b>회계연도 기준 회사</b>: 1월 1일에 받은 연차는 12월 31일까지 써야 하고, 못 쓰면 소멸합니다. 소멸한
            연차는 사용 기한이 끝난 뒤 첫 임금 지급일에 미사용 연차수당으로 받는 것이 원칙입니다(고용노동부 2018.5.
            설명자료).
          </li>
          <li>
            <b>사용촉진을 제대로 했다면 수당이 없습니다</b>: 회계연도 회사 기준으로 7월 1~10일에 남은 일수를 알리고
            사용 시기를 정하라는 서면 촉구, 근로자가 10일 안에 정하지 않으면 10월 31일까지 회사가 사용일을 서면으로
            지정해야 합니다(제61조, 고용노동부 2020년 QA). 절차를 하나라도 빠뜨렸으면 수당을 줘야 합니다.
          </li>
          <li>
            지정된 휴가일에 출근해 일했는데 회사가 노무 수령을 분명히 거부하지 않았거나 일을 시켰다면 수당 의무가
            남습니다(대법원 2019다279283).
          </li>
          <li>
            <b>1년 미만 월차</b>는 12월이 아니라 입사 1년이 되는 날 소멸합니다. 이 월차도 회사가 별도 절차(기한 3개월
            전 촉구, 1개월 전 지정)로 사용촉진을 할 수 있습니다(제61조 제2항).
          </li>
          <li>
            <b>입사일 기준 회사</b>는 12월이 특별하지 않습니다. 각자 연차가 생긴 날부터 1년이 기한입니다.
          </li>
          <li>
            법에 자동 이월 규정은 없습니다. 회사 규정이나 합의로 다음 해로 넘겨 쓰게 하는 곳도 있으니 취업규칙을
            확인하세요. 받지 못한 연차수당은 3년 안에 청구할 수 있습니다(제49조).
          </li>
        </ul>
      </section>

      {/* 예외 */}
      <section className={card}>
        <h2 className={h2}>연차가 없거나 다르게 계산되는 경우</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <b>상시 4명 이하 사업장</b>: 연차 규정(제60조)이 적용되지 않아 법정 연차가 없습니다(제11조, 시행령 제7조
            별표 1). 근로자 수는 아르바이트·계약직을 포함해 세고, 연차는 달마다 센 인원이 직전 1년 동안 계속 5명
            이상이었으면 적용 대상으로 봅니다(시행령 제7조의2). 5인 미만 사업장에 넓혀 적용하는 방안이 논의되고
            있지만, 2026년 12월 5일 현재 법령은 바뀌지 않았습니다.
          </li>
          <li>
            <b>주 15시간 미만 초단시간 근로자</b>: 연차가 없습니다(제18조 제3항). 주 15시간 이상 단시간 근로자는
            통상 근로자 연차를 소정근로시간 비율로 줄여 시간 단위로 받습니다(시행령 별표 2). 이 계산기는 주 40시간
            근로자 기준입니다.
          </li>
          <li>
            <b>출근율 80% 미만인 해</b>: 그 해는 15일 대신 개근한 달마다 1일입니다(제60조 제2항).
          </li>
        </ul>
      </section>

      {/* 단순화 */}
      <section className={card}>
        <h2 className={h2}>계산기가 단순화한 것</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>매달 개근하고 매년 출근율 80% 이상이라고 가정합니다(체크하면 1년 이상 연차를 0일로 둡니다).</li>
          <li>회계연도는 1월 1일~12월 31일로 가정합니다. 4월 등 다른 달에 시작하는 회사는 날짜가 다릅니다.</li>
          <li>
            회계연도 쪽 가산휴가 시점과 비례분 소수점 처리는 회사마다 다릅니다. 실제 정산은 회사가 그동안 준 연차
            합계와 입사일 기준 총량을 비교하면 됩니다.
          </li>
          <li>
            퇴사 정산 수당은 &lsquo;남은 연차 + 정산 차이&rsquo;로 단순 합산했습니다. 이미 소멸한 연차가 있으면 실제
            금액은 달라질 수 있습니다.
          </li>
          <li>연차수당은 주 40시간·통상임금 기준입니다.</li>
        </ul>
        <p className="mt-2 text-slate-500">
          이 페이지는 법령·판례·행정해석을 바탕으로 한 참고용 계산입니다. 회사 취업규칙·근로계약이 법보다 유리하면
          그에 따르며, 내 경우의 정확한 판단은 노무사나 고용노동부 고객상담센터(국번 없이 1350)에 확인하세요. 계산
          기준 전반은{" "}
          <Link href="/data-sources" className={link}>
            데이터 출처와 계산 기준
          </Link>
          에 정리했습니다.
        </p>
      </section>

      {/* 출처 */}
      <section className={card}>
        <h2 className={h2}>근거 자료</h2>
        <ul className="mt-2 space-y-2">
          {ANNUAL_LEAVE_SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} className={`${link} break-words`} target="_blank" rel="noopener">
                {s.label}
              </a>
              <div className="text-xs text-slate-400">{s.desc}</div>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-400">2026년 12월 5일에 확인한 내용입니다.</p>
      </section>

      <section className={card}>
        <h2 className={h2}>함께 보면 좋은 글</h2>
        <ul className="mt-2 space-y-1.5">
          <li>
            <Link href="/guide/annual-leave-reset" className={link}>
              연차는 1월에 리셋될까? 입사일 기준 vs 회계연도 기준 총정리
            </Link>{" "}
            — 두 방식과 퇴사 정산을 글로 정리
          </li>
          <li>
            <Link href="/calc/resignation" className={link}>
              퇴사하면 받는 돈 계산기
            </Link>{" "}
            — 퇴직금·연차수당·마지막 월급·실업급여를 한 번에
          </li>
          <li>
            <Link href="/calc/severance" className={link}>
              퇴직금 계산기
            </Link>{" "}
            — 퇴사 전에 예상 퇴직금 계산
          </li>
          <li>
            <Link href="/calc/severance-table" className={link}>
              2026 퇴직금 계산표
            </Link>{" "}
            — 월급·근속연수별 퇴직금과 퇴직소득세
          </li>
          <li>
            <Link href="/calc/take-home" className={link}>
              연봉 실수령액 계산기
            </Link>{" "}
            — 월급에서 빠지는 4대보험·세금
          </li>
        </ul>
      </section>

      <Faq items={FAQ} />
    </div>
  );
}
