import type { Metadata } from "next";
import Link from "next/link";
import YearEndTaxCalculator from "../YearEndTaxCalculator";
import Faq from "../../components/Faq";
import { wonFull } from "@/lib/salary";
import {
  calcYearEndTax,
  estimateWithholding,
  DEFAULT_INPUT,
  EMPTY_CARD,
  type YearEndInput,
  type YearEndResult,
} from "@/lib/year-end-tax";

export const metadata: Metadata = {
  title: "2026 연말정산 계산기 — 환급 예상액 미리 계산 (2027년 1월 정산)",
  description:
    "2026년 귀속 연말정산 환급액을 미리 계산합니다. 총급여·카드 사용액·연금저축·월세·의료비·교육비를 넣으면 국세청 계산 순서대로 결정세액과 예상 환급(추가 납부)액을 보여 줍니다. 자녀 수에 따른 카드 공제 한도 등 2026년 바뀐 세법을 반영했습니다.",
  keywords: [
    "연말정산 계산기",
    "2026 연말정산",
    "연말정산 환급 계산",
    "연말정산 미리보기",
    "13월의 월급",
    "2026년 귀속 연말정산",
    "연말정산 환급 예상",
  ],
  alternates: { canonical: "/calc/year-end-tax" },
};

// 아래 예시 숫자는 모두 lib/year-end-tax.ts(계산기와 같은 함수)로 빌드 때 계산한다.
const M = 10_000;
const MEAL_YEAR = 2_400_000; // 비과세 식대 월 20만원 × 12

function example(o: Partial<YearEndInput>): { input: YearEndInput; r: YearEndResult } {
  const input: YearEndInput = { ...DEFAULT_INPUT, ...o, card: { ...EMPTY_CARD, ...(o.card ?? {}) } };
  input.prepaid = estimateWithholding(input.gross, input.family, input.creditChildren).annual;
  return { input, r: calcYearEndTax(input) };
}

const EXAMPLES = [
  {
    title: "연봉 4,000만원 · 1인 가구 · 월세 50만원",
    desc: "신용카드 900만원, 체크카드 400만원, 대중교통 70만원, 보장성 보험료 30만원, 월세 연 600만원",
    ...example({
      gross: 40_000_000 - MEAL_YEAR,
      rent: 600 * M,
      insurance: 30 * M,
      card: { ...EMPTY_CARD, credit: 900 * M, debit: 400 * M, transit: 70 * M },
    }),
  },
  {
    title: "연봉 6,000만원 · 1인 가구 · 연금저축 300만원",
    desc: "신용카드 1,800만원, 체크카드 300만원, 대중교통 50만원, 연금저축 300만원, 보험료 60만원, 본인 의료비 50만원",
    ...example({
      gross: 60_000_000 - MEAL_YEAR,
      pensionSaving: 300 * M,
      insurance: 60 * M,
      medicalSpecial: 50 * M,
      card: { ...EMPTY_CARD, credit: 1800 * M, debit: 300 * M, transit: 50 * M },
    }),
  },
  {
    title: "연봉 8,000만원 · 4인 가족(배우자·자녀 2명)",
    desc: "자녀 2명 중 1명이 2016년 이전 출생. 신용카드 2,400만원, 체크카드 600만원, 전통시장 100만원, 대중교통 60만원, 연금저축 600만원+IRP 300만원, 보험료 150만원, 의료비 350만원, 자녀 교육비 500만원, 기부금 100만원",
    ...example({
      gross: 80_000_000 - MEAL_YEAR,
      family: 4,
      children: 2,
      creditChildren: 1,
      pensionSaving: 600 * M,
      irp: 300 * M,
      insurance: 150 * M,
      medicalSpecial: 50 * M,
      medicalGeneral: 300 * M,
      eduFamily: 500 * M,
      donation: 100 * M,
      card: { ...EMPTY_CARD, credit: 2400 * M, debit: 600 * M, market: 100 * M, transit: 60 * M },
    }),
  },
];

// 공제를 하나도 안 챙긴 1인(카드 0원) 기준: 간이세액표로 뗀 세금과 실제 결정세액 비교
const BARE = [30, 40, 50, 60, 80, 100].map((man) => {
  const { r } = example({ gross: man * 1_000_000 - MEAL_YEAR });
  return { salary: man * 1_000_000, r };
});

const ex1 = EXAMPLES[0].r;
const ex3 = EXAMPLES[2].r;
const sign = (n: number) => (n >= 0 ? `환급 ${wonFull(n)}` : `추가 납부 ${wonFull(-n)}`);

const FAQ = [
  {
    q: "이 계산기는 어떤 기준으로 계산하나요?",
    a: "2026년에 번 근로소득을 2027년 1~2월에 정산하는 '2026년 귀속' 세법(소득세법·조세특례제한법, 2026년 12월 국가법령정보센터 원문 기준)으로 계산합니다. 총급여 → 근로소득공제 → 인적·연금보험료·건강보험료·청약·카드 소득공제 → 과세표준 → 기본세율(6~45%) → 근로소득·자녀·연금계좌·특별 세액공제 → 결정세액 순서이며, 지방소득세는 결정세액의 10%입니다. 한 회사에서 1년 근무한 경우를 가정한 참고용 추정치입니다.",
  },
  {
    q: "기납부세액은 어디서 확인하나요?",
    a: "매달 급여명세서의 '소득세'(지방소득세 제외)를 1~12월 더한 금액입니다. 홈택스 지급명세서 조회나 회사 급여 담당에게 물어봐도 됩니다. 모르면 계산기의 '모르면 추정'을 고르면 국세청 근로소득 간이세액표(100%)로 1년 치를 어림하는데, 상여금이 있거나 원천징수 비율을 80%·120%로 바꿨다면 실제와 차이가 납니다.",
  },
  {
    q: "환급이 아니라 추가 납부가 나오는 이유는 무엇인가요?",
    a: `회사가 매달 떼는 간이세액표는 '특별소득공제 및 특별세액공제 중 일부'를 미리 반영해 세금을 덜 떼어 둡니다. 그래서 카드·보험·의료비 같은 공제가 적은 1인 가구는 정산 때 오히려 더 낼 수 있습니다. 예를 들어 공제를 하나도 챙기지 않은 연봉 4,000만원 1인은 이 계산으로 ${sign(BARE[1].r.refund)}입니다. 추가 납부액이 10만원을 넘으면 2~4월 급여에서 나눠 낼 수 있습니다(소득세법 제137조④).`,
  },
  {
    q: "표준세액공제 13만원과 특별공제는 무엇이 다른가요?",
    a: "건강·고용보험료 소득공제, 보험료·의료비·교육비·기부금 세액공제, 월세 세액공제를 하나도 신청하지 않으면 대신 13만원을 세액공제해 줍니다(소득세법 제59조의4⑨). 둘 중 하나만 받을 수 있어, 이 계산기는 두 경우를 모두 계산해 세금이 적은 쪽을 보여 줍니다. 연금계좌·자녀·카드·청약·고향사랑기부금 공제는 어느 쪽이든 받습니다.",
  },
  {
    q: "신용카드는 얼마나 써야 공제되나요?",
    a: "총급여의 25%를 넘게 쓴 부분부터 공제됩니다. 25%까지는 공제율이 낮은 신용카드부터 채운 것으로 보므로, 문턱을 넘긴 뒤에는 체크카드·현금영수증(30%)이 신용카드(15%)보다 유리합니다. 2026년부터 기본 한도는 총급여 7천만원 이하 300만원(20세 이하 자녀 1명 350만원, 2명 이상 400만원), 7천만원 초과 250만원(275만원, 300만원)이고, 전통시장·대중교통 등은 별도 추가 한도가 있습니다.",
  },
  {
    q: "2026년 귀속 자녀세액공제는 몇 살 자녀부터 받나요?",
    a: "2026년 4월 법 개정으로 자녀세액공제 나이가 '8세 이상'에서 단계적으로 '13세 이상'으로 올라갑니다. 2026년분은 9세 이상이되 2017년생은 제외돼, 사실상 2016년 이전에 태어난 20세 이하 자녀(2006~2016년생)가 대상입니다. 1명 25만원, 2명 55만원, 3명부터 1명당 40만원이 더해집니다. 어린 자녀는 대신 아동수당 지급 나이가 늘어났습니다.",
  },
  {
    q: "연금저축·IRP는 12월에 넣어도 올해 공제되나요?",
    a: "네. 해당 연도 1월 1일부터 12월 31일까지 납입한 금액이 그해 세액공제 대상입니다. 연금저축 600만원, IRP와 합쳐 900만원까지 총급여 5,500만원 이하는 15%, 초과는 12%(지방소득세 포함 16.5%·13.2%)를 돌려받습니다. 다만 결정세액이 이미 0원이면 더 넣어도 환급이 늘지 않으니 계산기로 먼저 확인해 보세요.",
  },
];

const card =
  "rounded-2xl bg-white p-5 text-sm leading-relaxed text-slate-600 shadow-sm ring-1 ring-slate-100";
const h2 = "text-base font-bold text-slate-800";
const link = "text-indigo-600 hover:underline";
const th = "px-3 py-2 font-medium whitespace-nowrap";
const td = "px-3 py-1.5 text-right tabular-nums whitespace-nowrap";

function ExampleTable({ r }: { r: YearEndResult }) {
  const rows: [string, string][] = [
    ["총급여", wonFull(r.gross)],
    ["카드 소득공제", wonFull(r.card.deduction)],
    ["과세표준", wonFull(r.chosen.taxBase)],
    ["산출세액", wonFull(r.chosen.computedTax)],
    ["세액공제 합계", wonFull(r.chosen.creditTotal)],
    ["결정세액 (소득세)", wonFull(r.decidedTax)],
    ["이미 낸 소득세 (간이세액표 추정)", wonFull(r.prepaid)],
  ];
  return (
    <div className="overflow-hidden rounded-lg ring-1 ring-slate-100">
      <table className="w-full text-sm">
        <tbody className="divide-y divide-slate-100 bg-white">
          {rows.map(([k, v]) => (
            <tr key={k}>
              <td className="px-3 py-1.5 text-slate-500">{k}</td>
              <td className={td}>{v}</td>
            </tr>
          ))}
          <tr className="bg-indigo-50/50 font-semibold">
            <td className="px-3 py-2 text-slate-700">예상 결과 (지방소득세 포함)</td>
            <td className={`${td} ${r.refund >= 0 ? "text-indigo-600" : "text-rose-500"}`}>{sign(r.refund)}</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

export default function YearEndTaxPage() {
  return (
    <div className="space-y-6">
      <Link href="/calc" className="text-sm text-indigo-600 hover:underline">
        ← 머니계산기
      </Link>

      <div>
        <h1 className="text-2xl font-bold leading-snug">🧾 2026 연말정산 계산기</h1>
        <p className="mt-1 text-sm text-slate-500">
          2026년 귀속(2027년 1~2월 정산) · 환급 예상액 미리 계산 · 2026년 세법 개정 반영
        </p>
      </div>

      <YearEndTaxCalculator />

      <section className={card}>
        <p>
          연말정산은 1년 동안 회사가 간이세액표로 대략 떼어 간 소득세(기납부세액)와, 공제를 모두 반영해 다시 계산한
          진짜 세금(결정세액)을 맞춰 보는 절차입니다. 더 냈으면 돌려받고 덜 냈으면 더 냅니다. 예를 들어 연봉
          4,000만원 1인 가구가 월세 50만원을 내고 카드를 1,370만원 썼다면 결정세액은 {wonFull(ex1.decidedTax)}로
          줄어 {sign(ex1.refund)}을 예상할 수 있습니다.
        </p>
        <p className="mt-2 text-slate-500">
          월급에서 4대보험·세금이 얼마나 빠지는지는{" "}
          <Link href="/calc/take-home" className={link}>
            연봉 실수령액 계산기
          </Link>
          와{" "}
          <Link href="/calc/salary-table" className={link}>
            2026 연봉 실수령액 표
          </Link>
          에서, 공제의 기본 개념은{" "}
          <Link href="/guide/year-end-tax" className={link}>
            연말정산 기초 가이드
          </Link>
          에서 볼 수 있어요.
        </p>
      </section>

      <section className={card}>
        <h2 className={h2}>2026년 귀속에서 달라진 점</h2>
        <p className="mt-2 text-slate-500">
          2025년 12월 국회를 통과한 세법과 2026년 4월 소득세법 개정 중 직장인 연말정산에 닿는 것만 골랐습니다.
        </p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5">
          <li>
            <b>카드 공제 한도가 자녀 수에 따라 늘어요.</b> 총급여 7천만원 이하 기본 300만원 → 20세 이하 자녀 1명
            350만원, 2명 이상 400만원. 7천만원 초과는 250만원 → 275만원, 300만원. 2026년 1월 이후 사용분부터.
          </li>
          <li>
            <b>자녀세액공제 나이가 올라가요.</b> 8세 이상 → 2026년분 9세 이상(2017년생 제외)으로, 사실상 2016년
            이전 출생 자녀만 받습니다. 2027년 10세, 2028년 11세, 2029년 12세를 거쳐 13세 이상까지 오릅니다.
          </li>
          <li>
            <b>교육비 공제 대상이 넓어져요.</b> 자녀 등 가족의 소득 요건이 없어져 소득이 있는 대학생 자녀 등록금도
            공제되고, 9세 미만 또는 초등 2학년 이하 자녀의 예체능 학원·체육시설 수강료도 들어갑니다(2026년 지출분부터).
          </li>
          <li>
            <b>고향사랑기부금</b> 10만원 초과~20만원 구간 공제율이 15% → 40%로 올랐습니다(10만원까지는 전액).
          </li>
          <li>
            <b>월세 공제:</b> 주소가 다른 무주택 배우자도 부부 합산 1,000만원 안에서 따로 공제받을 수 있어요(2026년
            지급분부터). 공제율(총급여 5,500만원 이하 17%, 8천만원 이하 15%)은 그대로입니다.
          </li>
          <li>
            <b>결혼세액공제</b>(1인 50만원, 생애 1회)는 2026년 12월 31일까지 혼인신고한 경우까지 적용돼 올해가
            마지막입니다.
          </li>
          <li>
            6세 이하 자녀 보육수당 비과세가 자녀 1명당 월 20만원으로 바뀌어(이전엔 자녀 수와 관계없이 20만원)
            총급여가 그만큼 줄 수 있고, 2025년 7월부터 수영장·헬스장 등 체육시설 이용료도 카드 공제 30% 항목에
            들어갔습니다. 카드·청약 공제는 2028년 말까지 연장됐습니다.
          </li>
        </ul>
        <p className="mt-2 text-xs text-slate-400">
          세율(6~45%), 근로소득공제, 근로소득세액공제, 연금계좌 한도(600만·900만원)와 공제율, 표준세액공제(13만원)는
          2025년과 같습니다. 근거: 국가법령정보센터 소득세법(법률 제21548호)·조세특례제한법(법률 제21223호)·
          조세특례제한법 시행령 원문, 정책브리핑 국세청 &lsquo;연말정산 미리보기&rsquo; 안내(2026.10.23).
        </p>
      </section>

      <section className={card}>
        <h2 className={h2}>계산 순서</h2>
        <ol className="mt-2 list-decimal space-y-1 pl-5">
          <li>총급여 = 연봉 − 비과세 소득(식대 월 20만원, 6세 이하 보육수당 등)</li>
          <li>근로소득금액 = 총급여 − 근로소득공제(구간별 70~2%, 최대 2,000만원)</li>
          <li>
            과세표준 = 근로소득금액 − 인적공제(1인 150만원, 70세 이상 +100만원, 장애인 +200만원) − 국민연금 −
            건강·고용보험료 − 주택청약(40%) − 신용카드 등 공제
          </li>
          <li>산출세액 = 과세표준 × 기본세율(6·15·24·35·38·40·42·45%)</li>
          <li>
            결정세액 = 산출세액 − 근로소득세액공제(최대 74만원) − 자녀·출산 − 연금계좌(12~15%) − 보험(12%)·의료비·
            교육비·기부금(15%) 또는 표준세액공제 13만원 − 월세(15~17%) − 고향사랑·결혼
          </li>
          <li>지방소득세 = 결정세액 × 10%</li>
          <li>환급(추가 납부) = (기납부 소득세 + 지방소득세) − (결정세액 + 지방소득세)</li>
        </ol>
      </section>

      <section className={card}>
        <h2 className={h2}>계산 예시 3가지</h2>
        <p className="mt-2 text-slate-500">
          비과세 식대 월 20만원, 기납부세액은 간이세액표(100%) 추정값으로 계산했습니다.
        </p>
        <div className="mt-3 space-y-5">
          {EXAMPLES.map((e) => (
            <div key={e.title}>
              <h3 className="font-semibold text-slate-700">{e.title}</h3>
              <p className="mt-0.5 mb-2 text-xs leading-relaxed text-slate-400">{e.desc}</p>
              <ExampleTable r={e.r} />
            </div>
          ))}
        </div>
        <p className="mt-3 text-slate-500">
          세 번째 예시처럼 공제가 많으면 결정세액이 {wonFull(ex3.decidedTax)}까지 줄어 이미 낸 세금과의 차이만큼
          돌려받습니다. 반대로 공제를 거의 챙기지 않으면 아래처럼 정산 때 더 내기도 합니다.
        </p>
        <div className="mt-3 overflow-x-auto rounded-lg ring-1 ring-slate-100">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-500">
              <tr>
                <th className={`${th} text-left`}>연봉 (1인, 공제 없음)</th>
                <th className={`${th} text-right`}>결과</th>
                <th className={`${th} text-right`}>결정세액</th>
                <th className={`${th} text-right`}>기납부(추정)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 bg-white">
              {BARE.map(({ salary, r }) => (
                <tr key={salary}>
                  <td className="px-3 py-1.5 font-medium whitespace-nowrap text-slate-700">{wonFull(salary)}</td>
                  <td className={`${td} font-semibold ${r.refund >= 0 ? "text-indigo-600" : "text-rose-500"}`}>
                    {sign(r.refund)}
                  </td>
                  <td className={td}>{wonFull(r.decidedTax)}</td>
                  <td className={td}>{wonFull(r.prepaid)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-xs text-slate-400">
          카드·보험·연금 등 공제를 하나도 넣지 않은 경우(국민연금·건강보험료는 자동 반영)입니다. 간이세액표가 미리
          반영해 둔 공제보다 실제 공제가 적으면 추가 납부가 나옵니다.
        </p>
      </section>

      <section className={card}>
        <h2 className={h2}>연말정산 일정</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>
            <b>~2026년 12월 18일</b>: 홈택스 &lsquo;연말정산 미리보기&rsquo;(지금까지의 카드 사용액 등으로 예상
            세액 확인, 2026.10.28 개통)
          </li>
          <li>
            <b>2026년 12월 31일</b>: 카드 사용액·연금저축·IRP 납입·기부금이 올해 공제에 들어가는 마지막 날
          </li>
          <li>
            <b>2027년 1월 중순</b>: 국세청 연말정산 간소화 서비스 개통(국세청은 &lsquo;2027년 1월 개통
            예정&rsquo;으로 안내, 보통 1월 15일 전후이며 2026년에는 1월 15일에 열렸습니다)
          </li>
          <li>
            <b>1~2월</b>: 간소화 자료와 공제 서류를 회사에 제출 → 회사가 2월분 급여를 줄 때 정산해 환급하거나 더
            걷습니다(소득세법 제137조). 회사에 따라 3월 급여에 반영되기도 합니다.
          </li>
          <li>빠뜨린 공제는 5월 종합소득세 신고 때나 이후 경정청구(5년 이내)로 돌려받을 수 있습니다.</li>
        </ul>
      </section>

      <section className={card}>
        <h2 className={h2}>계산기에 넣지 않은 것</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5">
          <li>중도 입사·이직(전 직장 소득 합산), 두 곳 이상에서 받은 근로소득, 사업·금융소득 등 다른 소득</li>
          <li>전세자금대출 원리금·주택담보대출 이자 공제, 중소기업 취업 청년 소득세 감면</li>
          <li>
            정치자금기부금, 장애인전용보험, 난임·미숙아 의료비, 산후조리원 한도, 기부금 소득 한도·이월, 한부모·부녀자
            공제, 2026년 새로 생긴 국민성장펀드 투자 소득공제
          </li>
          <li>
            카드 공제는 사용처별 공제율을 반영하지만, 총급여 7천만원 초과자의 도서·공연 등 사용액은 신용카드로 봅니다.
            가족 교육비는 1인당 한도(300만·900만원) 안에서 넣는다고 가정합니다.
          </li>
        </ul>
        <p className="mt-2 text-slate-500">
          계산 기준은{" "}
          <Link href="/data-sources" className={link}>
            데이터 출처와 계산 기준
          </Link>
          에 정리했습니다. 이 페이지의 숫자는 세법 조문을 따라 계산한 참고용 추정치이며, 실제 세액은 회사의 연말정산
          결과와 국세청 안내를 따릅니다.
        </p>
      </section>

      <section className={card}>
        <h2 className={h2}>함께 보면 좋은 글</h2>
        <ul className="mt-2 space-y-1.5">
          <li>
            <Link href="/guide/year-end-tax" className={link}>
              연말정산, &lsquo;13월의 월급&rsquo; 만드는 기초
            </Link>{" "}
            — 소득공제와 세액공제의 차이
          </li>
          <li>
            <Link href="/calc/take-home" className={link}>
              연봉 실수령액 계산기
            </Link>{" "}
            — 월급에서 빠지는 4대보험·세금
          </li>
          <li>
            <Link href="/calc/salary-table" className={link}>
              2026 연봉 실수령액 표
            </Link>{" "}
            — 2천만원~1억 5천만원 월 실수령액
          </li>
        </ul>
      </section>

      <Faq items={FAQ} />
    </div>
  );
}
