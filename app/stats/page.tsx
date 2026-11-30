import type { Metadata } from "next";
import Link from "next/link";
import Faq from "../components/Faq";
import StatsDashboard from "./StatsDashboard";
import { getAllLiveDraws, computeFrequency } from "@/lib/lotto-live";
import { gapsByNumber, toMini } from "@/lib/lotto-stats";

const FAQ = [
  {
    q: "많이 나온 번호를 고르면 당첨 확률이 높아지나요?",
    a: "아닙니다. 로또는 매 회차가 서로 독립적인 추첨이라, 과거에 자주 나온 번호가 다음에 더 잘 나온다는 근거는 없습니다. 통계는 '지금까지의 경향'을 보여줄 뿐, 미래 확률을 바꾸지 않습니다. 재미와 참고용으로만 보세요.",
  },
  {
    q: "출현 통계는 몇 회차 기준인가요?",
    a: "출현 횟수·구간별 출현·타점 패턴표는 최근 10·20·50·100회 중에서 고를 수 있고 기본은 50회입니다. 새 회차가 추가되면 가장 오래된 회차가 빠집니다. '오래 안 나온 번호'와 미출현 기간만은 1회부터 전 회차 기준입니다. 표본 구간이 짧으면 편차가 커 보일 수 있으니, 특정 번호가 많거나 적게 나온 것도 우연일 가능성이 큽니다. 1회부터의 전 회차 흐름은 회차별 추이 대시보드에서 볼 수 있습니다.",
  },
  {
    q: "'뜨거운 번호'와 '차가운 번호'가 뭔가요?",
    a: "흔히 최근에 자주 나온 번호를 뜨거운(hot) 번호, 오랫동안 안 나온 번호를 차가운(cold) 번호라고 부릅니다. 번호 선택의 재미 요소일 뿐 확률적 우위는 없습니다.",
  },
  {
    q: "오래 안 나온 번호는 곧 나오나요?",
    a: "아닙니다. 어떤 번호가 수십 회 동안 안 나왔어도 다음 회차에 나올 확률은 다른 번호와 똑같이 45분의 6입니다. 추첨기는 지난 결과를 기억하지 않습니다. '오래 안 나온 번호'는 지난 기록을 정리한 것일 뿐, 나올 차례를 뜻하지 않습니다.",
  },
  {
    q: "타점 패턴표는 어떻게 보나요?",
    a: "가로가 1~45번, 세로가 회차입니다(맨 위가 최신 회차). 그 회차 당첨번호 자리에 공 색깔 점을, 보너스 번호 자리에 빈 원을 찍었습니다. 세로로 점이 몰린 줄은 그 기간에 자주 나온 번호, 비어 있는 줄은 안 나온 번호입니다. 무작위 추첨에서도 이런 뭉침과 빈칸은 자연스럽게 생깁니다.",
  },
  {
    q: "보너스 번호도 통계에 포함되나요?",
    a: "이 통계는 당첨번호 6개를 기준으로 집계합니다. 보너스 번호는 2등 판정에만 쓰이는 별도 번호라, 출현 빈도 집계에서는 제외하는 것이 일반적입니다.",
  },
];

export const metadata: Metadata = {
  title: "로또 번호 통계 — 최근 많이 나온 번호·안 나온 번호·타점 패턴표",
  description:
    "최근 10·20·50·100회 로또 당첨번호로 많이 나온 번호, 안 나온 번호, 오래 안 나온 번호(미출현 기간), 구간별 출현과 회차별 타점 패턴표를 한눈에 봅니다. 매주 추첨 후 자동 갱신됩니다.",
  keywords: ["로또 번호 통계", "로또 많이 나온 번호", "로또 미출현 번호", "로또 안 나온 번호", "로또 패턴표", "최근 로또 당첨번호"],
  alternates: { canonical: "/stats" },
};

export const revalidate = 3600;

export default async function StatsPage() {
  // 전 회차(Upstash mget)를 받아 최근 100회는 화면으로, 전체는 미출현 기간 계산에 쓴다.
  const all = (await getAllLiveDraws()).slice().sort((a, b) => b.drwNo - a.drwNo); // 최신순
  const recent = all.slice(0, 100).map(toMini);
  const gaps = gapsByNumber(all.map(toMini));
  const draws = all.slice(0, 50);
  const freq = computeFrequency(draws);
  const totalDraws = draws.length;

  // 읽는 법 섹션용: 번호당 평균 출현 횟수와 최다·최소 번호(동률이면 모두 표시)
  const expected = ((totalDraws * 6) / 45).toFixed(1);
  const top = freq[0];
  const bottom = freq[freq.length - 1];
  const numsWith = (count: number) =>
    freq
      .filter((f) => f.count === count)
      .map((f) => f.number)
      .sort((a, b) => a - b)
      .join("·");
  const topNums = numsWith(top.count);
  const bottomNums = numsWith(bottom.count);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">로또 번호 통계</h1>
        <p className="mt-1 text-sm text-slate-500">
          최근 당첨번호로 많이 나온 번호, 안 나온 번호, 구간별 출현과 회차별 타점을 정리했습니다.
          제{all[0]?.drwNo}회까지 반영, 매주 추첨 후 자동 갱신됩니다.
        </p>
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-relaxed text-amber-800 ring-1 ring-amber-100">
          지난 기록을 정리한 자료입니다. 매 추첨은 서로 독립적이라, 많이 나온 번호든 오래 안 나온
          번호든 다음 회차에 나올 확률은 모두 같습니다.
        </p>
      </div>

      <StatsDashboard recent={recent} gaps={gaps} />

      {/* 통계 읽는 법과 한계 — 콘텐츠 보강 + 확률 오해 방지 */}
      <section className="rounded-2xl bg-white p-5 text-sm leading-relaxed text-slate-600 shadow-sm ring-1 ring-slate-100">
        <h2 className="text-base font-bold text-slate-800">
          이 통계를 읽는 법과 한계
        </h2>
        <p className="mt-2">
          기본으로 보이는 최근 {totalDraws}개 회차의 당첨번호 6개(보너스 번호 제외)를
          번호별로 세 보면, 모두 {(totalDraws * 6).toLocaleString()}개 번호가
          나왔으니 번호 하나당 평균은 약 {expected}회이고, 이번 집계에서 가장 많이
          나온 번호는 {topNums}번({top.count}회), 가장 적게 나온 번호는{" "}
          {bottomNums}번({bottom.count}회)입니다.
        </p>
        <p className="mt-2">
          이 정도 차이는 무작위 추첨에서 자연스럽게 생깁니다.
          {totalDraws === 50 && (
            <>
              {" "}
              컴퓨터로 공정한 추첨 50회를 5만 번 반복해 보면, 가장 많이 나온 번호는
              보통 11~15회, 가장 적게 나온 번호는 1~3회였습니다.
            </>
          )}{" "}
          {totalDraws}회는 표본이 작아 몇 주만 지나도 순위가 크게 바뀌고, 전
          회차로 넓혀 봐도 번호별 차이는 우연의 범위 안에 있습니다(
          <Link href="/guide/lotto-number-frequency-test" className="text-indigo-600 hover:underline">
            자주 나온 번호를 고르면 유리할까? 직접 검증
          </Link>
          ).
        </p>
        <p className="mt-2">
          가장 중요한 전제는 <b>매 추첨이 서로 독립적</b>이라는 점입니다. 많이 나온
          번호가 다음에 더 잘 나오지도, 덜 나온 번호가 &lsquo;나올 때가 된&rsquo;
          것도 아닙니다. 그래서 이 표는 다음 회차 예측에 쓸 수 없고, 어떤 조합이든
          1등 확률은 8,145,060분의 1로 같습니다. 홀짝·합계처럼 &lsquo;자주 나오는
          모양&rsquo;도 마찬가지입니다(
          <Link href="/guide/lotto-odd-even-sum-distribution" className="text-indigo-600 hover:underline">
            홀짝·합계 분포 분석
          </Link>
          ).
        </p>
        <p className="mt-2">
          이 통계는 지난 결과를 기록한 참고 자료일 뿐, 복권 구매를 권하지
          않습니다. 어떤 번호를 골라도 확률은 같으니 번호는 마음에 드는 숫자로 고르고,
          복권은 여윳돈으로 소액만 즐기세요. 도박 문제로 어려움이
          있다면 한국도박문제예방치유원(국번 없이 1336)에서 상담받을 수 있습니다.
        </p>
        <p className="mt-2 text-slate-400">
          확률에 대한 더 자세한 이야기는{" "}
          <Link href="/guide/lotto-probability" className="text-indigo-600 hover:underline">
            &lsquo;로또 1등 확률과 번호 고르기의 진실&rsquo;
          </Link>{" "}
          가이드에서, 회차별 당첨금·당첨자 흐름은{" "}
          <Link href="/lotto/trends" className="text-indigo-600 hover:underline">
            추이 대시보드
          </Link>
          에서 확인하세요.
        </p>
      </section>

      <Faq items={FAQ} />
    </div>
  );
}
