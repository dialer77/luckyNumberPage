"use client";
// 2026년 귀속 연말정산 환급 예상 계산기. 계산은 전부 lib/year-end-tax.ts 가 한다.

import { useState } from "react";
import { wonFull } from "@/lib/salary";
import {
  calcYearEndTax,
  defaultInsurance,
  estimateWithholding,
  yearEndHints,
  type YearEndInput,
} from "@/lib/year-end-tax";
import ShareButton from "@/app/components/ShareButton";
import { Card, NumberInput, Stat } from "./ui";

const MAN = 10_000;
const PRESETS = [3000, 4000, 5000, 6000, 8000, 10000]; // 총급여, 만원

type Form = {
  grossMan: number;
  prepaidMode: "estimate" | "manual";
  monthlyTax: number; // 원
  months: number;
  family: number;
  children: number;
  creditChildren: number;
  seniors: number;
  disabled: number;
  newborn: 0 | 1 | 2 | 3;
  married: boolean;
  // 이하 만원
  credit: number;
  debit: number;
  market: number;
  transit: number;
  culture: number;
  pensionSaving: number;
  irp: number;
  housingSaving: number;
  insurance: number;
  medicalSpecial: number;
  medicalGeneral: number;
  eduSelf: number;
  eduFamily: number;
  donation: number;
  hometown: number;
  rent: number;
  // 4대보험 직접 입력(원)
  insManual: boolean;
  pensionIns: number;
  healthIns: number;
};

const INITIAL: Form = {
  grossMan: 4000,
  prepaidMode: "estimate",
  monthlyTax: 0,
  months: 12,
  family: 1,
  children: 0,
  creditChildren: 0,
  seniors: 0,
  disabled: 0,
  newborn: 0,
  married: false,
  credit: 1200,
  debit: 300,
  market: 0,
  transit: 60,
  culture: 0,
  pensionSaving: 0,
  irp: 0,
  housingSaving: 0,
  insurance: 0,
  medicalSpecial: 0,
  medicalGeneral: 0,
  eduSelf: 0,
  eduFamily: 0,
  donation: 0,
  hometown: 0,
  rent: 0,
  insManual: false,
  pensionIns: 0,
  healthIns: 0,
};

export default function YearEndTaxCalculator() {
  const [f, setF] = useState<Form>(INITIAL);
  const set =
    <K extends keyof Form>(k: K) =>
    (v: Form[K]) =>
      setF((p) => ({ ...p, [k]: v }));

  const gross = f.grossMan * MAN;
  const est = estimateWithholding(gross, f.family, f.creditChildren);
  const prepaid = f.prepaidMode === "estimate" ? est.annual : Math.round(f.monthlyTax * f.months);

  const input: YearEndInput = {
    gross,
    family: f.family,
    seniors: f.seniors,
    disabled: f.disabled,
    children: f.children,
    creditChildren: f.creditChildren,
    newborn: f.newborn,
    married: f.married,
    pensionIns: f.insManual ? f.pensionIns : null,
    healthIns: f.insManual ? f.healthIns : null,
    housingSaving: f.housingSaving * MAN,
    card: {
      credit: f.credit * MAN,
      debit: f.debit * MAN,
      culture: f.culture * MAN,
      market: f.market * MAN,
      transit: f.transit * MAN,
    },
    pensionSaving: f.pensionSaving * MAN,
    irp: f.irp * MAN,
    insurance: f.insurance * MAN,
    medicalSpecial: f.medicalSpecial * MAN,
    medicalGeneral: f.medicalGeneral * MAN,
    eduSelf: f.eduSelf * MAN,
    eduFamily: f.eduFamily * MAN,
    donation: f.donation * MAN,
    hometown: f.hometown * MAN,
    rent: f.rent * MAN,
    prepaid,
  };
  const r = calcYearEndTax(input);
  const hints = yearEndHints(input, r);
  const s = r.chosen;
  const c = s.credits;
  const refund = r.refund >= 0;
  const special = c.insurance + c.medical + c.education + c.donation;

  function toggleInsManual(on: boolean) {
    if (on) {
      const d = defaultInsurance(gross);
      setF((p) => ({ ...p, insManual: true, pensionIns: d.pension, healthIns: d.health }));
    } else setF((p) => ({ ...p, insManual: false }));
  }

  return (
    <Card
      title="🧾 2026 연말정산 환급 계산기"
      desc="2026년에 번 근로소득을 2027년 1~2월에 정산할 때 돌려받거나 더 낼 세금을 미리 계산합니다. (2026년 귀속 세법 기준)"
    >
      {/* ── 기본 ── */}
      <Group title="1. 기본 정보">
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((m) => (
            <button
              key={m}
              onClick={() => set("grossMan")(m)}
              className={`rounded-full px-3 py-1.5 text-sm transition ${
                f.grossMan === m
                  ? "bg-indigo-600 text-white"
                  : "bg-white text-slate-600 shadow-sm ring-1 ring-slate-200 hover:ring-indigo-300"
              }`}
            >
              {m >= 10000 ? `${m / 10000}억` : `${m.toLocaleString()}만`}
            </button>
          ))}
        </div>
        <div className="mt-3 grid grid-cols-2 items-end gap-3">
          <NumberInput label="총급여 (만원)" value={f.grossMan} step={100} onChange={set("grossMan")} />
          <div className="flex items-end pb-2 text-xs leading-snug text-slate-400">
            연봉에서 비과세(식대 월 20만원 등)를 뺀 금액
          </div>
        </div>

        {/* 기납부세액 */}
        <div className="mt-4 rounded-xl bg-slate-50 p-3">
          <div className="text-sm font-medium text-slate-700">올해 이미 낸 소득세 (기납부세액)</div>
          <div className="mt-2 flex gap-2 text-sm">
            <ModeButton on={f.prepaidMode === "manual"} onClick={() => set("prepaidMode")("manual")}>
              급여명세서로 입력
            </ModeButton>
            <ModeButton on={f.prepaidMode === "estimate"} onClick={() => set("prepaidMode")("estimate")}>
              모르면 추정
            </ModeButton>
          </div>
          {f.prepaidMode === "manual" ? (
            <div className="mt-3 grid grid-cols-2 items-end gap-3">
              <NumberInput label="월 소득세 (원)" value={f.monthlyTax} step={1000} onChange={set("monthlyTax")} />
              <NumberInput label="개월 수" value={f.months} step={1} onChange={(v) => set("months")(Math.min(12, v))} />
              <p className="col-span-2 text-xs leading-relaxed text-slate-400">
                급여명세서의 &lsquo;소득세&rsquo;(지방소득세 말고) 월 금액 × 개월 수 = 연 {wonFull(prepaid)}.
                달마다 다르면 1~12월 합계를 개월 수 1로 넣어도 됩니다.
              </p>
            </div>
          ) : (
            <p className="mt-2 text-xs leading-relaxed text-slate-500">
              국세청 근로소득 간이세액표(100%)로 추정: 월 약 {wonFull(est.monthly)} × 12 ={" "}
              <b className="text-slate-700">{wonFull(est.annual)}</b>. 총급여를 12개월 똑같이 받았다고 본
              대략값이라, 상여금이 있거나 회사에 80%·120%로 신청했다면 실제와 다릅니다.
            </p>
          )}
        </div>

        {/* 가족 */}
        <div className="mt-4 grid grid-cols-2 items-end gap-3">
          <NumberInput label="기본공제 인원(본인 포함)" value={f.family} step={1} onChange={(v) => set("family")(Math.max(1, v))} />
          <NumberInput label="그중 20세 이하 자녀" value={f.children} step={1} onChange={set("children")} />
          <NumberInput label="자녀 중 2016년 이전 출생" value={f.creditChildren} step={1} onChange={set("creditChildren")} />
          <NumberInput label="그중 70세 이상" value={f.seniors} step={1} onChange={set("seniors")} />
        </div>
        <div className="mt-3 grid grid-cols-2 items-end gap-3">
          <NumberInput label="그중 장애인" value={f.disabled} step={1} onChange={set("disabled")} />
          <div>
            <label className="block text-sm text-slate-500">2026년 출산·입양</label>
            <select
              value={f.newborn}
              onChange={(e) => set("newborn")(Number(e.target.value) as Form["newborn"])}
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-indigo-400"
            >
              <option value={0}>없음</option>
              <option value={1}>첫째</option>
              <option value={2}>둘째</option>
              <option value={3}>셋째 이상</option>
            </select>
          </div>
        </div>
        <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={f.married} onChange={(e) => set("married")(e.target.checked)} />
          2026년에 혼인신고를 했어요 (결혼세액공제 50만원, 생애 1회)
        </label>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          기본공제 가족은 연 소득금액 100만원 이하(근로소득만 있으면 총급여 500만원 이하)이고 나이 요건(자녀 20세
          이하, 부모 60세 이상)을 갖춰야 합니다. 2026년 귀속 자녀세액공제는 2016년 이전 출생(9세 이상, 2017년생 제외)
          자녀만 받습니다.
        </p>
      </Group>

      {/* ── 카드 ── */}
      <Group title="2. 카드 사용액 (연간, 만원)">
        <div className="grid grid-cols-2 items-end gap-3">
          <NumberInput label="신용카드" value={f.credit} step={100} onChange={set("credit")} />
          <NumberInput label="체크카드·현금영수증" value={f.debit} step={100} onChange={set("debit")} />
          <NumberInput label="전통시장" value={f.market} step={10} onChange={set("market")} />
          <NumberInput label="대중교통" value={f.transit} step={10} onChange={set("transit")} />
          <NumberInput label="도서·공연·영화·체육시설" value={f.culture} step={10} onChange={set("culture")} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          한 사용액은 한 칸에만 넣으세요(전통시장·대중교통 등은 위 신용·체크 칸에서 빼고). 총급여의 25%를 넘게 쓴
          부분부터 공제되며, 도서·공연 등 30%는 총급여 7천만원 이하만 해당합니다(초과면 신용카드로 계산).
        </p>
      </Group>

      {/* ── 저축·연금 ── */}
      <Group title="3. 연금·저축 (연간, 만원)">
        <div className="grid grid-cols-2 items-end gap-3">
          <NumberInput label="연금저축" value={f.pensionSaving} step={50} onChange={set("pensionSaving")} />
          <NumberInput label="IRP (개인 납입)" value={f.irp} step={50} onChange={set("irp")} />
          <NumberInput label="주택청약종합저축" value={f.housingSaving} step={10} onChange={set("housingSaving")} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          연금저축은 600만원, IRP를 합쳐 900만원까지 세액공제됩니다. 주택청약은 총급여 7천만원 이하 무주택
          세대주(또는 배우자)만, 연 300만원까지의 40%가 소득공제됩니다.
        </p>
      </Group>

      {/* ── 보험·의료·교육·기부·월세 ── */}
      <Group title="4. 보험·의료·교육·기부·월세 (연간, 만원)">
        <div className="grid grid-cols-2 items-end gap-3">
          <NumberInput label="보장성 보험료" value={f.insurance} step={10} onChange={set("insurance")} />
          <NumberInput label="월세 (1년 합계)" value={f.rent} step={50} onChange={set("rent")} />
          <NumberInput label="의료비① 본인 등" value={f.medicalSpecial} step={10} onChange={set("medicalSpecial")} />
          <NumberInput label="의료비② 다른 가족" value={f.medicalGeneral} step={10} onChange={set("medicalGeneral")} />
          <NumberInput label="교육비: 본인" value={f.eduSelf} step={10} onChange={set("eduSelf")} />
          <NumberInput label="교육비: 가족" value={f.eduFamily} step={10} onChange={set("eduFamily")} />
          <NumberInput label="기부금" value={f.donation} step={10} onChange={set("donation")} />
          <NumberInput label="고향사랑기부금" value={f.hometown} step={10} onChange={set("hometown")} />
        </div>
        <p className="mt-2 text-xs leading-relaxed text-slate-400">
          월세는 무주택 세대주·총급여 8천만원 이하만. 의료비①은 본인·65세 이상·6세 이하·장애인·중증질환자, ②는 그 밖의 기본공제 가족 몫이며 실손보험으로 돌려받은 금액은 빼세요. 가족 교육비는
          1인당 취학 전·초중고 300만원, 대학생 900만원 안에서 넣으세요.
        </p>
      </Group>

      {/* ── 4대보험 ── */}
      <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
        <label className="flex items-center gap-2 text-slate-600">
          <input type="checkbox" checked={f.insManual} onChange={(e) => toggleInsManual(e.target.checked)} />
          국민연금·건강보험료 직접 입력
        </label>
        {f.insManual ? (
          <div className="mt-3 grid grid-cols-2 items-end gap-3">
            <NumberInput label="국민연금 (연, 원)" value={f.pensionIns} step={10_000} onChange={set("pensionIns")} />
            <NumberInput label="건강·요양·고용 (연, 원)" value={f.healthIns} step={10_000} onChange={set("healthIns")} />
          </div>
        ) : (
          <p className="mt-1 text-xs text-slate-400">
            2026년 요율로 자동 계산: 국민연금 {wonFull(r.pensionIns)}, 건강·장기요양·고용보험 {wonFull(r.healthIns)}
          </p>
        )}
      </div>

      {/* ── 결과 ── */}
      <section
        className={`mt-5 rounded-2xl p-6 ring-1 ${
          refund ? "bg-gradient-to-br from-indigo-50 to-white ring-indigo-100" : "bg-gradient-to-br from-rose-50 to-white ring-rose-100"
        }`}
      >
        <div className="text-sm text-slate-500">{refund ? "예상 환급액" : "예상 추가 납부액"}</div>
        <div className={`mt-1 text-3xl font-extrabold ${refund ? "text-indigo-600" : "text-rose-500"}`}>
          {wonFull(Math.abs(r.refund))}
        </div>
        <div className="mt-1 text-sm text-slate-500">
          소득세 {wonFull(Math.abs(r.refundIncome))} + 지방소득세 {wonFull(Math.abs(r.refundLocal))}
          {f.prepaidMode === "estimate" && " · 기납부세액은 추정값"}
        </div>
      </section>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="결정세액(소득세)" value={wonFull(r.decidedTax)} />
        <Stat label="이미 낸 소득세" value={wonFull(r.prepaid)} />
        <Stat label="적용 방식" value={s.kind === "standard" ? "표준세액공제" : "특별공제"} />
      </div>

      {/* 계산 과정 */}
      <div className="mt-4 overflow-hidden rounded-xl ring-1 ring-slate-100">
        <table className="w-full text-sm">
          <tbody className="divide-y divide-slate-50">
            <Tr k="총급여" v={r.gross} />
            <Tr k="근로소득공제" v={-r.earnedDeduction} />
            <Tr k="근로소득금액" v={r.earnedIncome} strong />
            <Tr k={`인적공제 (${r.input.family}명${r.personal.senior + r.personal.disabled > 0 ? "·추가공제" : ""})`} v={-r.personal.total} />
            <Tr k="국민연금 보험료" v={-r.pensionIns} />
            {s.healthDeduction > 0 && <Tr k="건강·고용보험료" v={-s.healthDeduction} />}
            {r.housing > 0 && <Tr k="주택청약종합저축" v={-r.housing} />}
            <Tr
              k={`신용카드 등 (문턱 ${wonFull(r.card.threshold)})`}
              v={-r.card.deduction}
            />
            <Tr k={`과세표준 (세율 ${Math.round(s.topRate * 100)}% 구간)`} v={s.taxBase} strong />
            <Tr k="산출세액" v={s.computedTax} strong />
            <Tr k="근로소득세액공제" v={-c.earned} />
            {c.child + c.birth > 0 && <Tr k="자녀·출산 세액공제" v={-(c.child + c.birth)} />}
            {c.pension > 0 && <Tr k="연금계좌 세액공제" v={-c.pension} />}
            {special > 0 && <Tr k="보험·의료·교육·기부" v={-special} />}
            {c.standard > 0 && <Tr k="표준세액공제" v={-c.standard} />}
            {c.rent > 0 && <Tr k="월세 세액공제" v={-c.rent} />}
            {c.hometown + c.marriage > 0 && <Tr k="고향사랑·결혼 세액공제" v={-(c.hometown + c.marriage)} />}
            <Tr k="결정세액 (소득세)" v={r.decidedTax} strong />
            <Tr k="지방소득세 (10%)" v={r.localTax} />
            <Tr k="이미 낸 세금 (소득세+지방세)" v={r.prepaid + r.prepaidLocal} />
            <tr className={`font-semibold ${refund ? "bg-indigo-50/50" : "bg-rose-50/50"}`}>
              <td className="px-3 py-2.5 text-slate-700">{refund ? "돌려받을 돈" : "더 낼 돈"}</td>
              <td className={`px-3 py-2.5 text-right tabular-nums whitespace-nowrap ${refund ? "text-indigo-600" : "text-rose-500"}`}>
                {wonFull(Math.abs(r.refund))}
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {r.card.eligible && r.card.extra > 0 && (
        <p className="mt-2 text-xs text-slate-400">
          카드 공제 = 기본 한도 {wonFull(r.card.basicLimit)} 안 {wonFull(r.card.basic)} + 전통시장·대중교통 등 추가{" "}
          {wonFull(r.card.extra)}
        </p>
      )}

      {/* 더 돌려받는 방법 */}
      {hints.length > 0 && (
        <div className="mt-4 rounded-xl bg-amber-50/60 p-4 ring-1 ring-amber-100">
          <div className="text-sm font-semibold text-slate-700">💡 이렇게 하면 달라져요</div>
          <ul className="mt-2 space-y-1.5 text-sm leading-relaxed text-slate-600">
            {hints.map((h) => (
              <li key={h.key}>· {h.text}</li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-slate-400">
            같은 계산식으로 입력값만 바꿔 다시 계산한 세금 효과이며, 금융상품 가입 권유가 아닙니다.
          </p>
        </div>
      )}

      <div className="mt-4">
        <ShareButton
          payload={{
            e: "🧾",
            t: "2026 연말정산 예상",
            v: `${refund ? "환급" : "추가 납부"} ${wonFull(Math.abs(r.refund))}`,
            s: `총급여 ${wonFull(gross)} 기준`,
          }}
        />
      </div>

      <p className="mt-3 text-xs leading-relaxed text-slate-400">
        * 한 회사에서 1년 근무한 근로소득자 기준의 참고용 추정치입니다. 중도 입사·이직 합산, 전세대출·주택담보대출
        이자, 중소기업 취업자 감면, 정치자금기부금, 기부금 한도 등은 반영하지 않았습니다. 실제 금액은 2027년 1월
        국세청 간소화 서비스 자료와 회사 정산 결과로 확인하세요.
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

function ModeButton({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`flex-1 rounded-lg px-3 py-1.5 transition ${
        on ? "bg-indigo-600 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200 hover:ring-indigo-300"
      }`}
    >
      {children}
    </button>
  );
}

function Tr({ k, v, strong }: { k: string; v: number; strong?: boolean }) {
  const minus = v < 0;
  return (
    <tr className={strong ? "bg-slate-50/60" : undefined}>
      <td className={`px-3 py-2 ${strong ? "font-medium text-slate-700" : "text-slate-500"}`}>{k}</td>
      <td
        className={`px-3 py-2 text-right tabular-nums whitespace-nowrap ${
          minus ? "text-rose-500" : strong ? "font-medium text-slate-800" : "text-slate-700"
        }`}
      >
        {minus ? `−${wonFull(-v)}` : wonFull(v)}
      </td>
    </tr>
  );
}
