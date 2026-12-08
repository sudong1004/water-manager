"use client";
import { useState } from "react";
import type { CallLog, Customer } from "../lib/types";
import { callKind, callTries, needsCall, type CallKind, type PlanItem } from "../lib/calls";
import { addDays, dueLabel, dueTone, firstPhone, regionOf, todayStr } from "../lib/utils";

export type OnCall = (c: Customer, status: CallLog["status"], note: string, visit?: string) => Promise<void>;

type Filter = "all" | "todo" | "ok" | "hold";
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const DOW = "일월화수목금토";
const dow = (d: string) => DOW[new Date(d + "T00:00:00").getDay()];
const PhoneIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.5.56 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11 11 0 00.56 3.5 1 1 0 01-.25 1z" /></svg>
);
const dot = (left: number) => (left < 0 ? "bg-red-500" : "bg-amber-400");

function Pill({ kind, tries, visit }: { kind: CallKind; tries: number; visit?: string }) {
  if (kind === "none") return <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-500">미연락</span>;
  if (kind === "miss") return <span className="shrink-0 whitespace-nowrap rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">부재중 {tries}회</span>;
  if (kind === "hold") return <span className="shrink-0 whitespace-nowrap rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-600">보류</span>;
  return <span className="shrink-0 whitespace-nowrap rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-700">연락됨{visit ? ` · ${md(visit)} 방문` : ""}</span>;
}

/** 이번 달 교환 대상 목록: 전화 걸기 + 결과 기록. 전체 / 전화할 곳 / 연락됨 / 보류로 거른다 */
export default function CallBoard({ items, month, open, onCall, onMap }: {
  items: PlanItem[]; month: string; open: (id: string) => void; onCall: OnCall; onMap: (ids: string[]) => void;
}) {
  const [f, setF] = useState<Filter>("all");
  const [w, setW] = useState<"all" | "late" | "month">("all"); // 지연만 / 이번 달 예정만
  const [by, setBy] = useState<"region" | "late">("region");
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState<Customer | null>(null);

  const kind = (x: PlanItem) => callKind(x.c, month);
  const inW = (x: PlanItem, k: typeof w) => k === "all" || (k === "late" ? x.d.left < 0 : x.d.left >= 0);
  const inF = (x: PlanItem, k: Filter) => inW(x, w) && (k === "all" || (k === "todo" ? needsCall(kind(x)) : k === "ok" ? kind(x) === "ok" : kind(x) === "hold"));
  const count = (k: Filter) => items.filter((x) => inF(x, k)).length;
  const overdue = items.filter((x) => x.d.left < 0).length;
  const upcoming = items.length - overdue;
  const shown = items.filter((x) => inF(x, f));
  // 같은 조건이면 미연락이 부재중보다 위, 그다음 교환일 순
  const rank = (x: PlanItem) => (kind(x) === "none" ? 0 : 1);
  const sorted = [...shown].sort((a, b) => rank(a) - rank(b) || a.d.date.localeCompare(b.d.date) || a.c.name.localeCompare(b.c.name));
  const groups = new Map<string, PlanItem[]>();
  sorted.forEach((x) => { const k = by === "region" ? regionOf(x.c).sigungu : "전체"; groups.set(k, [...(groups.get(k) ?? []), x]); });
  const order = [...groups.keys()].sort((a, b) => a.localeCompare(b, "ko"));
  const chips: [Filter, string][] = [["all", "전체"], ["todo", "전화할 곳"], ["ok", "연락됨"], ["hold", "보류"]];

  const Row = ({ x }: { x: PlanItem }) => {
    const { c, d } = x;
    const k = kind(x);
    const phone = firstPhone(c);
    const digits = phone.replace(/[^\d+]/g, "");
    return (
      <li className="flex items-center gap-2 px-3 py-2.5">
        <i className={`h-2 w-2 shrink-0 rounded-full ${dot(d.left)}`} />
        <button onClick={() => open(c.id)} className="min-w-0 flex-1 text-left active:opacity-70">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 truncate text-[15px] font-semibold">{c.name}</span>
            <Pill kind={k} tries={callTries(c, month)} visit={c.callLog?.month === month ? c.callLog.visit : undefined} />
          </div>
          <div className="truncate text-xs text-slate-500">
            {x.names.join(", ")} · {regionOf(c).dong} · {md(d.date)}
            <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold ${dueTone(d.left)}`}>{dueLabel(d.left)}</span>
            {c.callLog?.month === month && c.callLog.note ? <span className="ml-1 text-slate-600">· {c.callLog.note}</span> : null}
          </div>
        </button>
        {digits ? (
          <a href={`tel:${digits}`} onClick={() => setSheet(c)} aria-label={`${c.name} 전화`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-sky-700 text-lg text-white active:bg-sky-800"><PhoneIcon /></a>
        ) : (
          <button onClick={() => setSheet(c)} aria-label={`${c.name} 결과 기록`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-slate-200 text-xs font-semibold text-slate-600">기록</button>
        )}
      </li>
    );
  };

  return (
    <section id="month-plan" className="scroll-mt-4 rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-bold text-slate-900">{Number(month.slice(5))}월 교환 대상</h2>
        <div className="flex shrink-0 overflow-hidden rounded-lg text-xs font-medium ring-1 ring-slate-200">
          {([["region", "지역별"], ["late", "늦은 순"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => setBy(k)} className={`px-2.5 py-1.5 ${by === k ? "bg-sky-700 text-white" : "bg-white text-slate-600"}`}>{l}</button>
          ))}
        </div>
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2">
        <button onClick={() => setW("all")} className={`rounded-xl p-2.5 text-left ring-1 ${w === "all" ? "bg-slate-100 ring-2 ring-slate-500" : "bg-slate-50 ring-slate-200"}`}>
          <div className="text-xs text-slate-500">전체 대상</div><div className="text-xl font-bold text-slate-900">{items.length}<span className="text-sm font-medium text-slate-500">명</span></div>
        </button>
        <button onClick={() => setW(w === "late" ? "all" : "late")} className={`rounded-xl p-2.5 text-left ring-1 ${w === "late" ? "bg-red-100 ring-2 ring-red-500" : "bg-red-50 ring-red-200"}`}>
          <div className="text-xs font-medium text-red-700">지연</div><div className="text-xl font-bold text-red-600">{overdue}<span className="text-sm font-medium">명</span></div>
        </button>
        <button onClick={() => setW(w === "month" ? "all" : "month")} className={`rounded-xl p-2.5 text-left ring-1 ${w === "month" ? "bg-amber-100 ring-2 ring-amber-500" : "bg-amber-50 ring-amber-200"}`}>
          <div className="text-xs font-medium text-amber-800">{Number(month.slice(5))}월 예정</div><div className="text-xl font-bold text-amber-700">{upcoming}<span className="text-sm font-medium">명</span></div>
        </button>
      </div>
      <div className="-mx-1 mt-2 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {chips.map(([k, l]) => (
          <button key={k} onClick={() => setF(k)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-medium ${f === k ? "bg-sky-700 text-white" : "bg-slate-100 text-slate-600"}`}>{l} {count(k)}</button>
        ))}
      </div>
      {by === "region" && shown.length > 0 && order.length > 1 && (
        <div className="mt-2 flex justify-end gap-3 text-xs font-semibold text-sky-700">
          <button onClick={() => setShut({})}>모두 펼치기</button>
          <button onClick={() => setShut(Object.fromEntries(order.map((g) => [g, true])))}>모두 접기</button>
        </div>
      )}
      {f === "ok" && shown.length > 0 && (
        <button onClick={() => onMap(shown.map((x) => x.c.id))} className="mt-2 w-full rounded-xl border border-sky-600 bg-white py-2.5 text-sm font-bold text-sky-700 active:bg-sky-50">🗺 연락된 {shown.length}곳 지도로 보기</button>
      )}
      {shown.length === 0 ? (
        <p className="py-6 text-center text-sm text-slate-400">{f === "todo" ? "전화할 곳이 없습니다. 👍" : "해당하는 고객이 없습니다."}</p>
      ) : (
        <div className="mt-2 divide-y divide-slate-100 rounded-lg ring-1 ring-slate-100">
          {order.map((g) => {
            const rows = groups.get(g)!;
            const isShut = !!shut[g];
            return (
              <div key={g}>
                {by === "region" && (
                  <button onClick={() => setShut({ ...shut, [g]: !isShut })} className="flex w-full items-center justify-between gap-2 bg-slate-50 px-3 py-2 text-left active:bg-slate-100">
                    <span className="text-sm font-semibold text-slate-700">{g}</span>
                    <span className="flex items-center gap-2 text-xs text-slate-500">
                      {rows.some((x) => needsCall(kind(x))) && <span className="rounded-full bg-sky-100 px-2 py-0.5 font-semibold text-sky-800">전화할 곳 {rows.filter((x) => needsCall(kind(x))).length}</span>}
                      {rows.length}곳
                      <span className="grid h-7 w-7 place-items-center rounded-full bg-white text-slate-600 ring-1 ring-slate-300">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" className={isShut ? "-rotate-90" : ""} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                      </span>
                    </span>
                  </button>
                )}
                {!isShut && <ul className="divide-y divide-slate-50">{rows.map((x) => <Row key={x.c.id} x={x} />)}</ul>}
              </div>
            );
          })}
        </div>
      )}
      {sheet && <ResultSheet c={sheet} month={month} onClose={() => setSheet(null)} onSave={onCall} />}
    </section>
  );
}

/** 통화 후 결과 입력: 연락됨(방문일) / 부재중 / 보류 + 메모 한 줄 */
function ResultSheet({ c, month, onClose, onSave }: { c: Customer; month: string; onClose: () => void; onSave: OnCall }) {
  const today = todayStr();
  const days = [1, 2, 3].map((n) => addDays(today, n));
  const [visit, setVisit] = useState(days[0]);
  const [note, setNote] = useState(c.callLog?.month === month ? c.callLog.note : "");
  const [busy, setBusy] = useState(false);
  const run = async (status: CallLog["status"]) => {
    setBusy(true);
    try { await onSave(c, status, note, status === "연락됨" ? visit : undefined); onClose(); } finally { setBusy(false); }
  };
  const tries = callTries(c, month);
  return (
    <div className="fixed inset-0 z-40 flex items-end bg-slate-900/40" onClick={onClose}>
      <div className="mx-auto w-full max-w-md space-y-3 rounded-t-2xl bg-white px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
        <div>
          <h3 className="text-base font-bold">{c.name}</h3>
          <p className="text-xs text-slate-500">{firstPhone(c) || "전화번호 없음"} · {regionOf(c).sigungu} {regionOf(c).dong}</p>
        </div>
        <div className="rounded-xl border border-slate-200 p-3">
          <p className="text-sm font-bold">연락됨 · 방문일 정하기</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {days.map((d, i) => (
              <button key={d} onClick={() => setVisit(d)} className={`rounded-full px-3 py-1.5 text-sm ${visit === d ? "bg-sky-100 font-bold text-sky-800 ring-1 ring-sky-400" : "bg-slate-100 text-slate-700"}`}>{i === 0 ? "내일" : `${md(d)}(${dow(d)})`}{i === 0 ? ` ${md(d)}` : ""}</button>
            ))}
            <input type="date" value={visit} min={today} onChange={(e) => e.target.value && setVisit(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="방문일 직접 선택" />
          </div>
          <button disabled={busy} onClick={() => run("연락됨")} className="mt-2 w-full rounded-xl bg-sky-700 py-3 font-semibold text-white active:bg-sky-800 disabled:opacity-50">{md(visit)}({dow(visit)}) 방문 예정으로 저장</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button disabled={busy} onClick={() => run("부재중")} className="rounded-xl border border-slate-300 py-3 text-sm font-semibold active:bg-slate-50 disabled:opacity-50">부재중<span className="block text-xs font-normal text-slate-500">{tries + 1}회째 · 전화할 곳에 남김</span></button>
          <button disabled={busy} onClick={() => run("보류")} className="rounded-xl border border-slate-300 py-3 text-sm font-semibold active:bg-slate-50 disabled:opacity-50">보류<span className="block text-xs font-normal text-slate-500">이번 달은 건너뜀</span></button>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="메모 (예: 오후만 가능)" maxLength={60} className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm" />
        <button onClick={onClose} className="w-full py-2 text-sm text-slate-500">닫기 (기록하지 않음)</button>
      </div>
    </div>
  );
}
