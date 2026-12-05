// 2026년 귀속 근로소득 연말정산 환급 예상 계산 (2027년 1~2월 정산분).
//
// 근거 법령(국가법령정보센터 원문으로 확인, 2026-12-05):
//   · 소득세법 [시행 2026. 4. 21.] [법률 제21548호] — 제47조, 제50~52조, 제55조, 제59조~제59조의4, 제61조
//   · 조세특례제한법 [시행 2026. 1. 1.] [법률 제21223호] — 제58조, 제87조, 제92조, 제95조의2, 제126조의2
//   · 조세특례제한법 시행령 제121조의2⑱ (2026. 2. 27. 신설, 카드 한도의 '자녀등')
//   · 소득세법 시행령 별표2 근로소득 간이세액표 (2026. 2. 27. 개정) — 기납부세액 추정에만 사용
//
// 가정(단순화): 한 회사에서 1년 내내 근무, 근로소득만 있는 거주자. 중도 입사·이직 합산, 주택자금
// (전세대출·주택담보대출 이자), 중소기업 취업자 감면, 정치자금기부금, 장애인전용보험, 난임·미숙아
// 의료비, 기부금 한도·이월, 외국납부세액 등은 넣지 않았다.
// 페이지의 예시·FAQ 숫자도 이 함수로 계산하므로, 세법이 바뀌면 여기만 고치면 된다.

import { basicIncomeTax, earnedIncomeDeduction, insuranceOf, taxCredit, wonFull } from "./salary";

export const TAX_YEAR = 2026;

const M = 10_000; // 만원

// ─────────────────────────────── 입력·결과 타입 ───────────────────────────────

/** 신용카드 등 사용액(연간, 원). 같은 돈을 두 칸에 넣지 않는다. */
export type CardSpending = {
  credit: number; // 신용카드 (아래 세 칸에 해당하는 사용액 제외)
  debit: number; // 체크카드·현금영수증·직불·선불 (아래 세 칸 제외)
  culture: number; // 도서·신문·공연·박물관·미술관·영화·체육시설(수영장·헬스장 등, 2025.7.1~)
  market: number; // 전통시장
  transit: number; // 대중교통
};

export type YearEndInput = {
  gross: number; // 총급여 = 연봉 − 비과세 소득(식대 등)
  family: number; // 기본공제 인원(본인 포함)
  seniors: number; // 그중 70세 이상(경로우대)
  disabled: number; // 그중 장애인
  children: number; // 그중 20세 이하 자녀(카드 공제 한도 '자녀등')
  creditChildren: number; // 그중 자녀세액공제 대상(2026년 귀속: 2006~2016년생)
  newborn: 0 | 1 | 2 | 3; // 2026년 출산·입양: 0 없음, 1 첫째, 2 둘째, 3 셋째 이상
  married: boolean; // 2026년 혼인신고(결혼세액공제, 생애 1회)
  pensionIns?: number | null; // 국민연금 본인 부담(연). 비우면 2026년 요율로 자동 계산
  healthIns?: number | null; // 건강·장기요양·고용보험 본인 부담(연). 비우면 자동
  housingSaving: number; // 주택청약종합저축 납입액
  card: CardSpending;
  pensionSaving: number; // 연금저축 납입액
  irp: number; // IRP·퇴직연금 개인 추가 납입액
  insurance: number; // 보장성 보험료
  medicalSpecial: number; // 의료비: 본인·65세 이상·6세 이하·장애인·중증질환자
  medicalGeneral: number; // 의료비: 그 밖의 기본공제 가족
  eduSelf: number; // 교육비: 본인(대학원 포함, 한도 없음)
  eduFamily: number; // 교육비: 가족(1인당 취학 전·초중고 300만, 대학생 900만 한도 안의 금액)
  donation: number; // 기부금(고향사랑·정치자금 제외)
  hometown: number; // 고향사랑기부금
  rent: number; // 월세 연간 지급액
  prepaid: number; // 기납부 소득세(연, 지방소득세 제외)
};

export const EMPTY_CARD: CardSpending = { credit: 0, debit: 0, culture: 0, market: 0, transit: 0 };

export const DEFAULT_INPUT: YearEndInput = {
  gross: 0,
  family: 1,
  seniors: 0,
  disabled: 0,
  children: 0,
  creditChildren: 0,
  newborn: 0,
  married: false,
  pensionIns: null,
  healthIns: null,
  housingSaving: 0,
  card: EMPTY_CARD,
  pensionSaving: 0,
  irp: 0,
  insurance: 0,
  medicalSpecial: 0,
  medicalGeneral: 0,
  eduSelf: 0,
  eduFamily: 0,
  donation: 0,
  hometown: 0,
  rent: 0,
  prepaid: 0,
};

export type CardResult = {
  total: number; // 사용액 합계
  threshold: number; // 최저사용금액 = 총급여 × 25%
  eligible: boolean; // 문턱을 넘었는가
  beforeLimit: number; // 한도 적용 전 공제액
  basicLimit: number; // 기본 한도(2026년부터 자녀 수에 따라 상향)
  basic: number; // 기본 한도 안의 공제액
  extraCap: number; // 추가 한도(전통시장·대중교통·문화체육)
  extra: number; // 추가 공제액
  deduction: number; // 최종 카드 소득공제
};

export type Credits = {
  earned: number; // 근로소득세액공제
  child: number; // 자녀세액공제(나이 요건)
  birth: number; // 출산·입양
  pension: number; // 연금계좌
  marriage: number; // 결혼
  hometown: number; // 고향사랑기부금
  insurance: number; // 보장성보험 (특별세액공제)
  medical: number; // 의료비 (특별세액공제)
  education: number; // 교육비 (특별세액공제)
  donation: number; // 기부금 (특별세액공제)
  rent: number; // 월세
  standard: number; // 표준세액공제
};

export type Scenario = {
  kind: "itemized" | "standard"; // 특별공제 받기 / 표준세액공제
  healthDeduction: number; // 건강·고용보험료 소득공제(특별소득공제)
  deductionTotal: number; // 근로소득금액에서 뺀 소득공제 합계
  taxBase: number; // 과세표준
  computedTax: number; // 산출세액
  topRate: number; // 과세표준이 걸린 세율
  credits: Credits;
  creditTotal: number;
  decidedTax: number; // 결정세액(소득세)
};

export type YearEndResult = {
  input: YearEndInput; // 정리된 입력
  gross: number;
  earnedDeduction: number; // 근로소득공제
  earnedIncome: number; // 근로소득금액
  personal: { basic: number; senior: number; disabled: number; total: number };
  pensionIns: number; // 연금보험료공제
  healthIns: number; // 건강·고용보험료(특별공제를 고를 때만 공제됨)
  housing: number; // 주택청약종합저축 소득공제
  card: CardResult;
  chosen: Scenario; // 세금이 적은 쪽(실제 연말정산도 유리한 쪽이 적용됨)
  other: Scenario;
  decidedTax: number; // 결정세액(소득세)
  localTax: number; // 지방소득세 = 결정세액 × 10%
  prepaid: number; // 기납부 소득세
  prepaidLocal: number; // 기납부 지방소득세(소득세의 10%)
  refundIncome: number; // 소득세 차액(+ 환급 / − 추가 납부)
  refundLocal: number; // 지방소득세 차액
  refund: number; // 합계(+ 환급 / − 추가 납부)
};

// ─────────────────────────────── 개별 공제 규칙 ───────────────────────────────

const nn = (x: number) => (Number.isFinite(x) && x > 0 ? x : 0);
const int = (x: number) => Math.floor(nn(x));
const floor = (x: number) => Math.floor(x); // 원 미만 절사

/** 근로소득공제(소득세법 제47조①): 구간별 공제, 한도 2천만원. */
export function earnedDeduction2026(gross: number): number {
  return floor(Math.min(earnedIncomeDeduction(nn(gross)), 20_000_000));
}

/** 인적공제(제50조 기본공제 1인 150만, 제51조 경로우대 70세 이상 100만·장애인 200만). */
export function personalDeduction(i: Pick<YearEndInput, "family" | "seniors" | "disabled">) {
  const basic = i.family * 1_500_000;
  const senior = i.seniors * 1_000_000;
  const disabled = i.disabled * 2_000_000;
  return { basic, senior, disabled, total: basic + senior + disabled };
}

/**
 * 신용카드 등 사용금액 소득공제 (조세특례제한법 제126조의2, 2026. 1. 1. 시행분).
 * ② 공제율: 신용 15%, 체크·현금영수증 30%, 문화체육(총급여 7천만 이하만) 30%, 전통시장 40%, 대중교통 40%
 *   최저사용금액(총급여 25%)은 신용 → 체크·문화체육 → 전통시장·대중교통 순으로 먼저 채운 것으로 본다(제6호).
 * ⑩ 기본 한도: 총급여 7천만 이하 300만(자녀등 1명 350만, 2명 이상 400만), 초과 250만(275만/300만).
 *   '자녀등' = 20세 이하 직계비속 등 기본공제 요건을 갖춘 자녀(시행령 제121조의2⑱, 2026. 2. 27. 신설).
 * ⑪ 추가 한도: 전통시장+대중교통(+7천만 이하는 문화체육) 공제액, 연 200만(7천만 이하 300만) 한도.
 * 총급여 7천만 초과자의 문화체육 사용분은 별도 공제율이 없어 결제수단을 알 수 없으므로 신용카드(15%)로 본다.
 */
export function cardDeduction(gross: number, card: CardSpending, children: number): CardResult {
  const low = gross <= 70_000_000;
  const C = nn(card.credit) + (low ? 0 : nn(card.culture));
  const D = nn(card.debit);
  const U = low ? nn(card.culture) : 0;
  const Mk = nn(card.market);
  const T = nn(card.transit);
  const total = C + D + U + Mk + T;
  const threshold = floor(gross * 0.25);
  const basicLimit = low
    ? children >= 2 ? 4_000_000 : children === 1 ? 3_500_000 : 3_000_000
    : children >= 2 ? 3_000_000 : children === 1 ? 2_750_000 : 2_500_000;
  const extraCapBase = low ? 3_000_000 : 2_000_000;
  if (total <= threshold) {
    return { total, threshold, eligible: false, beforeLimit: 0, basicLimit, basic: 0, extraCap: 0, extra: 0, deduction: 0 };
  }
  const grossDed = C * 0.15 + (D + U) * 0.3 + (Mk + T) * 0.4;
  let minus: number;
  if (threshold <= C) minus = threshold * 0.15;
  else if (threshold <= C + D + U) minus = C * 0.15 + (threshold - C) * 0.3;
  else minus = C * 0.15 + (D + U) * 0.3 + (threshold - C - D - U) * 0.4;
  const beforeLimit = floor(Math.max(0, grossDed - minus));
  const basic = Math.min(beforeLimit, basicLimit);
  const extraCap = floor(Math.min((Mk + T) * 0.4 + U * 0.3, extraCapBase));
  const extra = Math.min(beforeLimit - basic, extraCap);
  return { total, threshold, eligible: true, beforeLimit, basicLimit, basic, extraCap, extra, deduction: basic + extra };
}

/** 주택청약종합저축 소득공제(조특법 제87조②): 총급여 7천만 이하 무주택 세대주(또는 배우자), 연 300만 한도 × 40%. */
export function housingSavingDeduction(gross: number, paid: number): number {
  if (gross > 70_000_000) return 0;
  return floor(Math.min(nn(paid), 3_000_000) * 0.4);
}

/**
 * 자녀세액공제(소득세법 제59조의2): 1명 25만, 2명 55만, 3명 이상 55만 + 2명 초과 1명당 40만.
 * 나이 요건은 2026. 4. 21. 개정으로 '8세 이상' → '13세 이상'(단계적). 2026년 과세기간은 9세 이상이되
 * 2017년생은 제외(부칙 제2조②③) → 2026년 귀속은 사실상 2016년 이전 출생(20세 이하이므로 2006년 이후 출생).
 * ③ 출산·입양: 첫째 30만, 둘째 50만, 셋째 이상 70만.
 */
export function childCredit(n: number): number {
  if (n <= 0) return 0;
  if (n === 1) return 250_000;
  return 550_000 + (n - 2) * 400_000;
}
export function birthCredit(order: 0 | 1 | 2 | 3): number {
  return order === 1 ? 300_000 : order === 2 ? 500_000 : order === 3 ? 700_000 : 0;
}

/** 연금계좌세액공제(제59조의3): 연금저축 600만 한도, IRP 합산 900만 한도. 총급여 5,500만 이하 15%, 초과 12%. */
export function pensionAccountCredit(gross: number, saving: number, irp: number) {
  const base = Math.min(Math.min(nn(saving), 6_000_000) + nn(irp), 9_000_000);
  const rate = gross <= 55_000_000 ? 0.15 : 0.12;
  return { base, rate, credit: floor(base * rate) };
}

/**
 * 의료비 세액공제(제59조의4②) 15%.
 *  1호(그 밖의 가족): 총급여 3% 초과분, 연 700만 한도
 *  2호(본인·65세 이상·6세 이하·장애인·중증 등): 한도 없음. 1호가 3%에 못 미치면 그 부족분을 뺀다.
 */
export function medicalCredit(gross: number, special: number, general: number) {
  const floor3 = gross * 0.03;
  const g = Math.min(Math.max(0, nn(general) - floor3), 7_000_000);
  const s = Math.max(0, nn(special) - Math.max(0, floor3 - nn(general)));
  const base = floor(g + s);
  return { base, credit: floor(base * 0.15) };
}

/** 기부금 세액공제(제59조의4④): 1천만 이하 15%, 초과분 30%. (소득금액 대비 한도·이월은 생략) */
export function donationCredit(amount: number): number {
  const d = nn(amount);
  return floor(d <= 10_000_000 ? d * 0.15 : 1_500_000 + (d - 10_000_000) * 0.3);
}

/**
 * 고향사랑기부금 세액공제(조특법 제58조①, 2026. 1. 1. 이후 기부분):
 * 10만 이하 100/110, 10만 초과 20만 이하 40%(2025년까지 15%), 20만 초과 2천만 이하 15%.
 * (100/110은 지방소득세 10%까지 합쳐 10만원을 전액 돌려주기 위한 비율)
 */
export function hometownCredit(amount: number): number {
  const h = Math.min(nn(amount), 20_000_000);
  const first = Math.min(h, 100_000) * (100 / 110);
  const second = Math.max(0, Math.min(h, 200_000) - 100_000) * 0.4;
  const third = Math.max(0, h - 200_000) * 0.15;
  return floor(first + second + third);
}

/**
 * 월세 세액공제(조특법 제95조의2): 무주택 세대주, 총급여 8천만 이하, 월세 연 1천만 한도.
 * 총급여 5,500만 이하 17%, 초과 15%. (2026년부터 주소가 다른 배우자도 합산 1천만 안에서 추가 공제 가능)
 */
export function rentCredit(gross: number, rent: number): number {
  if (gross > 80_000_000) return 0;
  return floor(Math.min(nn(rent), 10_000_000) * (gross <= 55_000_000 ? 0.17 : 0.15));
}

function topRateOf(base: number): number {
  if (base <= 0) return 0;
  const tiers: [number, number][] = [
    [14_000_000, 0.06], [50_000_000, 0.15], [88_000_000, 0.24], [150_000_000, 0.35],
    [300_000_000, 0.38], [500_000_000, 0.4], [1_000_000_000, 0.42],
  ];
  for (const [up, r] of tiers) if (base <= up) return r;
  return 0.45;
}

// ─────────────────────────────── 전체 계산 ───────────────────────────────

/** 입력값을 정수·범위 안으로 정리(음수·소수·앞뒤가 안 맞는 인원 수 방지). */
export function normalizeInput(raw: YearEndInput): YearEndInput {
  const family = Math.max(1, Math.floor(nn(raw.family)) || 1);
  const children = Math.min(Math.floor(nn(raw.children)), family - 1);
  return {
    ...raw,
    gross: int(raw.gross),
    family,
    seniors: Math.min(Math.floor(nn(raw.seniors)), family),
    disabled: Math.min(Math.floor(nn(raw.disabled)), family),
    children,
    creditChildren: Math.min(Math.floor(nn(raw.creditChildren)), children),
    newborn: ([0, 1, 2, 3] as const).includes(raw.newborn) ? raw.newborn : 0,
    married: !!raw.married,
    pensionIns: raw.pensionIns == null ? null : int(raw.pensionIns),
    healthIns: raw.healthIns == null ? null : int(raw.healthIns),
    housingSaving: int(raw.housingSaving),
    card: {
      credit: int(raw.card.credit),
      debit: int(raw.card.debit),
      culture: int(raw.card.culture),
      market: int(raw.card.market),
      transit: int(raw.card.transit),
    },
    pensionSaving: int(raw.pensionSaving),
    irp: int(raw.irp),
    insurance: int(raw.insurance),
    medicalSpecial: int(raw.medicalSpecial),
    medicalGeneral: int(raw.medicalGeneral),
    eduSelf: int(raw.eduSelf),
    eduFamily: int(raw.eduFamily),
    donation: int(raw.donation),
    hometown: int(raw.hometown),
    rent: int(raw.rent),
    prepaid: int(raw.prepaid),
  };
}

/** 국민연금·건강보험 등 본인 부담 기본값: lib/salary.ts 의 2026년 요율(INSURANCE_2026)로 총급여에서 계산. */
export function defaultInsurance(gross: number) {
  const ins = insuranceOf(nn(gross));
  return { pension: ins.pension, health: ins.health + ins.longTermCare + ins.employment };
}

/**
 * 2026년 귀속 연말정산 결정세액과 환급(추가 납부)액.
 * 순서: 총급여 → 근로소득공제 → 근로소득금액 → 인적·연금보험료·특별소득·청약·카드 소득공제 → 과세표준
 *      → 기본세율(산출세액) → 세액공제 → 결정세액 → 지방소득세 10% → 기납부세액과 비교.
 * 표준세액공제(13만원)는 특별소득공제(건강·고용보험료)·특별세액공제(보험·의료·교육·기부)·월세 세액공제를
 * 하나도 신청하지 않을 때만 받을 수 있으므로(소득세법 제59조의4⑨1) 두 경우를 모두 계산해 세금이 적은 쪽을 쓴다.
 */
export function calcYearEndTax(raw: YearEndInput): YearEndResult {
  const i = normalizeInput(raw);
  const g = i.gross;
  const earnedDeduction = earnedDeduction2026(g);
  const earnedIncome = Math.max(0, g - earnedDeduction);
  const personal = personalDeduction(i);
  const auto = defaultInsurance(g);
  const pensionIns = i.pensionIns ?? auto.pension;
  const healthIns = i.healthIns ?? auto.health;
  const housing = housingSavingDeduction(g, i.housingSaving);
  const card = cardDeduction(g, i.card, i.children);

  const pension = pensionAccountCredit(g, i.pensionSaving, i.irp);
  const common = {
    child: childCredit(i.creditChildren),
    birth: birthCredit(i.newborn),
    pension: pension.credit,
    marriage: i.married ? 500_000 : 0,
    hometown: hometownCredit(i.hometown),
  };
  const itemizedCredits = {
    insurance: floor(Math.min(i.insurance, 1_000_000) * 0.12), // 보장성보험 12%, 연 100만 한도(제59조의4①)
    medical: medicalCredit(g, i.medicalSpecial, i.medicalGeneral).credit,
    education: floor((i.eduSelf + i.eduFamily) * 0.15), // 교육비 15%(제59조의4③)
    donation: donationCredit(i.donation),
    rent: rentCredit(g, i.rent),
  };

  const scenario = (kind: Scenario["kind"]): Scenario => {
    const healthDeduction = kind === "itemized" ? healthIns : 0;
    const sum = personal.total + pensionIns + healthDeduction + housing + card.deduction;
    // 소득공제 합계가 근로소득금액을 넘으면 넘는 부분은 없는 것으로 본다(제51조④, 제51조의3③ 등)
    const deductionTotal = Math.min(sum, earnedIncome);
    const taxBase = earnedIncome - deductionTotal;
    const computedTax = floor(basicIncomeTax(taxBase));
    const credits: Credits = {
      earned: floor(taxCredit(computedTax, g).credit), // 근로소득세액공제(제59조) + 총급여별 한도
      ...common,
      insurance: kind === "itemized" ? itemizedCredits.insurance : 0,
      medical: kind === "itemized" ? itemizedCredits.medical : 0,
      education: kind === "itemized" ? itemizedCredits.education : 0,
      donation: kind === "itemized" ? itemizedCredits.donation : 0,
      rent: kind === "itemized" ? itemizedCredits.rent : 0,
      standard: kind === "standard" ? 130_000 : 0,
    };
    const creditTotal = Object.values(credits).reduce((a, b) => a + b, 0);
    // 세액공제 합계가 산출세액을 넘으면 넘는 부분은 없는 것으로 본다(제61조) → 결정세액은 0 아래로 안 내려감
    const decidedTax = Math.max(0, computedTax - creditTotal);
    return { kind, healthDeduction, deductionTotal, taxBase, computedTax, topRate: topRateOf(taxBase), credits, creditTotal, decidedTax };
  };

  const itemized = scenario("itemized");
  const standard = scenario("standard");
  const useStandard = standard.decidedTax < itemized.decidedTax;
  const chosen = useStandard ? standard : itemized;
  const other = useStandard ? itemized : standard;

  const decidedTax = chosen.decidedTax;
  const localTax = Math.floor(decidedTax * 0.1);
  const prepaid = i.prepaid;
  const prepaidLocal = Math.floor(prepaid * 0.1);
  // 차감징수(환급)세액은 10원 미만을 버린다
  const trunc10 = (x: number) => Math.trunc(x / 10) * 10;
  const refundIncome = trunc10(prepaid - decidedTax);
  const refundLocal = trunc10(prepaidLocal - localTax);

  return {
    input: i,
    gross: g,
    earnedDeduction,
    earnedIncome,
    personal,
    pensionIns,
    healthIns,
    housing,
    card,
    chosen,
    other,
    decidedTax,
    localTax,
    prepaid,
    prepaidLocal,
    refundIncome,
    refundLocal,
    refund: refundIncome + refundLocal,
  };
}

// ─────────────────────────────── 기납부세액 추정 ───────────────────────────────

/**
 * 기납부 소득세(연) 대략 추정 — 회사가 매달 떼는 근로소득 간이세액표(소득세법 시행령 별표2, 2026. 2. 27. 개정)를
 * 그 작성 기준으로 재현한 근사치. 총급여를 12로 나눈 월급을 매달 똑같이 받고 간이세액표 100%로 뗐다고 가정한다.
 * 표는 근로소득공제·기본공제·연금보험료(4.5%, 월 449만 상한)·'특별소득공제 및 특별세액공제 중 일부'(가족 수·총급여별
 * 공식)·근로소득세액공제(산출세액 50만 기준의 옛 공식, 총급여 5,500만~7천만은 한도 63만)로 만들어져 있어, 표의
 * 기준을 그대로 따랐다. 월 100만~1천만원 구간에서 표 금액과 월 몇천 원 이내로 맞는다(검증 스크립트 참고).
 * 상여금·비과세 변동·80%/120% 선택이 있으면 실제와 달라지므로 급여명세서의 실제 금액을 넣는 게 정확하다.
 */
export function estimateWithholding(gross: number, family: number, kids8to20: number) {
  const n = Math.max(1, Math.floor(nn(family)) || 1);
  const monthly = nn(gross) / 12;
  const tableTax = (mid: number) => {
    const G = mid * 12;
    const eid = Math.min(earnedIncomeDeduction(G), 20_000_000);
    const pension = Math.min(mid, 4_490_000) * 0.045 * 12;
    const base = G - eid - 1_500_000 * n - pension - specialAllowance(G, n);
    const t = basicIncomeTax(base);
    const raw = t <= 500_000 ? t * 0.55 : 275_000 + (t - 500_000) * 0.3;
    const cap = G > 55_000_000 && G <= 70_000_000 ? 630_000 : taxCredit(0, G).cap;
    return Math.max(0, t - Math.min(raw, cap)) / 12;
  };
  let m: number;
  if (monthly > 10_000_000) {
    const at10 = tableTax(10_000_000);
    const x = monthly;
    if (x <= 14_000_000) m = at10 + 25_000 + (x - 10_000_000) * 0.98 * 0.35;
    else if (x <= 28_000_000) m = at10 + 1_397_000 + (x - 14_000_000) * 0.98 * 0.38;
    else if (x <= 30_000_000) m = at10 + 6_610_600 + (x - 28_000_000) * 0.98 * 0.4;
    else if (x <= 45_000_000) m = at10 + 7_394_600 + (x - 30_000_000) * 0.4;
    else if (x <= 87_000_000) m = at10 + 13_394_600 + (x - 45_000_000) * 0.42;
    else m = at10 + 31_034_600 + (x - 87_000_000) * 0.45;
  } else {
    // 표 구간: 150만 미만 5천원, 300만 미만 1만원, 그 이상 2만원 간격 → 구간 가운데 값으로 계산
    const step = monthly < 1_500_000 ? 5_000 : monthly < 3_000_000 ? 10_000 : 20_000;
    const mid = monthly === 10_000_000 ? monthly : Math.floor(monthly / step) * step + step / 2;
    m = tableTax(mid);
  }
  // 표 비고 3: 8세 이상 20세 이하 자녀 1명 20,830원, 2명 45,830원, 3명 이상 2명 초과 1명당 33,330원을 뺀다
  const k = Math.max(0, Math.floor(nn(kids8to20)));
  const kidCut = k === 0 ? 0 : k === 1 ? 20_830 : 45_830 + (k - 2) * 33_330;
  let monthlyTax = Math.floor(Math.max(0, m - kidCut) / 10) * 10;
  if (monthlyTax < 1_000) monthlyTax = 0; // 1천원 미만은 떼지 않는다(소액부징수)
  return { monthly: monthlyTax, annual: monthlyTax * 12 };
}

/** 간이세액표 비고 1의 '특별소득공제 및 특별세액공제 중 일부' 공식(공제대상가족 1명/2명/3명 이상). */
function specialAllowance(G: number, n: number): number {
  const [base, r1, r2, r3] = n === 1 ? [3_100_000, 0.04, 0.015, 0.005] : n === 2 ? [3_600_000, 0.04, 0.02, 0.01] : [5_000_000, 0.07, 0.05, 0.03];
  const extra = n >= 3 ? Math.max(0, G - 40_000_000) * 0.04 : 0;
  let v: number;
  if (G <= 30_000_000) v = base + G * r1;
  else if (G <= 45_000_000) v = base + G * r1 - (G - 30_000_000) * 0.05;
  else if (G <= 70_000_000) v = base + G * r2;
  else v = base + G * r3;
  return v + extra;
}

// ─────────────────────────────── 더 돌려받는 방법(정보) ───────────────────────────────

export type Hint = { key: string; text: string; gain: number };

const manwon = (won: number) => `${Math.round(won / M).toLocaleString("ko-KR")}만원`;
const won = (n: number) => wonFull(n);

/**
 * 같은 계산 함수로 입력을 조금 바꿔 다시 계산해, 공제를 늘렸을 때 환급이 얼마나 달라지는지 보여 준다.
 * 금액이 있는 힌트(gain > 0)를 큰 순서로, 그 뒤에 참고 문구를 둔다. 투자·가입 권유가 아니라 세금 효과 안내다.
 */
export function yearEndHints(raw: YearEndInput, base?: YearEndResult): Hint[] {
  const r = base ?? calcYearEndTax(raw);
  const i = r.input;
  const out: Hint[] = [];
  const info: Hint[] = [];
  const diff = (next: YearEndInput) => calcYearEndTax(next).refund - r.refund;

  if (r.decidedTax === 0) {
    info.push({
      key: "zero",
      text: "결정세액이 이미 0원이라 공제를 더 늘려도 돌려받는 돈은 늘지 않아요. 이미 낸 소득세가 전부 환급 대상입니다.",
      gain: 0,
    });
    return info;
  }

  // 1) 연금저축·IRP 한도가 남았으면 100만원 더 넣었을 때
  const used = Math.min(i.pensionSaving, 6_000_000) + i.irp;
  const room = Math.max(0, 9_000_000 - used);
  if (room > 0) {
    const add = Math.min(room, 1_000_000);
    const gain = diff({ ...i, irp: i.irp + add });
    if (gain > 0)
      out.push({
        key: "pension",
        text: `연금저축·IRP에 ${manwon(add)}을 더 넣으면 환급이 약 ${won(gain)} 늘어요. 세액공제 한도(합산 900만원)까지 ${manwon(room)} 남았고, 12월 31일 납입분까지 올해 공제에 들어갑니다.`,
        gain,
      });
  }

  // 2) 카드: 문턱 아래면 안내, 넘었으면 신용→체크 100만원 전환 효과
  if (!r.card.eligible) {
    info.push({
      key: "card-threshold",
      text: `카드 사용액이 총급여의 25%(${manwon(r.card.threshold)})를 넘지 않아 카드 소득공제는 0원이에요. 문턱까지 ${manwon(r.card.threshold - r.card.total)} 남았습니다.`,
      gain: 0,
    });
  } else if (i.card.credit > 0 && r.card.basic < r.card.basicLimit) {
    const move = Math.min(i.card.credit, 1_000_000);
    const gain = diff({ ...i, card: { ...i.card, credit: i.card.credit - move, debit: i.card.debit + move } });
    if (gain > 0)
      out.push({
        key: "card-debit",
        text: `같은 ${manwon(move)}을 신용카드 대신 체크카드·현금영수증으로 쓰면 환급이 약 ${won(gain)} 늘어요(공제율 15% → 30%).`,
        gain,
      });
  }

  // 3) 표준세액공제가 더 유리했던 경우
  if (r.chosen.kind === "standard") {
    info.push({
      key: "standard",
      text: "보험료·의료비·교육비·기부금·월세와 건강·고용보험료 공제를 합친 효과가 표준세액공제(13만원)보다 작아, 표준세액공제로 계산했어요.",
      gain: 0,
    });
  }

  out.sort((a, b) => b.gain - a.gain);
  return [...out.slice(0, 2), ...info.slice(0, 1)];
}
