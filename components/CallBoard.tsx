"use client";
import { Chip, btn } from "./ui";
import { useState } from "react";
import type { CallLog, Customer } from "../lib/types";
import { callKind, callTries, needsCall, type CallKind, type PlanItem } from "../lib/calls";
import { addDays, dueLabel, dueTone, firstPhone, regionOf, timeLabel, todayStr, type VisitItem } from "../lib/utils";

export type OnCall = (c: Customer, status: CallLog["status"], note: string, visit?: string) => Promise<void>;

type Filter = "all" | "todo" | "ok" | "hold";
const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`;
const DOW = "일월화수목금토";
const dow = (d: string) => DOW[new Date(d + "T00:00:00").getDay()];
const PhoneIcon = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.6 10.8a15 15 0 006.6 6.6l2.2-2.2a1 1 0 011-.25 11 11 0 003.5.56 1 1 0 011 1V20a1 1 0 01-1 1A17 17 0 013 4a1 1 0 011-1h3.5a1 1 0 011 1 11 11 0 00.56 3.5 1 1 0 01-.25 1z" /></svg>
);

function Pill({ kind, tries, visit }: { kind: CallKind; tries: number; visit?: string }) {
  const base = "shrink-0 whitespace-nowrap rounded px-1.5 py-0.5 text-[11px] font-bold";
  if (kind === "none") return <span className={`${base} border border-slate-200 text-slate-500`}>미연락</span>;
  if (kind === "miss") return <span className={`${base} bg-amber-100 text-amber-800`}>부재중 {tries}회</span>;
  if (kind === "hold") return <span className={`${base} bg-slate-200 text-slate-600`}>보류</span>;
  return <span className={`${base} bg-emerald-100 text-emerald-700`}>연락됨{visit ? ` · ${md(visit)} 방문` : ""}</span>;
}

/** 이번 달 교환 대상 목록: 전화 걸기 + 결과 기록. 전체 / 전화할 곳 / 연락됨 / 보류로 거른다 */
export default function CallBoard({ items, month, done, visitBy, open, onCall, onMap }: {
  items: PlanItem[]; month: string; done: { c: Customer; date: string; filters: string[] }[]; visitBy: Map<string, VisitItem>; open: (id: string) => void; onCall: OnCall; onMap: (ids: string[]) => void;
}) {
  const [f, setF] = useState<Filter>("all");
  const [w, setW] = useState("all"); // "all" · "YYYY-MM"(그 달 예정인 곳만) · "done"(이번 달 완료 목록)
  const [by, setBy] = useState<"region" | "late">("region");
  const [shut, setShut] = useState<Record<string, boolean>>({});
  const [sheet, setSheet] = useState<Customer | null>(null);

  const kind = (x: PlanItem) => callKind(x.c, month);
  const inW = (x: PlanItem, k: string) => k === "all" || x.im === k;
  const inF = (x: PlanItem, k: Filter) => inW(x, w) && (k === "all" || (k === "todo" ? needsCall(kind(x)) : k === "ok" ? kind(x) === "ok" : kind(x) === "hold"));
  const count = (k: Filter) => items.filter((x) => inF(x, k)).length;
  const monthCounts = [...items.reduce((m, x) => m.set(x.im, (m.get(x.im) ?? 0) + 1), new Map<string, number>())].sort((a, b) => a[0].localeCompare(b[0]));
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
    const late = d.left < 0;
    const callCls = late ? "bg-sky-700 text-white active:bg-sky-800" : "border border-slate-200 bg-white text-slate-800 active:bg-slate-50";
    return (
      <li className={`flex items-center gap-3 border-b border-l-4 border-b-slate-200 py-3 pl-3 ${late ? "border-l-red-500" : "border-l-amber-400"}`}>
        <button onClick={() => open(c.id)} className="min-w-0 flex-1 text-left active:opacity-70">
          <div className="flex items-center gap-2">
            <span className="min-w-0 truncate text-base font-bold tracking-tight">{c.name}</span>
            <Pill kind={k} tries={callTries(c, month)} visit={c.callLog?.month === month ? c.callLog.visit : undefined} />
            {visitBy.has(c.id) && <span className="shrink-0 rounded-full bg-violet-600 px-2 py-0.5 text-[11px] font-bold text-white">예약 {md(visitBy.get(c.id)!.v)}{visitBy.get(c.id)!.t != null ? ` ${timeLabel(visitBy.get(c.id)!.t)}` : ""}</span>}
          </div>
          <div className="mt-0.5 truncate text-[12.5px] tabular-nums text-slate-500">
            {x.names.join(", ")} · {regionOf(c).dong} · <b className="font-semibold text-slate-900">{md(d.date)}</b>
            <span className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-bold ${dueTone(d.left)}`}>{dueLabel(d.left)}</span>
            {c.callLog?.month === month && c.callLog.note ? <span className="ml-1 text-slate-600">· {c.callLog.note}</span> : null}
          </div>
        </button>
        {digits ? (
          <a href={`tel:${digits}`} onClick={() => setSheet(c)} aria-label={`${c.name} 전화`} className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${callCls}`}><PhoneIcon /></a>
        ) : (
          <button onClick={() => setSheet(c)} aria-label={`${c.name} 결과 기록`} className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-slate-200 bg-white text-xs font-semibold text-slate-600 active:bg-slate-50">기록</button>
        )}
      </li>
    );
  };

  // 달 칸: 이름과 숫자를 한 줄에 둬서 낮게. 칸이 많으면 가로로 스크롤
  const cell = "flex min-h-11 flex-auto items-baseline justify-center gap-1 whitespace-nowrap border-l border-slate-200 px-2.5 py-2.5 first:border-l-0";
  const num = (n: number, tone: string) => <b className={`text-[18px] font-extrabold leading-none tracking-tight tabular-nums ${tone}`}>{n}</b>;
  const strip = (k: string, label: string, n: number, tone: string) => (
    <button key={k} onClick={() => setW(k === "all" ? "all" : w === k ? "all" : k)} aria-pressed={w === k}
      className={`${cell} ${w === k ? "bg-sky-50" : ""}`}>
      <span className="text-[12px] text-slate-500">{label}</span>{num(n, tone)}
    </button>
  );
  return (
    <section id="month-plan" className="scroll-mt-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="min-w-0 text-[15px] font-extrabold tracking-tight text-slate-900">교환 대상 <span className="text-[12px] font-semibold text-slate-500">{Number(month.slice(5))}월까지</span></h2>
        {w !== "done" && (
          <div className="flex shrink-0 overflow-hidden rounded-md text-xs font-medium ring-1 ring-slate-200">
            {([["region", "지역별"], ["late", "늦은 순"]] as const).map(([k, l]) => (
              <button key={k} onClick={() => setBy(k)} className={`px-2.5 py-1.5 ${by === k ? "bg-sky-700 font-bold text-white" : "bg-white text-slate-500"}`}>{l}</button>
            ))}
          </div>
        )}
      </div>
      <div className="mt-2 flex overflow-x-auto border-y border-b-slate-200 border-t-[1.5px] border-t-slate-900">
        {strip("all", `${Number(month.slice(5))}월 전체`, items.length, "text-slate-900")}
        {monthCounts.map(([m, n]) => strip(m, `${Number(m.slice(5))}월`, n, m < month ? "text-red-600" : "text-slate-900"))}
        {strip("done", "완료", done.length, "text-emerald-700")}
      </div>
      {w === "done" ? (
        done.length === 0 ? <p className="py-6 text-center text-sm text-slate-400">이번 달에 교환 완료한 고객이 아직 없습니다.</p> : (
          <ul className="mt-1">{done.map(({ c, date, filters }) => (
            <li key={c.id}>
              <button onClick={() => open(c.id)} className="block w-full border-b border-l-4 border-b-slate-200 border-l-emerald-600 py-3 pl-3 text-left active:bg-slate-50">
                <div className="truncate text-base font-bold tracking-tight">{c.name}</div>
                <div className="mt-0.5 truncate text-[12.5px] tabular-nums text-slate-500">
                  {filters.length > 0 && `${filters.join(", ")} · `}{regionOf(c).dong} · <b className="font-semibold text-slate-900">{md(date)}</b> 교환
                </div>
              </button>
            </li>
          ))}</ul>
        )
      ) : (
        <>
        <div className="-mx-1 mt-3 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {chips.map(([k, l]) => (
            <Chip key={k} on={f === k} onClick={() => setF(k)}>{l} {count(k)}</Chip>
          ))}
        </div>
        {by === "region" && shown.length > 0 && order.length > 1 && (
          <div className="mt-2 flex justify-end gap-3 text-xs font-semibold text-sky-700">
            <button onClick={() => setShut({})}>모두 펼치기</button>
            <button onClick={() => setShut(Object.fromEntries(order.map((g) => [g, true])))}>모두 접기</button>
          </div>
        )}
        {f === "ok" && shown.length > 0 && (
          <button onClick={() => onMap(shown.map((x) => x.c.id))} className={btn("outline", "mt-2 w-full")}>연락된 {shown.length}곳 지도로 보기</button>
        )}
        {shown.length === 0 ? (
          <p className="py-6 text-center text-sm text-slate-400">{f === "todo" ? "전화할 곳이 없습니다. 👍" : "해당하는 고객이 없습니다."}</p>
        ) : (
          <div className="mt-1">
            {order.map((g) => {
              const rows = groups.get(g)!;
              const isShut = !!shut[g];
              return (
                <div key={g}>
                  {by === "region" && (
                    <button onClick={() => setShut({ ...shut, [g]: !isShut })} className="mt-3 flex w-full items-center justify-between gap-2 border-l-4 border-sky-700 bg-sky-100 px-3 py-2.5 text-left active:opacity-70">
                      <span className="text-[15px] font-extrabold text-sky-900">{g}</span>
                      <span className="flex items-center gap-2 text-xs text-slate-500">
                        {rows.some((x) => needsCall(kind(x))) && <span className="rounded-full bg-white px-2 py-0.5 font-bold text-sky-800">전화할 곳 {rows.filter((x) => needsCall(kind(x))).length}</span>}
                        {rows.length}곳
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" className={isShut ? "-rotate-90" : ""} aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
                      </span>
                    </button>
                  )}
                  {!isShut && <ul>{rows.map((x) => <Row key={x.c.id} x={x} />)}</ul>}
                </div>
              );
            })}
          </div>
        )}
        </>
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
      <div className="mx-auto w-full max-w-md space-y-3 rounded-t-[18px] bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="mx-auto h-1 w-10 rounded-full bg-slate-200" />
        <div>
          <h3 className="text-base font-bold">{c.name}</h3>
          <p className="text-xs text-slate-500">{firstPhone(c) || "전화번호 없음"} · {regionOf(c).sigungu} {regionOf(c).dong}</p>
        </div>
        <div className="border-t-[1.5px] border-slate-900 pt-3">
          <p className="text-[13px] font-bold">연락됨 · 방문일 정하기</p>
          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            {days.map((d, i) => (
              <Chip key={d} on={visit === d} onClick={() => setVisit(d)}>{i === 0 ? "내일" : `${md(d)}(${dow(d)})`}{i === 0 ? ` ${md(d)}` : ""}</Chip>
            ))}
            <input type="date" value={visit} min={today} onChange={(e) => e.target.value && setVisit(e.target.value)} className="rounded-lg border border-slate-300 px-2 py-1.5 text-sm" aria-label="방문일 직접 선택" />
          </div>
          <button disabled={busy} onClick={() => run("연락됨")} className={btn("primary", "mt-2 w-full")}>{md(visit)}({dow(visit)}) 방문 예정으로 저장</button>
        </div>
        <div className="grid grid-cols-2 gap-2">
          <button disabled={busy} onClick={() => run("부재중")} className={btn("secondary", "flex-col")}>부재중<span className="block text-xs font-normal text-slate-500">{tries + 1}회째 · 전화할 곳에 남김</span></button>
          <button disabled={busy} onClick={() => run("보류")} className={btn("secondary", "flex-col")}>보류<span className="block text-xs font-normal text-slate-500">이번 달은 건너뜀</span></button>
        </div>
        <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="메모 (예: 오후만 가능)" maxLength={60} className={btn("secondary", "w-full")} />
        <button onClick={onClose} className="w-full py-2 text-sm text-slate-500">닫기 (기록하지 않음)</button>
      </div>
    </div>
  );
}
