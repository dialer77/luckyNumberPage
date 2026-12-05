// 연차 유급휴가 계산 (근로기준법 제60조). 계산기(/calc/annual-leave)와 그 페이지의 예시 표,
// 가이드 글(annual-leave-reset)이 모두 이 함수를 쓴다. 규칙이 바뀌면 이 파일만 고친다.
//
// 확인 기준: 2026-12-05 현재 시행 중인 근로기준법(법률 제21533호, 2026.10.8. 시행)
//   https://www.law.go.kr/법령/근로기준법/제60조
// - 2026.6.9. 공포된 법률 제21784호가 2027.6.10.부터 '시간 단위 연차'(새 제60조 제5항)를 넣고
//   제60조 제5~7항을 제6~8항으로 옮긴다. 발생 일수 규칙은 그대로라 계산은 바뀌지 않는다.
//   https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=286771
//
// 날짜는 "YYYY-MM-DD" 문자열로 주고받고, 안에서는 UTC 자정 기준 '일 번호'로 계산해 시간대 영향을 없앤다.

const DAY_MS = 86_400_000;

// ───────────────────────── 날짜 도우미 ─────────────────────────

function dayNum(y: number, m: number, d: number): number {
  return Date.UTC(y, m - 1, d) / DAY_MS; // m 이 12를 넘거나 0이어도 Date.UTC 가 알아서 넘김
}

function ymd(n: number): { y: number; m: number; d: number } {
  const t = new Date(n * DAY_MS);
  return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate() };
}

function daysInMonth(y: number, m: number): number {
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** "YYYY-MM-DD" → 일 번호. 형식이 틀리거나 없는 날짜(2월 30일 등)면 null */
export function parseDate(s: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return dayNum(y, mo, d);
}

/** 일 번호 → "YYYY-MM-DD" */
export function toISO(n: number): string {
  const { y, m, d } = ymd(n);
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "YYYY-MM-DD" → "2026. 7. 1." */
export function formatDateKo(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return `${y}. ${m}. ${d}.`;
}

/** 일수 표시: 정수면 "15", 소수면 둘째 자리까지 "7.56" */
export function formatDays(n: number): string {
  const r = Math.round(n * 100) / 100;
  return Number.isInteger(r) ? String(r) : r.toFixed(2).replace(/0$/, "");
}

/**
 * 입사일부터 k개월(12개월 = 1년) 동안의 기간이 끝난 '다음 날'.
 * 근로 기간은 입사일 0시부터 세므로 첫날을 넣고(민법 제157조 단서), 끝나는 날은 마지막 달의
 * '입사일과 같은 날짜'의 전날이다. 그 달에 같은 날짜가 없으면(예: 1월 31일 입사 → 2월) 그 달
 * 말일에 끝난다(민법 제160조). 연차는 이 '다음 날'에 생긴다(아래 대법원 판결).
 */
export function periodNextDay(hire: number, months: number): number {
  const { y, m, d } = ymd(hire);
  const idx = m - 1 + months;
  const ty = y + Math.floor(idx / 12);
  const tm = (idx % 12) + 1;
  if (d <= daysInMonth(ty, tm)) return dayNum(ty, tm, d);
  return dayNum(ty, tm + 1, 1); // 같은 날짜가 없는 달 → 말일에 끝나고 다음 달 1일에 발생
}

// ───────────────────────── 규칙 ─────────────────────────

/**
 * 근속 n년을 채운 날 생기는 연차 일수.
 * - 1년간 80% 이상 출근 → 15일 (근로기준법 제60조 제1항)
 * - 3년 이상 근속 → 최초 1년을 넘는 근속 2년마다 1일 가산, 가산 포함 25일 한도 (제60조 제4항)
 *   → 1~2년 15일, 3~4년 16일, 5~6년 17일 … 21년 이상 25일
 */
export function leaveDaysForYears(n: number): number {
  if (n < 1) return 0;
  return Math.min(25, 15 + Math.floor((n - 1) / 2));
}

/** 1년 미만 기간에 1개월 개근마다 1일, 최대 11일 (제60조 제2항). 12번째 달을 채우면 1년이 되어 제1항 15일로 넘어간다 */
export const MONTHLY_MAX = 11;

// 연차수당의 1일 통상임금: 월급 ÷ 월 통상임금 산정 기준시간 × 1일 소정근로시간
// - 근로기준법 시행령 제6조 제2항 제4호: 월급 ÷ (1주 통상임금 산정 기준시간 × 1년 평균 주 수 ÷ 12)
//   주 40시간 + 유급 주휴 8시간 = 48시간 × (365 ÷ 7) ÷ 12 ≈ 208.6 → 실무·최저임금 고시의 209시간
// - 같은 조 제3항: 일급 = 시간급 × 1일 소정근로시간(8시간)
// - 연차수당은 취업규칙 등에서 정한 '통상임금 또는 평균임금'으로 준다(제60조 제5항). 이 계산은 통상임금 기준.
export const MONTHLY_STANDARD_HOURS = 209;
export const DAILY_HOURS = 8;

export function annualLeavePay(monthlyOrdinaryWage: number, days: number) {
  const hourly = monthlyOrdinaryWage / MONTHLY_STANDARD_HOURS;
  const daily = hourly * DAILY_HOURS;
  return {
    hourly: Math.round(hourly),
    daily: Math.round(daily),
    total: Math.round(daily * Math.max(0, days)),
  };
}

// ───────────────────────── 계산 ─────────────────────────

export type LeaveMethod = "hire" | "fiscal";

export type GrantKind = "monthly" | "annual" | "prorated";

export type Grant = {
  date: string; // 발생일 (이날 재직 중이어야 생긴다)
  days: number;
  kind: GrantKind;
  label: string;
  expires: string; // 이날까지 쓸 수 있고 다음 날 소멸 (제60조 제7항)
  /** 출근율 80% 미만이라 15일 대신 '개근한 달 수만큼'이 되는 연차(일수를 알 수 없어 0으로 둠) */
  attendanceDependent?: boolean;
};

export type MethodResult = {
  method: LeaveMethod;
  grants: Grant[]; // 기준일까지 생긴 연차
  total: number; // 기준일까지 생긴 연차 합계(월차 포함)
  monthlyTotal: number; // 그중 1년 미만 월차
  next: Grant | null; // 기준일 다음에 처음 생기는 연차
};

export type LeaveInput = {
  hireDate: string; // 입사일
  baseDate: string; // 기준일(오늘) 또는 마지막 근무일(퇴사 예정)
  quitting?: boolean; // true 면 baseDate 를 '마지막 근무일(재직 마지막 날)'로 본다
  attendance80?: boolean; // 1년간 출근율 80% 이상 (기본 true)
  fivePlus?: boolean; // 상시 5명 이상 사업장 (기본 true)
};

export type YearRow = { year: number; hire: number; fiscal: number; hireCum: number; fiscalCum: number };

export type LeaveResult =
  | { ok: false; error: string }
  | {
      ok: true;
      applicable: boolean; // 5인 미만이면 false (연차 규정 미적용)
      quitting: boolean;
      attendance80: boolean;
      hireDate: string;
      baseDate: string;
      serviceMonths: number; // 기준일까지 채운 개월 수
      hire: MethodResult;
      fiscal: MethodResult;
      monthly: { grants: Grant[]; earned: number; expires: string }; // 1년 미만 월차 11번 전체(미래 포함)
      years: YearRow[]; // 달력 연도별 발생 일수 비교
      /** 퇴사 정산: 입사일 기준 총량 − 회계연도 기준 총량 (양수면 회계연도 회사가 차이를 수당으로 정산) */
      settlement: { hireTotal: number; fiscalTotal: number; diff: number } | null;
    };

/**
 * 1년 미만 월차 (입사일 기준·회계연도 기준 공통).
 * - 1개월 개근 시 1일, 1개월 근로를 마친 '다음 날' 생긴다 → 그날 재직 중이어야 함
 *   (대법원 2021.10.14. 선고 2021다227100, 고용노동부 2021.12.16. 행정해석 변경)
 * - 회계연도 기준 회사도 1년 미만 연차는 입사일 기준으로 준다
 *   (고용노동부 '1년 미만 연차휴가 사용촉진 관련 주요 QA'(2020.5): "1년미만근로자의 연차휴가는 회계연도를 기준으로 부여할 수 없음")
 * - 사용 기한: 입사 후 최초 1년의 근로가 끝날 때까지. 즉 입사 1년이 되는 날 소멸 (제60조 제7항, 2020.3.31. 개정)
 * - 2년차에 받는 15일에서 빼지 않는다 (2017.11.28. 개정으로 옛 제60조 제3항 삭제, 2018.5.29. 시행;
 *   법제처 법령해석 24-0345(2024.7.9.)도 '11일과 별도로 15일')
 */
function monthlyGrants(hire: number): Grant[] {
  const expires = toISO(periodNextDay(hire, 12) - 1);
  return Array.from({ length: MONTHLY_MAX }, (_, i) => ({
    date: toISO(periodNextDay(hire, i + 1)),
    days: 1,
    kind: "monthly" as const,
    label: `입사 ${i + 1}개월 개근`,
    expires,
  }));
}

/**
 * 입사일 기준 (법의 원칙).
 * - 근속 n년을 채운 다음 날(입사 n주년 되는 날) 15일(+가산) 발생. 그날 재직 중이어야 한다.
 *   대법원 2021다227100: "연차휴가를 사용할 권리는 … 그 전년도 1년간의 근로를 마친 다음 날 발생 … 그 전에 퇴직 등으로
 *   근로관계가 종료한 경우에는 … 연차휴가수당도 청구할 수 없다" → 1년 계약 만료 퇴사는 최대 11일.
 *   고용노동부 2021.12.16.: 1년 근로를 마친 다음 날(366일째) 근로관계가 있어야 15일 발생.
 * - 사용 기한은 발생일부터 1년 (제60조 제7항)
 */
function hireBasedAnnual(hire: number, horizon: number, attendance80: boolean): Grant[] {
  const out: Grant[] = [];
  for (let n = 1; ; n++) {
    const date = periodNextDay(hire, 12 * n);
    if (date > horizon) break;
    const full = leaveDaysForYears(n);
    out.push({
      date: toISO(date),
      days: attendance80 ? full : 0,
      kind: "annual",
      label: `근속 ${n}년`,
      expires: toISO(periodNextDay(hire, 12 * (n + 1)) - 1),
      ...(attendance80 ? {} : { attendanceDependent: true }),
    });
  }
  return out;
}

/**
 * 회계연도(1월 1일~12월 31일) 기준.
 * 근로기준법에 규정은 없고, 노사 합의(취업규칙·단체협약)가 있으면 노무관리 편의상 허용된다는 판례·행정해석에 따른 방식.
 * 고용노동부 '1년 미만 근로자 등에 대한 연차휴가 보장 확대 관련 개정 근로기준법 설명자료'(2018.5.) 5~6쪽:
 * - 연도 중 입사자의 다음 해 1월 1일 연차 = 15일 × 입사일~12월 31일 근속 일수 ÷ 365 (예: 7.1. 입사 → 약 7.5일)
 *   + 이와 별도로 입사일부터 1년간 1개월 개근마다 1일(최대 11일)
 * - 퇴직할 때 입사일 기준으로 센 연차보다 회계연도 기준으로 받은 연차가 적으면 부족한 일수만큼 수당으로 보상
 * 그 뒤 해마다 1월 1일에 15일(+가산)을 주고, 그해 12월 31일까지 쓴다.
 *
 * [단순화] 가산휴가(16일~)를 몇 번째 1월 1일부터 줄지는 법·행정해석에 정해진 방식이 없어 회사마다 다르다.
 * 여기서는 '그 1월 1일 현재 실제로 채운 근속연수'로 센다(입사 첫해를 1년으로 쳐 주는 회사라면 실제 일수가 더 많다).
 * 어느 쪽이든 퇴사 때 입사일 기준보다 적으면 차이를 정산해야 하므로 법정 최소 보장에는 영향이 없다.
 * [단순화] 비례분은 소수점 그대로 둔다. 회사에 따라 올림·반올림하거나 시간 단위로 준다.
 */
function fiscalAnnual(hire: number, horizon: number, attendance80: boolean): Grant[] {
  const out: Grant[] = [];
  const h = ymd(hire);
  const hireIsJan1 = h.m === 1 && h.d === 1;
  for (let y = h.y + 1; ; y++) {
    const date = dayNum(y, 1, 1);
    if (date > horizon) break;
    const expires = toISO(dayNum(y, 12, 31));
    if (y === h.y + 1 && !hireIsJan1) {
      const worked = dayNum(h.y, 12, 31) - hire + 1; // 입사일~12.31. (첫날 포함)
      const full = Math.min(15, (15 * worked) / 365);
      out.push({
        date: toISO(date),
        days: attendance80 ? full : 0,
        kind: "prorated",
        label: `${h.y}년 근무 ${worked}일 비례분`,
        expires,
        ...(attendance80 ? {} : { attendanceDependent: true }),
      });
      continue;
    }
    // 이 1월 1일까지 채운 근속연수 (입사 n주년이 이날 이전이거나 같은 날)
    let n = 0;
    while (periodNextDay(hire, 12 * (n + 1)) <= date) n++;
    const full = leaveDaysForYears(n);
    out.push({
      date: toISO(date),
      days: attendance80 ? full : 0,
      kind: "annual",
      label: `${y}년분 (1월 1일 근속 ${n}년)`,
      expires,
      ...(attendance80 ? {} : { attendanceDependent: true }),
    });
  }
  return out;
}

function summarize(method: LeaveMethod, all: Grant[], base: number): MethodResult {
  const sorted = [...all].sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  const baseISO = toISO(base);
  const grants = sorted.filter((g) => g.date <= baseISO);
  const next = sorted.find((g) => g.date > baseISO) ?? null;
  const total = grants.reduce((s, g) => s + g.days, 0);
  const monthlyTotal = grants.filter((g) => g.kind === "monthly").reduce((s, g) => s + g.days, 0);
  return { method, grants, total, monthlyTotal, next };
}

export function calcAnnualLeave(input: LeaveInput): LeaveResult {
  const hire = parseDate(input.hireDate);
  const base = parseDate(input.baseDate);
  if (hire === null) return { ok: false, error: "입사일을 확인해 주세요." };
  if (base === null) return { ok: false, error: "기준일을 확인해 주세요." };
  if (base < hire) return { ok: false, error: "기준일(마지막 근무일)이 입사일보다 빠릅니다." };
  if (ymd(hire).y < 1990 || ymd(base).y > 2100) return { ok: false, error: "1990년 이후 입사일로 넣어 주세요." };

  const attendance80 = input.attendance80 ?? true;
  const applicable = input.fivePlus ?? true;
  const quitting = input.quitting ?? false;

  // '다음 연차'를 찾으려고 기준일 뒤 2년까지 만든다.
  const horizon = dayNum(ymd(base).y + 2, 12, 31);
  const monthlyAll = monthlyGrants(hire);

  // 상시 4명 이하 사업장은 연차 규정(제60조)이 적용되지 않는다: 근로기준법 제11조 제2항, 시행령 제7조 [별표 1]
  const hireAll = applicable ? [...monthlyAll, ...hireBasedAnnual(hire, horizon, attendance80)] : [];
  const fiscalAll = applicable ? [...monthlyAll, ...fiscalAnnual(hire, horizon, attendance80)] : [];

  const hireRes = summarize("hire", hireAll, base);
  const fiscalRes = summarize("fiscal", fiscalAll, base);

  let serviceMonths = 0;
  while (periodNextDay(hire, serviceMonths + 1) <= base + 1) serviceMonths++;

  // 달력 연도별 비교
  const years: YearRow[] = [];
  let hc = 0;
  let fc = 0;
  for (let y = ymd(hire).y; y <= ymd(base).y; y++) {
    const p = `${y}-`;
    const hy = hireRes.grants.filter((g) => g.date.startsWith(p)).reduce((s, g) => s + g.days, 0);
    const fy = fiscalRes.grants.filter((g) => g.date.startsWith(p)).reduce((s, g) => s + g.days, 0);
    hc += hy;
    fc += fy;
    years.push({ year: y, hire: hy, fiscal: fy, hireCum: hc, fiscalCum: fc });
  }

  const baseISO = toISO(base);
  return {
    ok: true,
    applicable,
    quitting,
    attendance80,
    hireDate: toISO(hire),
    baseDate: baseISO,
    serviceMonths,
    hire: hireRes,
    fiscal: fiscalRes,
    monthly: {
      grants: applicable ? monthlyAll : [],
      earned: applicable ? monthlyAll.filter((g) => g.date <= baseISO).length : 0,
      expires: toISO(periodNextDay(hire, 12) - 1),
    },
    years,
    settlement: quitting
      ? { hireTotal: hireRes.total, fiscalTotal: fiscalRes.total, diff: hireRes.total - fiscalRes.total }
      : null,
  };
}

/** 두 날짜 사이 일수 (b − a) */
export function daysBetween(a: string, b: string): number {
  const x = parseDate(a);
  const y = parseDate(b);
  return x === null || y === null ? 0 : y - x;
}

/** "1년 3개월" */
export function formatService(months: number): string {
  const y = Math.floor(months / 12);
  const m = months % 12;
  if (y === 0) return `${m}개월`;
  return m === 0 ? `${y}년` : `${y}년 ${m}개월`;
}

/** 페이지·가이드 예시에 쓰는 입사일 (2025년 7월 1일) */
export const EXAMPLE_HIRE = "2025-07-01";

/** 계산 근거 (2026-12-05 확인). 페이지·가이드가 같이 쓴다 */
export const ANNUAL_LEAVE_SOURCES: { label: string; desc: string; url: string }[] = [
  {
    label: "근로기준법 제60조·제61조 (국가법령정보센터)",
    desc: "연차 일수·사용 기한·사용 촉진. 2026.10.8. 시행본 기준",
    url: "https://www.law.go.kr/법령/근로기준법/제60조",
  },
  {
    label: "근로기준법 시행령 (국가법령정보센터)",
    desc: "제6조 통상임금 산정, 제7조 [별표 1] 4명 이하 사업장 적용 규정, 제7조의2 근로자 수 산정",
    url: "https://www.law.go.kr/법령/근로기준법시행령",
  },
  {
    label: "대법원 2021. 10. 14. 선고 2021다227100 판결",
    desc: "연차는 1년 근로를 마친 다음 날 발생, 1년 기간제는 최대 11일",
    url: "https://www.law.go.kr/판례/(2021다227100)",
  },
  {
    label: "대법원 2018. 6. 28. 선고 2016다48297 판결",
    desc: "발생일 전에 근로관계가 끝나면 그해 연차수당도 청구할 수 없음",
    url: "https://www.law.go.kr/판례/(2016다48297)",
  },
  {
    label: "대법원 2020. 2. 27. 선고 2019다279283 판결",
    desc: "사용촉진 뒤 지정일에 출근해 일했고 회사가 노무 수령을 분명히 거부하지 않았다면 수당 의무가 남음",
    url: "https://www.law.go.kr/판례/(2019다279283)",
  },
  {
    label: "고용노동부 보도자료 '연차유급휴가 행정해석 변경' (2021.12.16.)",
    desc: "1년 근로 후 다음 날(366일째) 근로관계가 있어야 15일 발생",
    url: "https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=13052",
  },
  {
    label: "고용노동부 '1년 미만 근로자 등에 대한 연차휴가 보장 확대 관련 개정 근로기준법 설명자료' (2018.5.)",
    desc: "회계연도 기준 부여 방법(첫해 비례분 + 월차), 퇴직 시 입사일 기준과 비교해 부족분 수당 보상",
    url: "https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20180600335",
  },
  {
    label: "고용노동부 '개정 근로기준법 설명자료(1년 미만 근로자 및 80% 미만 출근자 연차휴가 제도)'·'주요 QA' (2020)",
    desc: "1년 미만 연차 소멸 시기, 사용촉진, 1년 미만 연차는 회계연도 기준 부여 불가",
    url: "https://www.moel.go.kr/policy/policydata/view.do?bbs_seq=20200301479",
  },
  {
    label: "법제처 법령해석 24-0345 (2024.7.9.)",
    desc: "1년 미만 월차 11일과 별도로 2년차 15일 부여",
    url: "https://moleg.go.kr/lawinfo/nwLwAnInfo.mo?cs_seq=439730",
  },
  {
    label: "근로기준법 개정 법률 제21784호 개정이유 (2027.6.10. 시행)",
    desc: "시간 단위 연차 분할 사용, 연차 사용을 이유로 한 불리한 처우 금지",
    url: "https://www.law.go.kr/LSW/lsRvsDocInfoR.do?lsiSeq=286771",
  },
];
