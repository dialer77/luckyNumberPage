// 퇴사하면 받는 돈 계산 (퇴직금·미사용 연차수당·마지막 달 월급·실업급여).
// 퇴사 계산기(app/calc/ResignationCalculator.tsx)와 /calc/resignation 페이지의 예시·표가 같은 함수를 쓴다.
// 순수 함수만 둔다(브라우저·서버 양쪽에서 실행). 날짜는 "YYYY-MM-DD" 문자열, 계산은 UTC 자정 기준.
//
// 근거 법령은 각 규칙 옆에 적었다. 법령 원문은 국가법령정보센터(https://www.law.go.kr)에서 확인.

import { calcSeverance, calcRetirementTax, DAYS_PER_MONTH, type RetirementTax } from "./severance";

// ─────────────────────────────────────────────────────────────
// 날짜 도우미
// ─────────────────────────────────────────────────────────────
const DAY_MS = 86_400_000;

/** "YYYY-MM-DD" → UTC 자정 타임스탬프. 형식이 틀리면 NaN */
export function parseYmd(s: string): number {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return NaN;
  const y = +m[1];
  const mo = +m[2] - 1;
  const d = +m[3];
  const t = Date.UTC(y, mo, d);
  const back = new Date(t);
  if (back.getUTCFullYear() !== y || back.getUTCMonth() !== mo || back.getUTCDate() !== d) return NaN;
  return t;
}

export function toYmd(t: number): string {
  return new Date(t).toISOString().slice(0, 10);
}

const daysInMonth = (y: number, m0: number) => new Date(Date.UTC(y, m0 + 1, 0)).getUTCDate();

/**
 * 기산일 t 부터 n개월(음수 가능)이 지난 '다음 기간의 첫날'.
 * 민법 제160조: 월로 정한 기간은 역(曆)에 따라 계산하고, 마지막 달에 기산일에 해당하는 날이 없으면
 * 그 달 말일로 기간이 끝난다. → 해당 날이 없으면 다음 달 1일을 반환한다.
 *   예) 2024-01-31 + 1개월 → 2024-03-01 (1개월은 2024-02-29에 끝남)
 */
export function addMonthsCivil(t: number, n: number): number {
  const d = new Date(t);
  const y = d.getUTCFullYear();
  const m0 = d.getUTCMonth() + n;
  const day = d.getUTCDate();
  const ty = y + Math.floor(m0 / 12);
  const tm = ((m0 % 12) + 12) % 12;
  if (day > daysInMonth(ty, tm)) return Date.UTC(ty, tm + 1, 1);
  return Date.UTC(ty, tm, day);
}

/** start(첫 출근일)부터 exit(퇴직일 = 마지막 근무일 다음 날) 전날까지의 기간을 '만 X개월 + Y일'로 */
export function monthsAndDays(start: number, exit: number): { months: number; days: number } {
  let months = Math.max(0, Math.floor((exit - start) / DAY_MS / 31) - 1);
  while (addMonthsCivil(start, months + 1) <= exit) months++;
  const days = Math.round((exit - addMonthsCivil(start, months)) / DAY_MS);
  return { months, days };
}

// ─────────────────────────────────────────────────────────────
// 실업급여(구직급여) 기준값 — 이직일(마지막 근무일)이 속한 해로 고른다(시행령 부칙의 '이직일 기준' 경과조치).
//   1일 금액: 고용보험법 제46조①1 — 기초일액 × 60%
//   상한: 고용보험법 제45조⑤·시행령 제68조① — 기초일액 상한 113,500원(2026.1.1 시행, 대통령령 제35934호)
//         → 구직급여 1일 상한 113,500 × 60% = 68,100원
//   하한: 고용보험법 제46조①2·② — 최저구직급여일액 = 최저기초일액 × 80%,
//         최저기초일액 = 이직 전 1일 소정근로시간 × 이직일 당시 최저임금(제45조④)
//   산정액이 하한보다 낮으면 하한을 준다(제46조②). 그래서 상한이 하한보다 낮아지면 하한이 우선한다.
// ─────────────────────────────────────────────────────────────
export type BenefitYearRule = {
  year: number;
  minWage: number; // 이직일 당시 최저임금(시간급)
  dailyCap: number; // 현재 공포·시행된 규정으로 본 1일 상한
  capConfirmed: boolean; // 그해 이직자에게 적용될 상한이 공포까지 확정됐는지
  proposedCap?: number; // 입법예고된 개정안의 1일 상한(공포 전, 참고용)
  inTable: boolean; // false면 표에 없는 해라 가장 가까운 해 기준을 빌려 씀
  note: string;
};

export const BENEFIT_RULES: Record<number, BenefitYearRule> = {
  2026: {
    year: 2026,
    minWage: 10_320, // 2026년 적용 최저임금 (고용노동부 고시, 2025.8)
    dailyCap: 68_100, // 시행령 제68조① 113,500원 × 60% (2026.1.1 이후 이직자)
    capConfirmed: true,
    inTable: true,
    note: "2026년 1월 1일 이후 이직자. 상한 68,100원(시행령 제68조, 2026.1.1 시행), 하한 66,048원(8시간 기준).",
  },
  2027: {
    year: 2027,
    minWage: 10_700, // 2027년 적용 최저임금 (고용노동부 고시 제2026-60호, 2026.8.5)
    // 현행 시행령 제68조(113,500원)를 그대로 두면 상한 68,100원 < 하한 68,480원 → 제46조②로 하한이 지급된다.
    dailyCap: 68_100,
    capConfirmed: false,
    // 고용노동부공고 제2026-446호(2026.9.22 입법예고) 시행령 제68조① 개정안:
    //   기초일액 상한 = 이직일 당시 최저임금 × 8시간 × 1,374/1,000 (2027.1.1 시행 예정)
    //   10,700 × 8 × 1.374 = 117,614.4원 → × 60% = 70,568원 (개정안 산식으로 직접 계산, 정부 발표액 아님)
    proposedCap: Math.floor(10_700 * 8 * 1.374 * 0.6),
    inTable: true,
    note: "2027년 이직자. 하한 68,480원(최저임금 10,700원 × 8시간 × 80%)은 확정. 상한은 최저임금에 연동하는 시행령 개정안이 입법예고(2026.9.22)만 된 상태.",
  },
};

export const BENEFIT_RATE = 0.6; // 구직급여일액 = 기초일액 × 60% (고용보험법 제46조①1)
export const MIN_BENEFIT_RATE = 0.8; // 최저구직급여일액 = 최저기초일액 × 80% (제46조①2)
export const DEFAULT_DAILY_HOURS = 8; // 1일 소정근로시간 (주 40시간, 근로기준법 제50조)

/** 이직일이 속한 해의 기준값. 표에 없는 해는 가장 가까운 해를 빌려 쓰고 inTable=false 로 돌려준다. */
export function benefitRuleFor(year: number): BenefitYearRule {
  if (BENEFIT_RULES[year]) return BENEFIT_RULES[year];
  const years = Object.keys(BENEFIT_RULES).map(Number).sort((a, b) => a - b);
  const near = year < years[0] ? years[0] : years[years.length - 1];
  return {
    ...BENEFIT_RULES[near],
    year,
    inTable: false,
    capConfirmed: false,
    note: `${year}년 이직자 기준은 아직 정해지지 않아 ${near}년 기준으로 계산했습니다.`,
  };
}

export function benefitFloor(rule: BenefitYearRule, dailyHours = DEFAULT_DAILY_HOURS): number {
  return Math.floor(rule.minWage * dailyHours * MIN_BENEFIT_RATE);
}

/**
 * 구직급여 1일 금액 = 기초일액 × 60% (원 미만 버림) → 상한을 넘으면 상한 → 그 값이 하한보다 낮으면 하한.
 * @param baseDaily 기초일액(= 평균임금, 고용보험법 제45조①)
 * @param cap 1일 상한 (기본: 현재 시행 규정). 개정안 비교 때 proposedCap 을 넘긴다.
 */
export function benefitDaily(
  baseDaily: number,
  rule: BenefitYearRule,
  cap = rule.dailyCap,
  dailyHours = DEFAULT_DAILY_HOURS,
) {
  const floor = benefitFloor(rule, dailyHours);
  const raw = Math.floor(Math.max(0, baseDaily) * BENEFIT_RATE + 1e-6);
  const capped = Math.min(raw, cap);
  if (capped < floor) return { raw, daily: floor, floor, cap, limitedBy: "floor" as const };
  if (raw > cap) return { raw, daily: cap, floor, cap, limitedBy: "cap" as const };
  return { raw, daily: raw, floor, cap, limitedBy: null };
}

// ─────────────────────────────────────────────────────────────
// 소정급여일수 — 고용보험법 제50조① [별표 1] (<개정 2019. 8. 27.>, 2019.10.1 이후 이직자. 2027·2028 시행본도 동일)
//   별표 1 비고: 「장애인고용촉진 및 직업재활법」상 장애인은 50세 이상으로 보아 적용
//   이직일 현재 나이(50세 이상)·장애인 여부와 피보험기간에 따라 120~270일
// ─────────────────────────────────────────────────────────────
export const BENEFIT_DAYS_TABLE = {
  // 피보험기간 구간: 1년 미만 / 1년~3년 미만 / 3년~5년 미만 / 5년~10년 미만 / 10년 이상
  bands: ["1년 미만", "1년 이상 3년 미만", "3년 이상 5년 미만", "5년 이상 10년 미만", "10년 이상"],
  under50: [120, 150, 180, 210, 240],
  over50: [120, 180, 210, 240, 270], // 50세 이상 및 장애인
} as const;

/** @param insuredMonths 피보험기간(개월, 소수 가능) */
export function benefitDays(insuredMonths: number, age: number, disabled = false): { days: number; band: number } {
  const band = insuredMonths < 12 ? 0 : insuredMonths < 36 ? 1 : insuredMonths < 60 ? 2 : insuredMonths < 120 ? 3 : 4;
  const row = age >= 50 || disabled ? BENEFIT_DAYS_TABLE.over50 : BENEFIT_DAYS_TABLE.under50;
  return { days: row[band], band };
}

// ─────────────────────────────────────────────────────────────
// 입력·출력
// ─────────────────────────────────────────────────────────────
export type QuitReason = "voluntary" | "involuntary" | "exception";

export type ResignationInput = {
  startDate: string; // 입사일(첫 출근일)
  lastDay: string; // 마지막 근무일 (퇴직일·4대보험 상실일은 그 다음 날)
  monthlyWage: number; // 최근 3개월 월평균 임금(세전, 기본급+수당)
  annualBonus: number; // 최근 1년간 받은 상여금 합계(세전). 평균임금에 3/12 반영
  leaveDays: number; // 남은(미사용) 연차 일수
  ordinaryMonthly: number; // 월 통상임금(기본급+고정수당) — 연차수당 계산용
  includeLastSalary: boolean; // 마지막 달 월급(일할)을 합계에 넣을지
  age: number; // 이직일 현재 만 나이
  disabled: boolean; // 장애인고용촉진법상 장애인
  prevInsuredMonths: number; // 이전 직장 고용보험 가입기간(개월) — 합산 가능한 경우만
  reason: QuitReason;
};

export type BenefitStatus = "eligible" | "short" | "voluntary";

export type ResignationResult = {
  valid: boolean;
  error?: string;
  exitDate: string; // 퇴직일(= 마지막 근무일 다음 날, 4대보험 자격 상실일)
  serviceDays: number; // 재직일수 (입사일~마지막 근무일, 양 끝 포함)
  service: { months: number; days: number }; // 만 X개월 Y일
  // 평균임금
  avgPeriodDays: number; // 평균임금 산정기간 일수(퇴직일 전 3개월, 89~92일)
  avgWageTotal: number; // 산정기간 임금 총액(월급 × 3 + 상여 × 3/12)
  dailyAvgWage: number; // 1일 평균임금 (원 미만 버림 전)
  // 퇴직금
  severanceEligible: boolean;
  severanceReason: string;
  severance: number; // 세전
  serviceYearsForTax: number; // 퇴직소득세 근속연수(1년 미만 끝수 올림)
  retirementTax: RetirementTax;
  severanceNet: number; // 세후(지방소득세 포함 차감)
  // 연차수당
  hourlyOrdinary: number; // 시간급 통상임금
  dailyOrdinary: number; // 1일 통상임금(8시간)
  leavePay: number; // 미사용 연차수당(세전)
  // 마지막 달 월급
  lastMonth: { workedDays: number; monthDays: number; pay: number };
  // 실업급여
  benefit: {
    status: BenefitStatus;
    message: string;
    rule: BenefitYearRule;
    floor: number; // 1일 하한
    cap: number; // 1일 상한
    baseDaily: number; // 기초일액(= 1일 평균임금)
    rawDaily: number; // 기초일액 × 60%
    daily: number; // 상한·하한 적용 후 1일 금액
    limitedBy: "cap" | "floor" | null;
    insuredMonths: number; // 소정급여일수 판정에 쓴 피보험기간(개월)
    unitDaysEstimate: number; // 기준기간(18개월) 피보험단위기간 추정
    days: number; // 소정급여일수
    band: number;
    total: number; // 받을 수 있으면 1일 금액 × 소정급여일수, 아니면 0
    // 입법예고된 상한 개정안이 확정될 경우(2027년 이직자) — 합계에는 넣지 않는 참고값
    proposed: { cap: number; daily: number; limitedBy: "cap" | "floor" | null; total: number } | null;
  };
  fromCompany: number; // 회사에서 받는 돈(퇴직금 세후 + 연차수당 + 마지막 달 월급)
  total: number; // 퇴사 후 받을 수 있는 돈 합계
};

// ─────────────────────────────────────────────────────────────
// 규칙별 계산
// ─────────────────────────────────────────────────────────────

/**
 * 1일 평균임금 — 근로기준법 제2조①6: 산정 사유 발생일(퇴직일) 이전 3개월 동안 지급된 임금 총액 ÷ 그 기간의 총일수.
 * 상여금은 퇴직 전 12개월 동안 받은 금액의 3/12을 더한다(고용노동부 실무 기준).
 * 재직 3개월 미만이면 재직기간 전체로 나눈다(같은 조 후단).
 * 미반영: 이 금액이 통상임금보다 적으면 통상임금을 평균임금으로 한다(같은 조 ②, 고용보험 기초일액은 고용보험법 제45조②).
 *         월급제의 1일 통상임금 환산 방식에 따라 결과가 갈려 계산기에서는 적용하지 않는다.
 */
export function averageDailyWage(exit: number, start: number, monthlyWage: number, annualBonus: number) {
  const from3 = addMonthsCivil(exit, -3);
  if (start <= from3) {
    const periodDays = Math.round((exit - from3) / DAY_MS);
    const wageTotal = monthlyWage * 3 + (annualBonus * 3) / 12;
    return { periodDays, wageTotal, daily: wageTotal / periodDays };
  }
  // 3개월을 못 채웠으면 재직 일수만큼의 임금(월 평균 일수 30.42 기준 일수 비례)으로 어림
  const periodDays = Math.round((exit - start) / DAY_MS);
  const wageTotal = ((monthlyWage + annualBonus / 12) * periodDays) / DAYS_PER_MONTH;
  return { periodDays, wageTotal, daily: periodDays > 0 ? wageTotal / periodDays : 0 };
}

/**
 * 시간급·1일 통상임금 — 근로기준법 시행령 제6조②4: 월급은 월 통상임금 산정 기준시간(주 40시간 → 209시간)으로 나눈다.
 * 209 = (주 소정 40시간 + 유급 주휴 8시간) × (365 ÷ 7 ÷ 12) ≈ 208.57 → 209. 법령에 숫자로 적혀 있지 않고 위 산식을 올림한 실무 값.
 */
export const MONTHLY_STANDARD_HOURS = 209;
export function ordinaryWage(ordinaryMonthly: number, dailyHours = DEFAULT_DAILY_HOURS) {
  const hourly = ordinaryMonthly / MONTHLY_STANDARD_HOURS;
  return { hourly, daily: hourly * dailyHours };
}

/**
 * 미사용 연차수당 — 근로기준법 제60조(연차 유급휴가), 제36조(퇴직 시 금품 청산).
 * 근로관계가 끝날 때까지 쓰지 못한 연차는 전부 수당으로 청구할 수 있다(대법원 2005. 5. 27. 선고 2003다48549).
 * 1일 통상임금 × 남은 일수(원 미만 버림). 남은 일수 계산은 /calc/annual-leave 에서.
 */
export function unusedLeavePay(leaveDays: number, ordinaryMonthly: number): number {
  return Math.floor(ordinaryWage(ordinaryMonthly).daily * Math.max(0, leaveDays) + 1e-6);
}

/**
 * 마지막 달 월급(일할) — 그 달 근무한 역일수 ÷ 그 달 역일수 × 월급 (원 미만 버림).
 * 일할 방식(역일·소정근로일·30일 기준)은 취업규칙·근로계약으로 정하므로 회사마다 다를 수 있다.
 */
export function proratedLastMonth(start: number, last: number, monthlyWage: number) {
  const d = new Date(last);
  const y = d.getUTCFullYear();
  const m0 = d.getUTCMonth();
  const monthStart = Math.max(Date.UTC(y, m0, 1), start);
  const workedDays = Math.round((last - monthStart) / DAY_MS) + 1;
  const monthDays = daysInMonth(y, m0);
  return { workedDays, monthDays, pay: Math.floor((monthlyWage * workedDays) / monthDays + 1e-6) };
}

/**
 * 기준기간(이직일 이전 18개월)의 피보험단위기간 추정 — 고용보험법 제40조①1·제41조.
 * 피보험단위기간은 '보수 지급의 기초가 된 날'만 센다. 주 5일 근무 + 유급 주휴일(토요일 무급)이면
 * 1주에 6일이므로 달력 일수 × 6/7 로 어림한다. 이전 직장 기간은 공백 없이 이어졌다고 가정.
 */
export function estimateUnitDays(serviceDays: number, prevInsuredMonths: number, exit: number): number {
  const windowDays = Math.round((exit - addMonthsCivil(exit, -18)) / DAY_MS);
  const insuredDays = Math.min(windowDays, serviceDays + Math.max(0, prevInsuredMonths) * DAYS_PER_MONTH);
  return Math.floor((insuredDays * 6) / 7);
}

export const MIN_UNIT_DAYS = 180; // 고용보험법 제40조①1: 기준기간 동안 피보험단위기간 합산 180일 이상

// ─────────────────────────────────────────────────────────────
// 전체 계산
// ─────────────────────────────────────────────────────────────
export function calcResignation(input: ResignationInput): ResignationResult {
  const start = parseYmd(input.startDate);
  const last = parseYmd(input.lastDay);
  const bad = (error: string): ResignationResult => emptyResult(input, error);
  if (Number.isNaN(start) || Number.isNaN(last)) return bad("입사일과 마지막 근무일을 날짜로 입력해 주세요.");
  if (last < start) return bad("마지막 근무일이 입사일보다 빠릅니다.");

  const monthly = Math.max(0, input.monthlyWage);
  // 퇴직일 = 근로관계가 끝난 날의 다음 날 = 4대보험 직장 자격을 잃는 날
  //   (국민건강보험법 제9조①3, 국민연금법 제12조①3, 고용보험법 제14조①3 "이직한 날의 다음 날")
  const exit = last + DAY_MS;
  const serviceDays = Math.round((exit - start) / DAY_MS);
  const service = monthsAndDays(start, exit);

  // 평균임금
  const avg = averageDailyWage(exit, start, monthly, Math.max(0, input.annualBonus));

  // 퇴직금 — 근로자퇴직급여 보장법 제4조①: 계속근로기간 1년 미만(또는 4주 평균 주 15시간 미만)이면 퇴직금 제도 미적용.
  //          제8조①: 계속근로기간 1년에 30일분 이상의 평균임금.  → 1일 평균임금 × 30 × 재직일수 ÷ 365
  //          (lib/severance.ts calcSeverance 와 같은 식. 날짜를 알기 때문에 평균임금은 실제 3개월 일수로 나눈다)
  const severanceEligible = service.months >= 12;
  const severance = severanceEligible
    ? calcSeverance(avg.daily * DAYS_PER_MONTH, serviceDays / 365).severance
    : 0;
  // 퇴직소득세 근속연수: 1년 미만 끝수는 1년으로 본다(소득세법 제48조②·시행령 제105조).
  const serviceYearsForTax =
    Math.floor(service.months / 12) + (service.months % 12 > 0 || service.days > 0 ? 1 : 0);
  const retirementTax = calcRetirementTax(severance, serviceYearsForTax);
  const severanceReason = severanceEligible
    ? `계속근로 ${fmtService(service)}로 1년 이상이라 법정 퇴직금 대상입니다.`
    : `계속근로 ${fmtService(service)}로 1년이 안 돼 법정 퇴직금이 생기지 않습니다(근로자퇴직급여 보장법 제4조). ${
        addMonthsCivil(start, 12) > exit ? `${toYmd(addMonthsCivil(start, 12) - DAY_MS)}까지 근무하면 1년이 됩니다.` : ""
      }`.trim();

  // 연차수당
  const ow = ordinaryWage(Math.max(0, input.ordinaryMonthly));
  const leavePay = unusedLeavePay(input.leaveDays, input.ordinaryMonthly);

  // 마지막 달 월급
  const lastMonth = proratedLastMonth(start, last, monthly);

  // 실업급여
  const rule = benefitRuleFor(new Date(last).getUTCFullYear()); // 이직일 = 고용관계가 끝난 날(마지막 근무일)
  const baseDaily = Math.floor(avg.daily + 1e-6); // 기초일액 = 평균임금 (고용보험법 제45조①), 원 미만 버림
  const { raw: rawDaily, daily, floor, cap, limitedBy } = benefitDaily(baseDaily, rule);
  const insuredMonths = service.months + service.days / DAYS_PER_MONTH + Math.max(0, input.prevInsuredMonths);
  const { days, band } = benefitDays(insuredMonths, input.age, input.disabled);
  const unitDaysEstimate = estimateUnitDays(serviceDays, input.prevInsuredMonths, exit);

  let status: BenefitStatus;
  let message: string;
  if (input.reason === "voluntary") {
    status = "voluntary";
    message =
      "개인 사정으로 스스로 그만두면 원칙적으로 실업급여(구직급여)를 받을 수 없습니다(고용보험법 제58조). 다만 임금체불·통근 곤란·질병·직장 내 괴롭힘 같은 정당한 사유가 있으면 예외로 받을 수 있어요.";
  } else if (unitDaysEstimate < MIN_UNIT_DAYS) {
    status = "short";
    message = `퇴사 전 18개월 동안 고용보험 가입(보수를 받은 날) 기간이 180일 이상이어야 합니다(고용보험법 제40조). 입력한 기간으로는 약 ${unitDaysEstimate}일로 부족할 수 있어요. 이전 직장 가입기간이 있으면 더해 보세요.`;
  } else {
    status = "eligible";
    message =
      input.reason === "exception"
        ? "자발적 퇴사지만 정당한 이직 사유(고용보험법 시행규칙 별표 2)에 해당하면 받을 수 있습니다. 사유를 증명할 자료(체불 내역, 통근 시간, 진단서 등)를 준비하세요."
        : "권고사직·계약기간 만료·경영상 해고 등 비자발적 이직이고 가입기간 요건(180일)을 채운 것으로 보입니다. 중대한 귀책사유로 해고됐다면 받을 수 없어요.";
  }
  const total = status === "eligible" ? daily * days : 0;
  let proposed: ResignationResult["benefit"]["proposed"] = null;
  if (rule.proposedCap) {
    const p = benefitDaily(baseDaily, rule, rule.proposedCap);
    proposed = { cap: p.cap, daily: p.daily, limitedBy: p.limitedBy, total: status === "eligible" ? p.daily * days : 0 };
  }

  const severanceNet = retirementTax.net;
  const fromCompany = severanceNet + leavePay + (input.includeLastSalary ? lastMonth.pay : 0);

  return {
    valid: true,
    exitDate: toYmd(exit),
    serviceDays,
    service,
    avgPeriodDays: avg.periodDays,
    avgWageTotal: avg.wageTotal,
    dailyAvgWage: avg.daily,
    severanceEligible,
    severanceReason,
    severance,
    serviceYearsForTax: severanceEligible ? serviceYearsForTax : 0,
    retirementTax,
    severanceNet,
    hourlyOrdinary: ow.hourly,
    dailyOrdinary: ow.daily,
    leavePay,
    lastMonth,
    benefit: {
      status,
      message,
      rule,
      floor,
      cap,
      baseDaily,
      rawDaily,
      daily,
      limitedBy,
      insuredMonths,
      unitDaysEstimate,
      days,
      band,
      total,
      proposed,
    },
    fromCompany,
    total: fromCompany + total,
  };
}

export function fmtService(s: { months: number; days: number }): string {
  const y = Math.floor(s.months / 12);
  const m = s.months % 12;
  const parts: string[] = [];
  if (y) parts.push(`${y}년`);
  if (m) parts.push(`${m}개월`);
  if (s.days || parts.length === 0) parts.push(`${s.days}일`);
  return parts.join(" ");
}

function emptyResult(input: ResignationInput, error: string): ResignationResult {
  const rule = benefitRuleFor(new Date().getUTCFullYear());
  const tax = calcRetirementTax(0, 0);
  return {
    valid: false,
    error,
    exitDate: "",
    serviceDays: 0,
    service: { months: 0, days: 0 },
    avgPeriodDays: 0,
    avgWageTotal: 0,
    dailyAvgWage: 0,
    severanceEligible: false,
    severanceReason: error,
    severance: 0,
    serviceYearsForTax: 0,
    retirementTax: tax,
    severanceNet: 0,
    hourlyOrdinary: 0,
    dailyOrdinary: 0,
    leavePay: 0,
    lastMonth: { workedDays: 0, monthDays: 0, pay: 0 },
    benefit: {
      status: input.reason === "voluntary" ? "voluntary" : "short",
      message: error,
      rule,
      floor: benefitFloor(rule),
      cap: rule.dailyCap,
      baseDaily: 0,
      rawDaily: 0,
      daily: 0,
      limitedBy: null,
      insuredMonths: 0,
      unitDaysEstimate: 0,
      days: 0,
      band: 0,
      total: 0,
      proposed: null,
    },
    fromCompany: 0,
    total: 0,
  };
}
