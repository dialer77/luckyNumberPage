import type { Metadata } from "next";
import Link from "next/link";
import Faq from "../components/Faq";

export const metadata: Metadata = {
  title: "머니계산기 — 연봉 실수령액·연봉 순위·당첨금 세금·적금 이자 계산",
  description:
    "연봉 실수령액과 2026 실수령액 표, 내 연봉 상위 몇 %, 나이대별 월급 순위, 로또 당첨금 세금, 적금·예금 이자, 퇴직금, 대출 원리금까지 돈 계산기와 계산표를 한곳에 모았습니다.",
  alternates: { canonical: "/calc" },
};

const CALC_FAQ = [
  {
    q: "당첨금 실수령액은 어떻게 계산하나요?",
    a: "복권 당첨금은 3억원 이하 22%, 3억원 초과분 33%가 과세됩니다. 세전 금액을 넣으면 세금을 뺀 실수령액을 바로 보여줍니다.",
  },
  {
    q: "복리와 단리는 뭐가 다른가요?",
    a: "단리는 원금에만 이자가 붙고, 복리는 이자에도 이자가 붙습니다. 기간이 길수록 복리 효과가 커져요. 복리 계산기로 확인해 보세요.",
  },
  {
    q: "적금과 예금의 차이는 무엇인가요?",
    a: "적금은 매달 일정액을 나눠 넣는 방식, 예금은 목돈을 한 번에 예치하는 방식입니다. 같은 금리라도 이자 계산 방식이 달라요.",
  },
  {
    q: "이직하면 소득이 얼마나 차이나나요?",
    a: "연봉은 매년 인상률만큼 복리로 오르기 때문에, 이직으로 올린 연봉 차이도 시간이 갈수록 벌어집니다. 이직 연봉 계산기로 누적 차이를 볼 수 있어요.",
  },
];

// 머니계산기 "대문" — 계산기들을 카드로 정리.
const CALCULATORS = [
  {
    href: "/calc/prize",
    emoji: "🎯",
    title: "당첨금 실수령액 계산기",
    desc: "세전 당첨금 → 세금·세후 실수령액",
  },
  {
    href: "/calc/prize-table",
    emoji: "🧾",
    title: "로또 당첨금 실수령액 표",
    desc: "1억~100억, 세금·실효세율 한눈에",
  },
  {
    href: "/calc/compound",
    emoji: "📈",
    title: "복리 계산기",
    desc: "원금이 복리로 불어나면 얼마?",
  },
  {
    href: "/calc/year-end-tax",
    emoji: "🧮",
    title: "2026 연말정산 계산기",
    desc: "카드·연금저축·월세 넣고 환급 예상액 미리 보기",
  },
  {
    href: "/calc/take-home",
    emoji: "💵",
    title: "연봉 실수령액 계산기",
    desc: "4대보험·세금 뗀 세후 월급",
  },
  {
    href: "/calc/salary-table",
    emoji: "📋",
    title: "2026 연봉 실수령액 표",
    desc: "2천만~1억 5천만원, 100만원 단위 월급 한눈에",
  },
  {
    href: "/calc/salary-rank",
    emoji: "🏆",
    title: "내 연봉 상위 몇 %",
    desc: "국세청 2024년 자료로 본 전국 직장인 순위",
  },
  {
    href: "/calc/salary-by-age",
    emoji: "👥",
    title: "내 월급, 내 나이대에서 상위 몇 %",
    desc: "20대~60대 나이대별 중위·평균 월급과 내 위치",
  },
  {
    href: "/calc/salary",
    emoji: "💼",
    title: "이직 연봉 계산기",
    desc: "이직으로 벌어지는 누적 소득 차이",
  },
  {
    href: "/calc/savings",
    emoji: "🏦",
    title: "적금·예금 계산기",
    desc: "세후 만기 수령액 계산",
  },
  {
    href: "/calc/savings-table",
    emoji: "📅",
    title: "적금·예금 이자 계산표",
    desc: "월 납입액·기간·금리별 세후 이자",
  },
  {
    href: "/calc/inflation",
    emoji: "🏷️",
    title: "물가 계산기",
    desc: "옛날 돈의 지금 가치 (인플레이션)",
  },
  {
    href: "/calc/loan",
    emoji: "🏦",
    title: "대출 원리금 계산기",
    desc: "월 상환액·총 이자·상환 스케줄",
  },
  {
    href: "/calc/average",
    emoji: "📊",
    title: "평단가·물타기 계산기",
    desc: "평균 매입가·수익률 계산",
  },
  {
    href: "/calc/resignation",
    emoji: "📦",
    title: "퇴사하면 받는 돈",
    desc: "퇴직금·연차수당·실업급여 한 번에 + 퇴사 체크리스트",
  },
  {
    href: "/calc/severance",
    emoji: "🧳",
    title: "퇴직금 계산기",
    desc: "근속·급여로 예상 퇴직금",
  },
  {
    href: "/calc/annual-leave",
    emoji: "🌴",
    title: "연차 계산기",
    desc: "입사일 기준 vs 회계연도(1월) 기준, 퇴사 시 연차수당",
  },
  {
    href: "/calc/severance-table",
    emoji: "📑",
    title: "퇴직금 계산표",
    desc: "월급·근속연수별 퇴직금과 퇴직소득세",
  },
];

export default function CalcHomePage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">🧮 머니계산기</h1>
        <p className="mt-1 text-sm text-slate-500">
          필요한 계산기를 골라보세요. 계산기는 하나씩 늘어납니다.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {CALCULATORS.map((c) => (
          <Link
            key={c.href}
            href={c.href}
            className="flex items-start gap-3 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-100 transition hover:-translate-y-0.5 hover:shadow-md"
          >
            <span className="text-2xl">{c.emoji}</span>
            <div>
              <div className="font-semibold">{c.title}</div>
              <div className="mt-0.5 text-sm text-slate-500">{c.desc}</div>
            </div>
          </Link>
        ))}
      </div>

      <Faq items={CALC_FAQ} />
    </div>
  );
}
