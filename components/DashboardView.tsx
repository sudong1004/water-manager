"use client";
import type { VisitAct } from "./RecordsTab";
import CallBoard, { type OnCall } from "./CallBoard";
import type { PlanItem } from "../lib/calls";
import { useMemo, useState } from "react";
import type { Customer, Payment, ServiceRecord } from "../lib/types";
import { buildWorkItems, groupWork } from "../lib/worklog";
import { addDays, todayStr, balanceOf, daysLeft, dueDate, dueLabel, dueTone, mdw, monthOf, nextDue, regionOf, thisMonth, timeLabel, visitItems, won } from "../lib/utils";

function Card({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="border-t-[1.5px] border-slate-900 pt-3">
      <div className="mb-2 flex items-center justify-between"><h2 className="text-[15px] font-extrabold tracking-tight text-slate-900">{title}</h2>{action}</div>
      {children}
    </section>
  );
}
const Empty = ({ t }: { t: string }) => <p className="py-3 text-center text-sm text-slate-400">{t}</p>;

const TYPE_ORDER = ["수납", "청구", "필터교체", "방문", "AS", "상담", "민원", "특이사항"];
const PERIODS = [["all", "전체 기간"], ["7", "최근 7일"], ["30", "최근 30일"], ["90", "최근 3개월"]] as const;


function dayLabel(d: string) {
  const t = todayStr();
  if (d === t) return "오늘";
  if (d === addDays(t, -1)) return "어제";
  return d.slice(5).replace("-", "/");
}

/** 같은 고객·같은 날의 기록(필터교체·수납·AS…)은 한 칸으로 묶어서 보여줌 */
function ActivityFeed({ customers, payments, records, open }: { customers: Customer[]; payments: Payment[]; records: ServiceRecord[]; open: (id: string) => void }) {
  const [type, setType] = useState("all");
  const [period, setPeriod] = useState<(typeof PERIODS)[number][0]>("all");
  const [q, setQ] = useState("");
  const [limit, setLimit] = useState(10);

  const all = useMemo(() => buildWorkItems(customers, payments, records), [customers, payments, records]);
  const counts = new Map<string, number>();
  all.forEach((a) => counts.set(a.type, (counts.get(a.type) ?? 0) + 1));
  const types = TYPE_ORDER.filter((t) => counts.has(t));

  const since = period === "all" ? "" : addDays(todayStr(), -Number(period));
  const kw = q.trim().toLowerCase();
  const items = all.filter((a) => {
    if (type !== "all" && a.type !== type) return false;
    if (since && a.date < since) return false;
    if (kw && !(a.name + " " + a.content + " " + a.type + " " + a.filters.join(" ")).toLowerCase().includes(kw)) return false;
    return true;
  });
  const groups = useMemo(() => groupWork(items), [items]);
  const shown = groups.slice(0, limit);
  const byDate = new Map<string, typeof shown>();
  shown.forEach((g) => byDate.set(g.date, [...(byDate.get(g.date) ?? []), g]));
  const reset = () => setLimit(10);
  const chip = (k: string, label: string) => (
    <button key={k} onClick={() => { setType(k); reset(); }}
      className={`shrink-0 rounded-full border px-3 py-1.5 text-[13px] ${type === k ? "border-sky-700 bg-sky-700 font-bold text-white" : "border-slate-200 bg-white text-slate-500"}`}>{label}</button>
  );

  return (
    <Card title="최근 활동" action={<span className="text-xs text-slate-400">{groups.length}곳 · {items.length}건</span>}>
      <div className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {chip("all", `전체 ${all.length}`)}
        {types.map((t) => chip(t, `${t} ${counts.get(t)}`))}
      </div>
      <div className="mb-2 grid grid-cols-[1fr_auto] gap-2">
        <input value={q} onChange={(e) => { setQ(e.target.value); reset(); }} type="search" placeholder="이름 · 내용"
          className="min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-sky-500 focus:outline-none" />
        <select value={period} onChange={(e) => { setPeriod(e.target.value as typeof period); reset(); }}
          className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-sm text-slate-700 focus:border-sky-500 focus:outline-none">
          {PERIODS.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
      </div>
      {shown.length === 0 ? (
        <Empty t={all.length === 0 ? "아직 기록이 없습니다. 고객 상세에서 수납·이력을 기록하거나 필터 교환 완료를 누르면 여기에 쌓입니다." : "조건에 맞는 기록이 없습니다."} />
      ) : (
        <div className="space-y-3">
          {Array.from(byDate.entries()).map(([d, list]) => (
            <div key={d}>
              <div className="mb-1 text-xs font-bold text-slate-500">{dayLabel(d)}{dayLabel(d) !== d.slice(5).replace("-", "/") && <span className="ml-1 font-normal text-slate-400">{d.slice(5).replace("-", "/")}</span>}</div>
              <ul className="divide-y divide-slate-200 border-y border-slate-200">
                {list.map((g) => (
                  <li key={g.key}>
                    <button onClick={() => open(g.customerId)} className="block w-full py-2.5 text-left active:bg-slate-50">
                      <span className="flex items-baseline gap-2"><span className="truncate font-semibold">{g.name}</span><span className="shrink-0 text-xs text-slate-400">No.{g.customerId}</span></span>
                      <span className="mt-1 block space-y-0.5">
                        {g.lines.map((l, i) => (
                          <span key={i} className={`flex items-start gap-1.5 text-sm ${l.tone === "pay" ? "font-semibold text-emerald-700" : l.tone === "bill" ? "font-semibold text-red-600" : "text-slate-600"}`}>
                            <span className="shrink-0">{l.icon}</span><span className="min-w-0 break-words">{l.text}</span>
                          </span>
                        ))}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
      {groups.length > limit && (
        <button onClick={() => setLimit(limit + 10)} className="mt-2 w-full rounded-lg bg-slate-50 py-2.5 text-sm font-medium text-slate-600 active:bg-slate-100">
          더 보기 ({groups.length - limit}곳 남음)
        </button>
      )}
    </Card>
  );
}

export default function DashboardView({
  customers, payments, records, open, go, onVisit, onCall, onMap,
}: {
  customers: Customer[]; payments: Payment[]; records: ServiceRecord[];
  open: (id: string) => void; go: (t: "customers" | "payments" | "activity", f?: string) => void; onVisit: VisitAct; onCall: OnCall; onMap: (ids: string[]) => void;
}) {
  const month = thisMonth();
  const byCust = (id: string) => customers.find((c) => c.id === id);

  const due = customers.map((c) => ({ c, d: nextDue(c) })).filter((x) => x.d) as { c: Customer; d: NonNullable<ReturnType<typeof nextDue>> }[];
  due.sort((a, b) => a.d.left - b.d.left);
  // 달 단위 교환 대상: 교환 예정일이 이번 달까지인 고객. 지난 달 것은 그 달 건수로 남는다. names = 이번 달 말까지 교환 시기가 된 필터
  const curItems: PlanItem[] = due.filter(({ d }) => d.date.slice(0, 7) <= month).map(({ c, d }) => (
    { c, d, im: d.date.slice(0, 7), names: c.filters.filter((f) => { const x = dueDate(f); return x && x <= `${month}-31`; }).map((f) => f.name) }
  ));


  const [foldVisits, setFoldVisits] = useState(false); // 방문 예정 카드: 기본은 전부 펼침, 접기로 숨김
  const visits = visitItems(customers, records); // 날짜 → 메모에 적힌 시간 순
  const visitBy = new Map(visits.map((x) => [x.c.id, x]));

  // 최근 방문: 방문·AS·필터교체 이력, 같은 고객·같은 날은 한 줄
  const recent = useMemo(() => groupWork(buildWorkItems(customers, [], records.filter((r) => ["방문", "AS", "필터교체"].includes(r.type)))).slice(0, 3), [customers, records]);

  const newThisMonth = customers.filter((c) => monthOf(c.regDate) === month).length;



  return (
    <div className="space-y-5 px-4 pt-3">
      {visits.length > 0 && (
        <Card title={`방문 예정 ${visits.length}${visits.some((x) => daysLeft(x.v) < 0) ? ` · 지남 ${visits.filter((x) => daysLeft(x.v) < 0).length}` : ""}`}
          action={<button onClick={() => setFoldVisits((v) => !v)} className="-my-1 flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-bold text-sky-700 active:bg-sky-50">{foldVisits ? "펼치기" : "접기"}<span className="text-base leading-none">{foldVisits ? "▼" : "▲"}</span></button>}>
          <ul>{(foldVisits ? [] : visits).map(({ c, v, r, t }) => {
            const left = daysLeft(v);
            const memo = r.content.replace(/^전화 연락됨\s*·?\s*/, "").trim();
            return (
              <li key={c.id}><button onClick={() => open(c.id)} className={`flex w-full items-center gap-3 border-b border-l-4 border-b-slate-200 py-3 pl-3 text-left active:bg-slate-50 ${left < 0 ? "border-l-red-500" : left === 0 ? "border-l-emerald-600 bg-emerald-50/60" : "border-l-sky-600"}`}>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-[19px] font-extrabold leading-none tracking-tight tabular-nums text-slate-900">{mdw(v).replace(/\(.*/, "")}<span className="ml-1 text-[15px] font-bold text-slate-600">{mdw(v).replace(/^[^(]*/, "")}</span></span>
                    <span className={`rounded px-2 py-0.5 text-[13px] font-bold ${dueTone(left)}`}>{dueLabel(left)}</span>
                    {t != null && <span className="text-[14px] font-bold text-violet-700">{timeLabel(t)}</span>}
                  </div>
                  <div className="mt-1.5 truncate text-base font-bold tracking-tight">{c.name}<span className="ml-1.5 text-[13px] font-normal text-slate-500">{regionOf(c).sigungu} {regionOf(c).dong}</span></div>
                  {memo && <div className="mt-0.5 break-words text-[14px] font-semibold text-slate-800">{memo}</div>}
                </div>
                <span role="button" onClick={(e) => { e.stopPropagation(); if (confirm(`${c.name} ${mdw(v)} 방문 예정을 완료 처리할까요?\n(필터를 교체했다면 '교환 완료'로 기록하면 자동으로 빠집니다)`)) onVisit(c.id, { type: "done" }); }} className="shrink-0 rounded-lg bg-emerald-600 px-3.5 py-2.5 text-sm font-bold text-white active:bg-emerald-700">완료</span>
              </button></li>
            );
          })}</ul>
        </Card>
      )}

      {recent.length > 0 && (
        <Card title="최근 방문" action={<button onClick={() => go("activity")} className="text-xs font-semibold text-sky-700">최근 활동 전체 ›</button>}>
          <ul>{recent.map((g) => (
            <li key={g.key}><button onClick={() => open(g.customerId)} className="flex w-full items-baseline gap-3 border-b border-slate-200 py-2.5 text-left active:bg-slate-50">
              <span className="w-[4.5rem] shrink-0 text-[14px] font-bold tabular-nums text-slate-700">{mdw(g.date)}</span>
              <span className="min-w-0 flex-1"><span className="font-bold tracking-tight">{g.name}</span><span className="ml-2 text-[13px] text-slate-500">{g.text}</span></span>
            </button></li>
          ))}</ul>
        </Card>
      )}

      <div className="grid grid-cols-2 border-y border-b-slate-200 border-t-[1.5px] border-t-slate-900">
        <div className="py-3 pr-3">
          <div className="text-[11.5px] text-slate-500">방문 예정</div>
          <div className="text-[28px] font-extrabold leading-tight tracking-tight text-emerald-700 tabular-nums">{visits.length}<small className="ml-0.5 text-xs font-semibold text-slate-500">명</small></div>
        </div>
        <button onClick={() => go("customers")} className="border-l border-slate-200 py-3 pl-3 text-left active:bg-slate-50">
          <div className="text-[11.5px] text-slate-500">전체 고객 · 이번 달 신규 {newThisMonth}</div>
          <div className="text-[28px] font-extrabold leading-tight tracking-tight tabular-nums">{customers.length}<small className="ml-0.5 text-xs font-semibold text-slate-500">명</small></div>
        </button>
      </div>

      <CallBoard items={curItems} month={month} visitBy={visitBy} open={open} onCall={onCall} onMap={onMap} />
    </div>
  );
}

/** 더보기 메뉴에서 여는 화면들: 최근 활동 · 미수금 · 최근 등록 · 지역별 고객 수 */
export type InsightKind = "activity" | "debt" | "recent" | "regions";
export function InsightView({ kind, customers, payments, records, open, go }: {
  kind: InsightKind; customers: Customer[]; payments: Payment[]; records: ServiceRecord[];
  open: (id: string) => void; go: (t: "payments") => void;
}) {
  const Row = ({ id, name, sub, badge }: { id: string; name: string; sub: string; badge: React.ReactNode }) => (
    <li><button onClick={() => open(id)} className="flex w-full items-center gap-2 py-2.5 text-left active:bg-slate-50">
      <div className="min-w-0 flex-1"><div className="truncate text-base font-bold tracking-tight">{name}</div><div className="truncate text-xs text-slate-500">{sub}</div></div>{badge}
    </button></li>
  );
  if (kind === "activity") return <div className="px-4 pt-4"><ActivityFeed customers={customers} payments={payments} records={records} open={open} /></div>;
  if (kind === "debt") {
    const payBy = new Map<string, Payment[]>();
    payments.forEach((p) => payBy.set(p.customerId, [...(payBy.get(p.customerId) ?? []), p]));
    const debtors = customers.map((c) => ({ c, bal: balanceOf(payBy.get(c.id) ?? []) })).filter((x) => x.bal > 0).sort((a, b) => b.bal - a.bal);
    const total = debtors.reduce((s, x) => s + x.bal, 0);
    return (
      <div className="px-4 pt-4">
        <Card title={`미수금 고객 · 총 ${won(total)}`} action={<button onClick={() => go("payments")} className="text-xs text-sky-700">수납 관리</button>}>
          {debtors.length === 0 ? <Empty t="미수금이 없습니다. (고객 상세 > 수납 탭에서 청구를 기록하면 계산)" /> : (
            <ul className="divide-y divide-slate-200">{debtors.map(({ c, bal }) => (
              <Row key={c.id} id={c.id} name={c.name} sub={`${regionOf(c).sigungu} ${regionOf(c).dong}`} badge={<span className="text-sm font-bold text-red-600">{won(bal)}</span>} />
            ))}</ul>
          )}
        </Card>
      </div>
    );
  }
  if (kind === "recent") {
    const recent = [...customers].sort((a, b) => b.regDate.localeCompare(a.regDate) || Number(b.id) - Number(a.id)).slice(0, 30);
    return (
      <div className="px-4 pt-4">
        <Card title="최근 등록 고객 (30명)">
          <ul className="divide-y divide-slate-200">{recent.map((c) => (
            <Row key={c.id} id={c.id} name={c.name} sub={`등록 ${c.regDate} · No.${c.id}`} badge={<span className="text-xs text-slate-500">{regionOf(c).sigungu}</span>} />
          ))}</ul>
        </Card>
      </div>
    );
  }
  const regionCount = new Map<string, number>();
  customers.forEach((c) => { const r = regionOf(c).sigungu; regionCount.set(r, (regionCount.get(r) ?? 0) + 1); });
  const regions = [...regionCount].sort((a, b) => b[1] - a[1]);
  const maxR = Math.max(1, ...regions.map((r) => r[1]));
  return (
    <div className="px-4 pt-4">
      <Card title="지역별 고객 수">
        <ul className="space-y-1.5">{regions.map(([r, n]) => (
          <li key={r} className="flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 truncate text-slate-600">{r}</span>
            <div className="h-5 flex-1 overflow-hidden rounded bg-slate-100"><div className="h-full rounded bg-sky-500" style={{ width: `${(n / maxR) * 100}%` }} /></div>
            <span className="w-8 text-right font-semibold">{n}</span>
          </li>
        ))}</ul>
      </Card>
    </div>
  );
}
