import type { Metadata } from "next";
import Link from "next/link";
import ResignationCalculator from "../ResignationCalculator";
import Faq from "../../components/Faq";
import { wonFull } from "@/lib/salary";
import {
  calcResignation,
  fmtService,
  benefitFloor,
  BENEFIT_DAYS_TABLE,
  BENEFIT_RULES,
  type ResignationInput,
  type ResignationResult,
} from "@/lib/resignation";

export const metadata: Metadata = {
  title: "퇴사하면 받는 돈 계산기 — 퇴직금·연차수당·실업급여 한 번에 (2026)",
  description:
    "입사일·마지막 근무일·월급을 넣으면 퇴직금(퇴직소득세 뺀 세후), 못 쓴 연차수당, 마지막 달 일할 월급, 실업급여 1일 금액과 받는 일수를 한 번에 계산합니다. 퇴사 한 달 전부터 다음 해 5월까지 해야 할 일을 시간 순서 체크리스트로 정리했습니다.",
  keywords: [
    "퇴사하면 받는 돈",
    "퇴사 퇴직금",
    "퇴사 연차수당",
    "실업급여 계산",
    "퇴사 체크리스트",
    "퇴사 시 4대보험",
    "실업급여 자발적 퇴사",
    "퇴직금 IRP",
    "퇴사 건강보험",
    "중도퇴사 연말정산",
  ],
  alternates: { canonical: "/calc/resignation" },
};

// 아래 예시·표의 숫자는 모두 계산기와 같은 함수(lib/resignation.ts)로 빌드 때 계산한다.
const M = 10_000;
const BASE: Omit<ResignationInput, "startDate" | "lastDay" | "monthlyWage" | "ordinaryMonthly"> = {
  annualBonus: 0,
  leaveDays: 0,
  includeLastSalary: true,
  age: 32,
  disabled: false,
  prevInsuredMonths: 0,
  reason: "voluntary",
};

type Example = { title: string; desc: string; input: ResignationInput; r: ResignationResult; alt?: ResignationResult; altLabel?: string };

function ex(o: Partial<ResignationInput> & Pick<ResignationInput, "startDate" | "lastDay" | "monthlyWage">): ResignationInput {
  return { ...BASE, ordinaryMonthly: o.monthlyWage, ...o };
}

const EX1_IN = ex({ startDate: "2024-03-04", lastDay: "2027-03-03", monthlyWage: 350 * M, leaveDays: 5, age: 32 });
const EX2_IN = ex({
  startDate: "2025-09-01",
  lastDay: "2027-02-28",
  monthlyWage: 280 * M,
  leaveDays: 3,
  age: 27,
  reason: "involuntary",
});
const EXAMPLES: Example[] = [
  {
    title: "3년 근무 · 월 350만원 · 이직하려고 스스로 퇴사",
    desc: "2024년 3월 4일 입사, 2027년 3월 3일까지 근무, 상여금 없음, 못 쓴 연차 5일, 만 32세",
    input: EX1_IN,
    r: calcResignation(EX1_IN),
    alt: calcResignation({ ...EX1_IN, reason: "involuntary" }),
    altLabel: "같은 조건으로 권고사직이었다면",
  },
  {
    title: "1년 6개월 근무 · 월 280만원 · 계약기간 만료",
    desc: "2025년 9월 1일 입사, 2027년 2월 28일 계약 만료로 퇴사, 못 쓴 연차 3일, 만 27세",
    input: EX2_IN,
    r: calcResignation(EX2_IN),
  },
];
const [E1, E2] = EXAMPLES;

// 같은 조건을 2026년 이직으로 옮긴 경우(1년 6개월: 2024-09-01 ~ 2026-02-28)
const E2_2026 = calcResignation({ ...EX2_IN, startDate: "2024-09-01", lastDay: "2026-02-28" });

// 1년을 하루 못 채운 경우(퇴직금 0원) 비교
const SHORT = calcResignation({ ...EX1_IN, startDate: "2026-03-04", lastDay: "2027-03-02" });
const FULL1 = calcResignation({ ...EX1_IN, startDate: "2026-03-04", lastDay: "2027-03-03" });

const RULE_YEARS = Object.values(BENEFIT_RULES).sort((a, b) => a.year - b.year);
// 표가 좁은 화면에 들어가도록 줄인 가입기간 이름 (BENEFIT_DAYS_TABLE.bands 와 같은 순서, '이상~미만')
const BAND_SHORT = ["1년 미만", "1~3년", "3~5년", "5~10년", "10년 이상"];

const card =
  "rounded-2xl bg-white p-5 text-sm leading-relaxed text-slate-600 shadow-sm ring-1 ring-slate-100";
const h2 = "text-base font-bold text-slate-800";
const link = "text-indigo-600 hover:underline";
const th = "px-3 py-2 font-medium whitespace-nowrap";
const td = "px-3 py-1.5 text-right tabular-nums whitespace-nowrap";

function ExampleTable({ r, leaveDays }: { r: ResignationResult; leaveDays: number }) {
  const b = r.benefit;
  const rows: [string, string][] = [
    ["재직기간", `${fmtService(r.service)} (${r.serviceDays.toLocaleString()}일)`],
    ["1일 평균임금", `${wonFull(Math.floor(r.dailyAvgWage))} (${r.avgPeriodDays}일 기준)`],
    ["퇴직금 (세전)", wonFull(r.severance)],
    ["퇴직소득세 + 지방소득세", wonFull(r.retirementTax.total)],
    ["퇴직금 (세후)", wonFull(r.severanceNet)],
    [`연차수당 (${leaveDays}일, 세전)`, wonFull(r.leavePay)],
    [`마지막 달 월급 (${r.lastMonth.workedDays}/${r.lastMonth.monthDays}일, 세전)`, wonFull(r.lastMonth.pay)],
    [
      "실업급여",
      b.status === "eligible" ? `${wonFull(b.daily)} × ${b.days}일 = ${wonFull(b.total)}` : "받을 수 없음 (자발적 퇴사)",
    ],
  ];
  return (
    <div className="overflow-hidden rounded-lg ring-1 ring-slate-100">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td className="px-3 py-1.5 text-slate-500">{k}</td>
              <td className="px-3 py-1.5 text-right tabular-nums break-keep">{v}</td>
            </tr>
          ))}
          <tr className="bg-indigo-50/50 font-semibold">
            <td className="px-3 py-2 text-slate-700">합계</td>
            <td className={`${td} text-indigo-600`}>{wonFull(r.total)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

const e1b = E1.alt!.benefit;
const e2b = E2.r.benefit;

const FAQ = [
  {
    q: "퇴사하면 어떤 돈을 받나요?",
    a: "회사에서 받는 돈은 ① 1년 이상 일했으면 법정 퇴직금, ② 쓰지 못한 연차의 수당, ③ 마지막 달 일한 날만큼의 월급입니다. 회사는 퇴직한 날부터 14일 안에 이 돈을 모두 줘야 합니다(근로기준법 제36조, 근로자퇴직급여 보장법 제9조). 여기에 비자발적으로 그만뒀고 고용보험 가입 요건을 채웠다면 고용센터에서 실업급여(구직급여)를 받습니다.",
  },
  {
    q: "스스로 그만둬도 실업급여를 받을 수 있나요?",
    a: "원칙적으로는 받을 수 없습니다(고용보험법 제58조). 다만 임금을 2개월 이상 못 받았거나, 회사 이전 등으로 통근이 왕복 3시간 이상이 됐거나, 질병·부상으로 일하기 어려운데 휴직이 허락되지 않았거나, 직장 내 괴롭힘·성희롱을 당한 경우처럼 고용보험법 시행규칙 별표 2의 정당한 사유가 있으면 자발적 퇴사라도 받을 수 있습니다. 사유를 증명할 자료가 필요합니다.",
  },
  {
    q: "실업급여는 하루에 얼마, 며칠 동안 받나요?",
    a: `1일 금액은 퇴직 전 3개월 평균임금의 60%입니다. 2026년 이직자는 상한 ${wonFull(BENEFIT_RULES[2026].dailyCap)}, 하한 ${wonFull(benefitFloor(BENEFIT_RULES[2026]))}(1일 8시간 근무 기준)입니다. 2027년 이직자는 최저임금(시간급 ${wonFull(BENEFIT_RULES[2027].minWage)}) 인상으로 하한이 ${wonFull(benefitFloor(BENEFIT_RULES[2027]))}이 되는데, 상한을 약 ${wonFull(BENEFIT_RULES[2027].proposedCap ?? 0)}으로 올리는 시행령 개정안은 아직 공포 전입니다. 받는 일수는 퇴사 때 나이(50세 기준)와 고용보험 가입기간에 따라 120~270일입니다. 예를 들어 2027년 2월에 계약 만료로 퇴사한 월 280만원·가입 1년 6개월·27세는 하한이 적용돼 ${wonFull(e2b.daily)} × ${e2b.days}일 = ${wonFull(e2b.total)}입니다.`,
  },
  {
    q: "퇴직금은 통장으로 바로 받나요?",
    a: "법정 퇴직금은 원칙적으로 본인 명의 개인형 퇴직연금(IRP) 계좌로 받고, 계좌를 지정하지 않으면 본인 명의 IRP로 옮겨집니다(근로자퇴직급여 보장법 제9조②③). 55세 이후 퇴직, 퇴직금 300만원 이하(고용노동부 고시), 사망 등은 예외라 통장으로 받을 수 있습니다(같은 법 시행령 제3조의2). IRP에 넣어 두는 동안은 퇴직소득세를 떼지 않고, 해지해 일시금으로 찾으면 그때 원천징수됩니다. 통장으로 받았더라도 60일 안에 IRP 등 연금계좌에 넣으면 세금을 미룰 수 있고(소득세법 제146조②), 연금으로 나눠 받으면 퇴직소득세의 70%(실제 수령 10년차 이후 60%, 20년 초과 50%)만 냅니다.",
  },
  {
    q: "1년에서 며칠 모자라면 퇴직금이 정말 0원인가요?",
    a: `네. 계속근로기간이 1년 미만이면 퇴직금 제도가 적용되지 않습니다(근로자퇴직급여 보장법 제4조①). 예를 들어 2026년 3월 4일 입사자가 2027년 3월 2일까지만 일하면 퇴직금이 ${wonFull(SHORT.severance)}이지만, 하루 더 일해 3월 3일까지 근무하면 ${wonFull(FULL1.severance)}(월 350만원 기준, 세전)이 생깁니다. 4주 평균 주 15시간 미만으로 일한 경우도 퇴직금이 없습니다.`,
  },
  {
    q: "남은 연차는 쓰고 나가는 게 나은가요, 수당으로 받는 게 나은가요?",
    a: "연차를 쓰면 그 기간도 재직기간이라 월급이 그대로 나오고 퇴직일이 늦춰져 퇴직금 재직일수도 늘어납니다. 수당으로 받으면 1일 통상임금 × 남은 일수를 받고 더 일찍 퇴사(이직)할 수 있습니다. 금액 차이는 크지 않은 편이니 이직 일정에 맞춰 고르되, 회사가 법에 따른 연차 사용 촉진(근로기준법 제61조)을 했다면 수당이 없을 수 있으니 미리 확인하세요. 입사 1년 만에 그만둘 때는 2년 차 연차 15일이 1년을 채운 다음 날(366일째)까지 근로관계가 있어야 생긴다는 점도 알아 두세요(고용노동부 행정해석, 2021.12.16).",
  },
  {
    q: "사직서를 냈는데 회사가 수리를 안 해 주면 어떻게 되나요?",
    a: "기간을 정하지 않은 근로계약이면 근로자는 언제든 해지를 통고할 수 있고, 회사가 받아 주지 않아도 통고 후 1개월이 지나면 효력이 생깁니다(민법 제660조②). 월급처럼 기간으로 보수를 정했다면 통고한 임금 지급기간의 다음 1기가 지나야 합니다(같은 조 ③). 그 전에 출근하지 않으면 결근으로 처리돼 평균임금(퇴직금)이 줄 수 있으니, 인수인계 일정을 맞춰 퇴사일을 합의하는 편이 안전합니다.",
  },
  {
    q: "퇴사하면 건강보험은 어떻게 되나요?",
    a: "마지막 근무일 다음 날 직장가입자에서 지역가입자로 자격이 바뀝니다(국민건강보험법 제9조). 회사가 상실 신고를 하면 지역 전환은 따로 신고하지 않아도 되고, 가족 중 직장가입자의 피부양자 요건(소득·재산)을 갖추면 피부양자로 올릴 수 있습니다. 퇴직 전 18개월 중 직장가입자 기간이 통산 1년 이상이면 '임의계속가입'을 신청해 최대 36개월 동안 직장 때 보수 기준 보험료를 낼 수 있는데, 전액 본인 부담이지만 50%를 경감해 줘 재직 때 내던 본인 몫과 비슷합니다(국민건강보험법 제110조, 보건복지부 고시). 지역보험료가 더 비쌀 때 유리하니 첫 지역보험료 고지서를 받고 비교해 보세요.",
  },
  {
    q: "퇴사한 해의 연말정산은 어떻게 하나요?",
    a: "회사가 퇴사하는 달 월급을 줄 때 그해 퇴직일까지의 소득으로 연말정산을 합니다(소득세법 제137조). 공제는 근로자가 낸 서류대로 반영하므로, 카드·의료비·보험료 서류를 내지 않으면 보통 본인 기본공제와 4대보험료 정도만 들어갑니다. 그해 안에 다시 취업하면 새 회사가 전 직장 소득을 합산해 정산하고(제138조), 재취업하지 않았다면 다음 해 5월 종합소득세 확정신고(제70조)로 빠진 공제를 넣어 돌려받을 수 있습니다. 근로소득만 있으면 신고 의무는 없지만 환급을 받으려면 신고해야 합니다.",
  },
];

export default function ResignationPage() {
  const r26 = BENEFIT_RULES[2026];
  const r27 = BENEFIT_RULES[2027];
  return (
    <div className="space-y-6">
      <Link href="/calc" className="text-sm text-indigo-600 hover:underline">
        ← 머니계산기
      </Link>

      <div>
        <h1 className="text-2xl font-bold leading-snug">🚪 퇴사하면 받는 돈 계산기</h1>
        <p className="mt-1 text-sm text-slate-500">
          퇴직금(세후) · 못 쓴 연차수당 · 마지막 달 월급 · 실업급여 · 퇴사 전후 체크리스트
        </p>
      </div>

      <ResignationCalculator />

      <section className={card}>
        <p>
          퇴사할 때 받는 돈은 크게 <b>회사에서 받는 돈</b>(퇴직금, 못 쓴 연차수당, 마지막 달 월급)과{" "}
          <b>고용센터에서 받는 돈</b>(실업급여) 두 가지입니다. 회사 돈은 퇴직일부터 14일 안에 정산되고, 실업급여는
          비자발적 퇴사이거나 정당한 사유가 있을 때만 신청할 수 있습니다. 예를 들어 월 350만원을 받으며 3년 일한 뒤
          이직하려고 그만두면 퇴직금 세후 {wonFull(E1.r.severanceNet)}과 연차 5일 수당{" "}
          {wonFull(E1.r.leavePay)}을 받고, 같은 조건이 권고사직이었다면 실업급여 {wonFull(e1b.total)}이 더해집니다.
        </p>
        <p className="mt-2 text-slate-500">
          퇴직금만 따로 보려면{" "}
          <Link href="/calc/severance" className={link}>
            퇴직금 계산기
          </Link>
          와{" "}
          <Link href="/calc/severance-table" className={link}>
            퇴직금 계산표
          </Link>
          , 남은 연차 일수는{" "}
          <Link href="/calc/annual-leave" className={link}>
            연차 계산기
          </Link>
          에서 확인할 수 있어요.
        </p>
      </section>

      {/* ── 타임라인 체크리스트 ── */}
      <section className={card}>
        <h2 className={h2}>퇴사 타임라인 체크리스트</h2>
        <p className="mt-1 text-slate-500">퇴사 한 달 전부터 다음 해 5월까지, 시간 순서대로 챙길 일입니다.</p>
        <ol className="mt-3 space-y-4">
          <Step when="퇴사 1~2개월 전" title="퇴사일 정하고 알리기">
            <li>
              <b>퇴직 통보 기간 확인:</b> 취업규칙·근로계약서에 &lsquo;30일 전 통보&rsquo; 같은 규정이 있는지 봅니다.
              회사가 사직서를 받아 주지 않아도 기간을 정하지 않은 계약이면 통고 후 1개월(월급제는 통고한 달의 다음
              임금 지급기간)이 지나면 효력이 생깁니다(민법 제660조).
            </li>
            <li>
              <b>1년·성과급 날짜 확인:</b> 근속 1년이 되기 직전이면 하루 차이로 퇴직금 전체가 갈립니다(입사일이 3월
              4일이면 다음 해 3월 3일까지 근무해야 1년). 성과급·상여금이
              &lsquo;지급일 현재 재직자&rsquo;에게만 나온다면 지급일 이후로 퇴사일을 잡는 편이 낫고, 퇴직 전 1년 동안
              받은 상여금은 3/12이 평균임금에 들어가 퇴직금을 키웁니다.
            </li>
            <li>
              <b>연차 소진 vs 수당:</b> 남은 연차를 쓰고 나갈지, 수당으로 받을지 정합니다. 연차를 쓰는 기간도
              재직기간입니다.
            </li>
            <li>
              <b>실업급여 대상인지 확인:</b> 권고사직·계약만료라면 사직서에 &lsquo;개인 사정&rsquo;이라고 쓰지 말고
              실제 사유를 적습니다. 회사가 고용센터에 내는 이직확인서의 이직 사유가 수급 판단의 출발점입니다.
            </li>
            <li>
              <b>IRP 계좌 만들기:</b> 퇴직금은 원칙적으로 본인 명의 IRP 계좌로 들어오므로 은행·증권사에서 미리 개설해
              회사에 알려 줍니다.
            </li>
          </Step>
          <Step when="마지막 근무일" title="4대보험 상실 · 서류 챙기기">
            <li>
              마지막 근무일 <b>다음 날</b>이 퇴직일이자 4대보험(건강·국민연금·고용) 직장 자격을 잃는 날입니다
              (국민건강보험법 제9조, 국민연금법 제12조, 고용보험법 제14조). 이날부터 가족의 피부양자나 지역가입자로
              바뀝니다.
            </li>
            <li>
              퇴사한 달의 건강보험료·국민연금 보험료는 며칠을 일했든 <b>한 달 치를 직장 기준</b>으로 내고(일할 계산 없음),
              지역보험료는 다음 달부터 붙습니다(국민건강보험법 제69조, 국민연금법 제17조).
            </li>
            <li>
              회사에 <b>경력(재직)증명서</b>, <b>근로소득 원천징수영수증</b>(퇴사 달 연말정산 결과), 필요하면{" "}
              <b>퇴직금 산정 내역</b>을 요청합니다.
            </li>
            <li>
              회사는 이직일이 속한 달의 다음 달 15일까지 고용보험 자격 상실을 신고하고(근로자가 더 빨리 요구하면 지체
              없이, 고용보험법 시행령 제7조), 근로자가 이직확인서를 요청하면 10일 안에 발급해야 합니다(시행규칙
              제82조의2). 실업급여를 받을 예정이면 이직 사유가 실제와 맞게 처리되는지 확인합니다.
            </li>
          </Step>
          <Step when="퇴직일부터 14일 안" title="퇴직금·연차수당·마지막 월급 정산">
            <li>
              회사는 퇴직일(지급 사유가 생긴 날)부터 <b>14일 안에</b> 임금·퇴직금·연차수당 등 모든 금품을 줘야 합니다.
              당사자가 합의하면 기일을 늦출 수 있습니다(근로기준법 제36조, 근로자퇴직급여 보장법 제9조①).
            </li>
            <li>
              늦어지면 15일째부터 연 20% 지연이자가 붙고(근로기준법 제37조, 시행령 제17조), 끝내 못 받으면 고용노동부에
              임금체불 진정을 낼 수 있습니다(고객상담센터 1350).
            </li>
            <li>
              퇴직금은 본인이 지정한 IRP 계좌로 들어오고(지정하지 않으면 본인 명의 IRP로 이전), 그 안에 두는 동안
              퇴직소득세가 미뤄집니다(근로자퇴직급여 보장법 제9조, 소득세법 제146조). 해지해 일시금으로 찾으면 그때
              원천징수되고, 연금으로 나눠 받으면 퇴직소득세의 70%(실제 수령 10년차 이후 60%)만 냅니다. 55세 이후 퇴직이나
              퇴직금 300만원 이하 등은 통장으로 받을 수 있습니다.
            </li>
            <li>
              마지막 월급에서 <b>건강보험료 퇴직정산</b>(그해 받은 보수로 보험료를 다시 계산한 차액)이 빠지거나 돌아올 수
              있고(국민건강보험법 시행령 제39조), 퇴사하는 달 <b>중도퇴사 연말정산</b>도 함께 반영됩니다. 그해 성과급을
              많이 받았다면 건강보험료를 더 낼 수 있습니다.
            </li>
          </Step>
          <Step when="퇴사 직후 (늦어도 수급기간 안)" title="실업급여 신청">
            <li>
              고용24(work24.go.kr)에서 구직 신청 → 수급자격 신청자 교육(온라인 가능) → 신분증을 들고 거주지 관할
              고용센터에 수급자격 인정 신청 순서입니다. 고용센터는 원칙적으로 접수 후 14일 안에 수급 여부를 정하고, 이후
              1~4주마다 지정된 날에 재취업 활동을 신고해 실업 인정을 받아야 지급됩니다(고용보험법 제44조).
            </li>
            <li>
              실업급여는 <b>퇴직 다음 날부터 12개월</b> 안에만 받을 수 있어, 신청이 늦으면 소정급여일수를 다 못 받을 수
              있습니다(고용보험법 제48조). 신청 후 처음 7일은 대기기간이라 지급되지 않습니다(제49조).
            </li>
          </Step>
          <Step when="퇴사 후 1~2개월" title="건강보험·국민연금 정리">
            <li>
              <b>피부양자:</b> 가족(배우자·부모·자녀 등)이 직장가입자이고 소득·재산 요건을 갖추면 피부양자로 올려 보험료를
              내지 않습니다.
            </li>
            <li>
              <b>임의계속가입:</b> 퇴직 전 18개월 중 직장가입자 기간이 통산 1년 이상이면, 지역보험료 첫 고지서의
              납부기한에서 2개월이 지나기 전까지 신청해 최대 36개월 동안 직장 때 보수(최근 12개월 평균) 기준 보험료를 낼
              수 있습니다. 전액 본인 부담이지만 50%를 경감해 재직 때 본인 몫과 비슷합니다(국민건강보험법 제110조,
              보건복지부 고시).
            </li>
            <li>
              <b>지역가입자:</b> 둘 다 아니면 소득·재산으로 매긴 지역보험료를 냅니다. 회사가 상실 신고를 하면 지역 전환은
              자동입니다.
            </li>
            <li>
              <b>국민연금:</b> 소득이 없으면 납부예외를 신청할 수 있습니다(그 기간은 가입기간에서 빠짐, 국민연금법
              제91조). 실업급여를 받는다면 연금보험료의 25%만 내고 75%를 지원받는 <b>실업크레딧</b>(2026년 월 최대
              4만 9,860원 지원, 생애 최대 12개월)을 구직급여가 끝난 달의 다음 달 15일까지 신청할 수 있습니다.
            </li>
          </Step>
          <Step when="다음 해 5월" title="종합소득세 신고 (재취업 안 했을 때)">
            <li>
              퇴사 때 회사가 한 연말정산(소득세법 제137조)에는 서류를 따로 내지 않았다면 카드·의료비·보험료 공제가 빠져
              있습니다. 그해 안에 재취업하지 않았다면 다음 해 5월 1~31일 종합소득세 확정신고(홈택스)로 빠진 공제를 넣어
              환급받을 수 있습니다. 재취업했다면 새 회사가 연말정산 때 전 직장 소득을 합산합니다(제138조).
            </li>
            <li>
              1~2월에 퇴사한다면 지난해분 연말정산을 회사가 언제 처리하는지 먼저 확인하고, 간소화 자료(1월 중순 개통)를
              내고 나가는 편이 좋습니다. 처리되지 않았거나 공제가 빠졌다면 역시 5월 신고로 바로잡을 수 있습니다.
            </li>
            <li>
              공제 항목과 계산 순서는{" "}
              <Link href="/calc/year-end-tax" className={link}>
                2026 연말정산 계산기
              </Link>
              에서 미리 볼 수 있어요.
            </li>
          </Step>
        </ol>
      </section>

      {/* ── 예시 ── */}
      <section className={card}>
        <h2 className={h2}>계산 예시 2가지</h2>
        <p className="mt-1 text-slate-500">
          계산기와 같은 식으로 계산했습니다. 두 예시 모두 2027년 초 퇴사라 실업급여는 2027년 이직자 기준(현행 규정)입니다.
        </p>
        <div className="mt-3 space-y-5">
          {EXAMPLES.map((e) => (
            <div key={e.title}>
              <h3 className="font-semibold text-slate-700">{e.title}</h3>
              <p className="mt-0.5 mb-2 text-xs leading-relaxed text-slate-400">{e.desc}</p>
              <ExampleTable r={e.r} leaveDays={e.input.leaveDays} />
              {e.alt && (
                <p className="mt-2 text-slate-500">
                  {e.altLabel}: 평균임금의 60%는 {wonFull(e.alt.benefit.rawDaily)}이지만 2027년 이직자는 현행
                  상한({wonFull(e.alt.benefit.cap)})이 하한보다 낮아 <b>1일 {wonFull(e.alt.benefit.daily)}</b>, 가입 3년
                  이상·50세 미만이라 {e.alt.benefit.days}일 → 실업급여 <b>{wonFull(e.alt.benefit.total)}</b>이 더해져 합계{" "}
                  {wonFull(e.alt.total)}입니다.
                  {e.alt.benefit.proposed &&
                    ` 상한 개정안이 확정되면 1일 ${wonFull(e.alt.benefit.proposed.daily)}, 총 ${wonFull(e.alt.benefit.proposed.total)}로 늘어납니다.`}
                </p>
              )}
            </div>
          ))}
        </div>
        <p className="mt-3 text-slate-500">
          두 번째 예시는 평균임금의 60%({wonFull(e2b.rawDaily)})가 하한보다 낮아 하한 {wonFull(e2b.floor)}을 받습니다.
          월급이 적을수록 하한 덕분에 실제로는 평균임금의 60%보다 많이 받는 셈입니다. 2026년에 퇴사했다면 하한이{" "}
          {wonFull(benefitFloor(BENEFIT_RULES[2026]))}이라 같은 조건에서 {wonFull(E2_2026.benefit.total)}입니다.
        </p>
      </section>

      {/* ── 실업급여 표 ── */}
      <section className={card}>
        <h2 className={h2}>실업급여 받는 일수 (소정급여일수)</h2>
        <p className="mt-1 text-slate-500">
          퇴사(이직)일 현재 나이와 고용보험 가입기간(피보험기간)으로 정해집니다. 1~3년은 1년 이상 3년 미만이라는 뜻입니다. 고용보험법 제50조 [별표 1], 2019년
          10월 1일 이후 이직자부터 적용.
        </p>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>가입기간</th>
                <th className={`${th} text-right`}>50세 미만</th>
                <th className="px-3 py-2 text-right font-medium">50세 이상·장애인</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {BENEFIT_DAYS_TABLE.bands.map((band, i) => (
                <tr key={band}>
                  <td className="px-3 py-1.5 font-medium whitespace-nowrap text-slate-700">{BAND_SHORT[i]}</td>
                  <td className={td}>{BENEFIT_DAYS_TABLE.under50[i]}일</td>
                  <td className={td}>{BENEFIT_DAYS_TABLE.over50[i]}일</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mt-5 font-semibold text-slate-700">1일 금액의 상한·하한 (하루 8시간 근무 기준)</h3>
        <div className="mt-2 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>이직 연도</th>
                <th className={`${th} text-right`}>1일 상한</th>
                <th className={`${th} text-right`}>1일 하한</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {RULE_YEARS.map((y) => (
                <tr key={y.year}>
                  <td className="px-3 py-1.5 font-medium break-keep text-slate-700">
                    {y.year}년
                    <span className="block text-xs font-normal text-slate-400">최저임금 {y.minWage.toLocaleString()}원</span>
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums break-keep">
                    {wonFull(y.dailyCap)}
                    {y.proposedCap && <span className="block text-xs text-slate-400">개정안 약 {wonFull(y.proposedCap)}</span>}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums break-keep">{wonFull(benefitFloor(y))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          1일 금액 = 퇴직 전 3개월 평균임금 × 60%(고용보험법 제46조①). 상한 {wonFull(r26.dailyCap)}은 기초일액 상한
          11만 3,500원(고용보험법 시행령 제68조, 2026년 1월 1일 시행)의 60%이고, 하한은 이직 당시 최저임금 × 1일
          소정근로시간 × 80%(제45조④·제46조)라 하루 8시간보다 짧게 일했다면 하한도 낮아집니다. 어느 해 기준을 쓰는지는
          이직일(마지막 근무일)로 정해집니다.
        </p>

        <h3 className="mt-5 font-semibold text-slate-700">2027년에 퇴사하면 달라지는 점</h3>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <b>하한이 오릅니다(확정).</b> 2027년 최저임금이 시간급 {wonFull(r27.minWage)}으로 고시돼(고용노동부 고시
            제2026-60호) 1일 하한은 {wonFull(benefitFloor(r27))}입니다.
          </li>
          <li>
            <b>상한은 아직 확정 전입니다.</b> 하한이 지금 상한({wonFull(r27.dailyCap)})보다 높아지자 정부는 상한을
            &lsquo;최저임금 × 8시간 × 1.374&rsquo;(기초일액 기준)로 최저임금에 연동하는 시행령 개정안을 2026년 9월
            입법예고했습니다(2027년 1월 1일 시행 예정). 이 산식이면 1일 상한은 약 {wonFull(r27.proposedCap ?? 0)}입니다.
            공포 전까지는 현행 규정대로 하루 8시간 근무자 모두 하한 {wonFull(benefitFloor(r27))}을 받는 것으로
            계산했습니다.
          </li>
          <li>
            <b>받는 일수(120~270일)는 그대로입니다.</b> 2026년에 소정급여일수가 바뀌었다는 이야기가 있지만 별표 1은 2019년
            개정본 그대로이고, 반복 수급 감액이나 대기기간 연장도 법에 들어가지 않았습니다.
          </li>
          <li>
            2026년 3월 개정 고용보험법으로 2028년 1월 1일 이후 이직자부터는 기초일액을 이직 전 1년간 보수로 계산합니다.
            2027년까지 이직자는 지금처럼 퇴직 전 3개월 평균임금 기준입니다.
          </li>
        </ul>
      </section>

      {/* ── 예외 사유 ── */}
      <section id="exceptions" className={`${card} scroll-mt-4`}>
        <h2 className={h2}>자발적 퇴사인데 실업급여를 받을 수 있는 경우</h2>
        <p className="mt-1 text-slate-500">
          고용보험법 시행규칙 [별표 2] &lsquo;수급자격이 제한되지 않는 정당한 이직 사유&rsquo; 요약입니다. 실제 인정
          여부는 고용센터가 증빙을 보고 판단합니다.
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            이직 전 1년 안에 <b>2개월 이상</b> 다음 일이 있었던 경우: 채용 때 제시한 것보다 낮은 근로조건, 임금 체불,
            최저임금 미달 지급, 연장근로 제한(주 12시간) 위반, 휴업으로 평균임금의 70% 미만을 받음
          </li>
          <li>종교·성별·신체장애·노조 활동 등을 이유로 한 불합리한 차별</li>
          <li>직장 내 성희롱·성폭력 등 성적 괴롭힘, 직장 내 괴롭힘(근로기준법 제76조의2)</li>
          <li>회사의 도산·폐업이 확실하거나 대량 감원이 예정된 경우</li>
          <li>
            합병·사업 폐지·직제 개편·경영 악화 등으로 회사가 퇴직을 권고했거나(권고사직), 인원 감축 계획에 따른 희망퇴직에
            응한 경우
          </li>
          <li>사업장 이전, 다른 지역 전근, 배우자·부양 친족과 함께 살기 위한 이사 등으로 통근이 왕복 3시간 이상이 된 경우</li>
          <li>부모나 동거 친족의 질병·부상으로 30일 이상 간호가 필요한데 휴가·휴직이 허용되지 않은 경우</li>
          <li>중대재해가 난 사업장에서 시정이 안 돼 같은 재해 위험에 노출된 경우</li>
          <li>
            체력 부족, 질병·부상 등으로 업무가 어려운데 업무 전환·휴직이 허용되지 않은 경우(의사 소견서 등으로 객관적으로
            인정돼야 함)
          </li>
          <li>임신·출산, 만 8세 이하 또는 초등 2학년 이하 자녀 육아, 병역 의무로 일하기 어려운데 휴가·휴직이 허용되지 않은 경우</li>
          <li>사업 내용이 법령 개정으로 위법이 된 경우</li>
          <li>정년이 되었거나 계약기간이 끝나 회사를 계속 다닐 수 없게 된 경우</li>
          <li>그 밖에 다른 근로자라도 같은 상황이면 이직했을 것이라고 객관적으로 인정되는 경우</li>
        </ul>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          비자발적 퇴사라도 금고 이상의 형, 회사에 막대한 손해, 장기간 무단결근처럼 중대한 귀책사유로 해고됐거나, 전직·
          자영업을 하려고 그만둔 경우는 받을 수 없습니다(고용보험법 제58조). 별표 2는 2024년 7월 1일 개정본이 현재
          기준입니다.
        </p>
      </section>

      {/* ── 계산 방법 ── */}
      <section className={card}>
        <h2 className={h2}>계산 방법과 근거</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <b>1일 평균임금</b> = 퇴직일 전 3개월 임금 총액 ÷ 그 기간 일수(89~92일). 상여금은 1년 치의 3/12을 더합니다
            (근로기준법 제2조①6).
          </li>
          <li>
            <b>퇴직금</b> = 1일 평균임금 × 30 × 재직일수 ÷ 365. 계속근로 1년 이상, 4주 평균 주 15시간 이상일 때만
            (근로자퇴직급여 보장법 제4조·제8조). 재직일수는 입사일부터 마지막 근무일까지입니다.
          </li>
          <li>
            <b>퇴직소득세</b>는 2023년 이후 퇴직분 기준(근속연수공제 → 환산급여 → 환산급여공제 → 기본세율 → × 근속연수
            ÷ 12)이며 지방소득세 10%를 더했습니다(소득세법 제48조·제55조).{" "}
            <Link href="/calc/severance-table" className={link}>
              퇴직금 계산표
            </Link>
            와 같은 식입니다.
          </li>
          <li>
            <b>연차수당</b> = 1일 통상임금 × 남은 일수. 1일 통상임금 = 월 통상임금 ÷ 209시간 × 8시간(근로기준법 시행령
            제6조, 주 40시간 기준).
          </li>
          <li>
            <b>마지막 달 월급</b> = 월급 × 그 달 근무 일수 ÷ 그 달 일수(역일 기준). 회사에 따라 소정근로일 기준이나 30일
            기준으로 일할하기도 합니다.
          </li>
          <li>
            <b>실업급여</b> = 1일 금액(평균임금 × 60%, 상한·하한 적용) × 소정급여일수. 수급 요건은 이직 전 18개월 동안
            보수를 받은 날(피보험단위기간)이 180일 이상일 것(고용보험법 제40조). 계산기는 주 5일 근무·유급 주휴를 가정해
            달력 일수의 6/7로 어림합니다.
          </li>
        </ul>
        <h3 className="mt-4 font-semibold text-slate-700">계산기에 넣지 않은 것</h3>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>평균임금이 통상임금보다 낮을 때 통상임금으로 바꾸는 규정(근로기준법 제2조②), 퇴직 전 3개월에 휴직·결근이 있는 경우</li>
          <li>퇴직연금(DB·DC) 가입자의 실제 적립금, 중간정산, 회사가 따로 주는 퇴직위로금·희망퇴직금</li>
          <li>연차수당·마지막 월급에서 빠지는 4대보험·소득세, 건강보험 퇴직정산, 중도퇴사 연말정산 환급·추가 납부</li>
          <li>실업급여: 1일 소정근로시간이 8시간 미만인 경우의 하한, 반복 수급, 이직 사유에 대한 고용센터 판단, 조기재취업 수당</li>
        </ul>
      </section>

      {/* ── 함께 보기 ── */}
      <section className={card}>
        <h2 className={h2}>함께 보면 좋은 계산기</h2>
        <ul className="mt-2 space-y-1.5">
          <li>
            <Link href="/calc/severance" className={link}>
              퇴직금 계산기
            </Link>{" "}
            — 월급과 근속기간만으로 빠르게
          </li>
          <li>
            <Link href="/calc/severance-table" className={link}>
              2026 퇴직금 계산표
            </Link>{" "}
            — 월급·근속연수별 퇴직금과 퇴직소득세
          </li>
          <li>
            <Link href="/calc/annual-leave" className={link}>
              연차 계산기
            </Link>{" "}
            — 입사일로 남은 연차 일수 계산
          </li>
          <li>
            <Link href="/calc/year-end-tax" className={link}>
              2026 연말정산 계산기
            </Link>{" "}
            — 퇴사한 해 5월 신고 전에 미리 보기
          </li>
          <li>
            <Link href="/calc/salary" className={link}>
              연봉 계산기
            </Link>
            {" · "}
            <Link href="/calc/take-home" className={link}>
              실수령액 계산기
            </Link>{" "}
            — 이직할 회사 연봉 비교
          </li>
        </ul>
      </section>

      <Faq items={FAQ} />

      {/* ── 출처 ── */}
      <section className={card}>
        <h2 className={h2}>출처</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          {SOURCES.map((s) => (
            <li key={s.url}>
              <a href={s.url} className={link} target="_blank" rel="noopener">
                {s.name}
              </a>
              {s.note && <span className="text-slate-400"> — {s.note}</span>}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-slate-500">
          계산 기준 전반은{" "}
          <Link href="/data-sources" className={link}>
            데이터 출처와 계산 기준
          </Link>
          에 정리했습니다.
        </p>
        <p className="mt-3 text-xs leading-relaxed text-slate-400">
          이 페이지의 숫자는 법령 공식에 따른 참고용 추정치이며 법률 자문이 아닙니다. 실제 퇴직금·수당은 회사의 임금
          규정과 지급 내역에 따라, 실업급여는 고용센터의 수급자격 판단에 따라 달라집니다. 중요한 결정 전에는
          고용노동부 고객상담센터(국번 없이 1350)나 공인노무사에게 확인하세요.
        </p>
      </section>
    </div>
  );
}

function Step({ when, title, children }: { when: string; title: string; children: React.ReactNode }) {
  return (
    <li className="border-l-2 border-indigo-100 pl-4">
      <div className="text-xs font-semibold text-indigo-500">{when}</div>
      <div className="mt-0.5 font-semibold text-slate-800">{title}</div>
      <ul className="mt-1.5 list-disc space-y-1 pl-4">{children}</ul>
    </li>
  );
}

const LAW = "https://www.law.go.kr/법령";
const SOURCES: { name: string; url: string; note?: string }[] = [
  { name: "근로기준법", url: `${LAW}/근로기준법`, note: "제2조(평균임금), 제36조(금품 청산), 제37조(지연이자), 제60조·제61조(연차)" },
  { name: "근로기준법 시행령", url: `${LAW}/근로기준법시행령`, note: "제6조(통상임금), 제17조(지연이자율 연 20%)" },
  { name: "근로자퇴직급여 보장법", url: `${LAW}/근로자퇴직급여보장법`, note: "제4조(1년·주 15시간), 제8조(30일분), 제9조(14일·IRP 이전)" },
  { name: "근로자퇴직급여 보장법 시행령", url: `${LAW}/근로자퇴직급여보장법시행령`, note: "제3조의2(IRP 이전 예외: 55세 이후 퇴직, 300만원 이하 등)" },
  { name: "민법 제660조", url: `${LAW}/민법/제660조`, note: "기간 약정 없는 고용의 해지 통고 (제정 이후 개정 없음)" },
  { name: "고용노동부 — 1년 근로 후 퇴직 시 연차 행정해석 변경(2021.12.16)", url: "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=13052", note: "366일째 근로관계가 있어야 15일 발생" },
  { name: "고용보험법", url: `${LAW}/고용보험법`, note: "제40조(수급 요건), 제44조(실업 인정), 제45조·제46조(기초일액·구직급여일액·하한), 제48조(수급기간), 제49조(대기기간), 제50조·별표 1(소정급여일수·피보험기간 합산), 제58조(수급자격 제한)" },
  { name: "고용보험법 시행령", url: `${LAW}/고용보험법시행령`, note: "제7조(자격 상실 신고), 제68조(기초일액 상한 11만 3,500원)" },
  { name: "고용보험법 시행규칙", url: `${LAW}/고용보험법시행규칙`, note: "제82조의2(이직확인서), 별표 2(정당한 이직 사유)" },
  { name: "고용노동부 — 2027년 적용 최저임금 고시(제2026-60호)", url: "https://www.moel.go.kr/info/lawinfo/instruction/view.do?bbs_seq=20260800150", note: "시간급 10,700원" },
  { name: "고용노동부 — 고용보험법 시행령 일부개정령안 입법예고(공고 제2026-446호)", url: "https://www.moel.go.kr/info/lawinfo/lawmaking/view.do?bbs_seq=20260900700", note: "구직급여 상한 최저임금 연동, 2027.1.1 시행 예정(공포 전)" },
  { name: "고용노동부 — 실업급여 신청 절차 FAQ", url: "https://www.moel.go.kr/faq/faqView.do?seqRepeat=219" },
  { name: "국민건강보험법", url: `${LAW}/국민건강보험법`, note: "제9조(자격 변동), 제69조(보험료 부과 월), 제110조(임의계속가입)" },
  { name: "국민건강보험법 시행령", url: `${LAW}/국민건강보험법시행령`, note: "제39조(퇴직 시 보험료 정산), 제77조(임의계속 36개월)" },
  { name: "국민건강보험공단 — 임의계속가입자 보험료 경감 고시", url: "https://www.nhis.or.kr/lm/lmxsrv/law/lawFullContent.do?SEQ=1400", note: "보수월액보험료 50% 경감" },
  { name: "국민연금법", url: `${LAW}/국민연금법`, note: "제12조(자격 상실), 제17조(가입기간), 제19조의2(실업크레딧), 제91조(납부 예외)" },
  { name: "국민연금공단 — 실업크레딧", url: "https://www.nps.or.kr/pnsinfo/ntpsklg/getOHAF0097M0.do", note: "보험료 75% 지원, 생애 최대 12개월" },
  { name: "소득세법", url: `${LAW}/소득세법`, note: "제12조(실업급여 비과세), 제48조·제55조(퇴직소득세), 제70조(확정신고), 제137조·제138조(중도퇴사·재취업 연말정산), 제146조(퇴직소득 과세이연)" },
  { name: "국세청 — 연금소득 원천징수방법", url: "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7888", note: "이연퇴직소득 연금수령 시 70%·60%·50%" },
  { name: "국세청 — 종합소득세 확정신고 안내", url: "https://www.nts.go.kr/nts/cm/cntnts/cntntsView.do?cntntsId=7664&mi=2224" },
  { name: "고용24 — 실업급여", url: "https://www.work24.go.kr", note: "구직 등록·수급자격 신청" },
];
