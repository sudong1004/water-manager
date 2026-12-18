"use client";
import { Chevron } from "./ui";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { CallLog, Customer, Payment, ServiceRecord } from "../lib/types";
import { balanceOf, emptyCustomer, pendingVisitRecord, thisMonth, todayStr } from "../lib/utils";
import { nextCallLog } from "../lib/calls";
import { api } from "../lib/api";
import { USE_SUPABASE } from "../lib/supabase/env";
import { browserClient } from "../lib/supabase/client";
import CustomerForm from "./CustomerForm";
import CustomerDetail from "./CustomerDetail";
import DashboardView, { InsightView } from "./DashboardView";
import CustomersView from "./CustomersView";
import PaymentsView from "./PaymentsView";
import ImportView from "./ImportView";
import MapView from "./MapView";
import CalendarView from "./CalendarView";
import CheckView from "./CheckView";
import TrashView from "./TrashView";
import MoreView from "./MoreView";

type Tab = "home" | "customers" | "map" | "calendar" | "more" | "payments" | "import" | "check" | "trash" | "activity" | "debt" | "recent" | "regions";
const MORE_PAGES: Tab[] = ["more", "payments", "import", "check", "trash", "activity", "debt", "recent", "regions"]; // 더보기 아래 화면들
const PAGE_TITLE: Partial<Record<Tab, string>> = { payments: "수납", import: "엑셀 가져오기", check: "점검 · 백업", trash: "휴지통", activity: "최근 활동", debt: "미수금 고객", recent: "최근 등록 고객", regions: "지역별 고객 수" };
type Mode = { type: "view"; id: string } | { type: "edit"; id: string } | { type: "new" } | null;

const SV = (d: React.ReactNode) => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d}</svg>;
const NAV_ICON: Record<string, React.ReactNode> = {
  home: SV(<path d="M4 11l8-7 8 7v9a1 1 0 01-1 1h-4v-6H9v6H5a1 1 0 01-1-1z" />),
  customers: SV(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c.6-3.6 3.2-5.5 6.5-5.5s5.9 1.9 6.5 5.5M16 5a3.5 3.5 0 010 6.5M18 14.8c2 .7 3.2 2.4 3.5 5.2" /></>),
  map: SV(<><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0113 0c0 5.4-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></>),
  calendar: SV(<><rect x="3.5" y="5" width="17" height="15.5" rx="2" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>),
  more: <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>,
};
const REFRESH_ICON = <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 11a8 8 0 10-2.3 5.7M20 5v6h-6" /></svg>;

const TABS: { k: Tab; icon: string; label: string }[] = [
  { k: "home", icon: "🏠", label: "홈" },
  { k: "customers", icon: "👥", label: "고객" },
  { k: "map", icon: "🗺", label: "지도" },
  { k: "calendar", icon: "📅", label: "달력" },
  { k: "more", icon: "⋯", label: "더보기" },
];

export default function CustomerApp() {
  const [customers, setCustomers] = useState<Customer[] | null>(null);
  const [trash, setTrash] = useState<Customer[]>([]);
  const customersRef = useRef(customers);
  customersRef.current = customers;
  const [payments, setPayments] = useState<Payment[]>([]);
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [tab, setTab] = useState<Tab>("home");
  const [seg, setSeg] = useState<"all">("all");
  const [mapOnly, setMapOnly] = useState<string[] | null>(null);
  const [segKey, setSegKey] = useState(0);
  const [mode, setMode] = useState<Mode>(null);
  const [toast, setToastRaw] = useState("");
  const [undo, setUndo] = useState<(() => Promise<void>) | null>(null);
  const setToast = useCallback((m: string) => { setUndo(null); setToastRaw(m); }, []); // 새 알림이 뜨면 이전 되돌리기는 사라짐
  const [email, setEmail] = useState("");
  useEffect(() => {
    if (USE_SUPABASE) browserClient().auth.getUser().then(({ data }) => setEmail(data.user?.email ?? ""));
  }, []);
  async function logout() {
    await browserClient().auth.signOut();
    window.location.href = "/login";
  }

  const [loadErr, setLoadErr] = useState("");
  const load = useCallback(async () => {
    const [c, p, r]: [Customer[], Payment[], ServiceRecord[]] = await Promise.all([api("/api/customers"), api("/api/payments"), api("/api/records")]);
    // 휴지통 고객은 목록에서 빼고, 그 고객의 수납·이력도 합계/달력에서 제외(복구하면 다시 나타남)
    const active = c.filter((x) => !x.deletedAt);
    const ids = new Set(active.map((x) => x.id));
    setCustomers(active); setTrash(c.filter((x) => x.deletedAt));
    setPayments(p.filter((x) => ids.has(x.customerId))); setRecords(r.filter((x) => ids.has(x.customerId))); setLoadErr("");
  }, []);
  const [refreshing, setRefreshing] = useState(false);
  async function refresh() {
    setRefreshing(true);
    try { await load(); setToast("최신 데이터로 불러왔습니다."); } catch (e) { setToast((e as Error).message); } finally { setRefreshing(false); }
  }
  const firstLoad = useCallback(() => { setLoadErr(""); load().catch((e) => setLoadErr(e.message)); }, [load]);
  useEffect(() => { firstLoad(); }, [firstLoad]);
  // 앱으로 돌아오면(다른 기기에서 바꾼 내용 반영) 조용히 다시 불러옴
  useEffect(() => {
    let last = Date.now();
    const onVisible = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < 30_000) return;
      last = Date.now();
      load().catch(() => {});
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [load]);
  useEffect(() => { if (toast) { const t = setTimeout(() => { setToast(""); setUndo(null); }, undo ? 8000 : 2500); return () => clearTimeout(t); } }, [toast, undo]);
  useEffect(() => {
    document.body.style.overflow = mode ? "hidden" : "";
    return () => { document.body.style.overflow = ""; };
  }, [mode]);

  const list = customers ?? [];
  const balances = useMemo(() => {
    const by = new Map<string, Payment[]>();
    payments.forEach((p) => by.set(p.customerId, [...(by.get(p.customerId) ?? []), p]));
    return new Map(list.map((c) => [c.id, balanceOf(by.get(c.id) ?? [])]));
  }, [list, payments]);

  const current = mode && mode.type !== "new" ? list.find((c) => c.id === mode.id) : undefined;
  const open = (id: string) => setMode({ type: "view", id });

  async function save(c: Customer) {
    if (mode?.type === "new") {
      const created: Customer = await api("/api/customers", { method: "POST", body: JSON.stringify(c) });
      // 전체 재조회 없이 서버가 돌려준 고객만 목록 맨 앞에 넣는다 (목록은 최근 등록순)
      setCustomers((l) => [created, ...(l ?? [])]);
      setToast("신규 고객이 등록되었습니다."); setMode({ type: "view", id: created.id });
    } else if (mode?.type === "edit") {
      const updated: Customer = await api(`/api/customers/${encodeURIComponent(mode.id)}`, { method: "PUT", body: JSON.stringify(c) });
      const oldId = mode.id;
      setCustomers((l) => (l ?? []).map((x) => (x.id === oldId ? updated : x)));
      // 관리번호를 바꾸면 서버가 수납·이력도 새 번호로 옮긴다. 화면도 같이 옮긴다.
      if (updated.id !== oldId) {
        setPayments((l) => l.map((x) => (x.customerId === oldId ? { ...x, customerId: updated.id } : x)));
        setRecords((l) => l.map((x) => (x.customerId === oldId ? { ...x, customerId: updated.id } : x)));
      }
      setToast("저장되었습니다."); setMode({ type: "view", id: updated.id });
    }
  }
  /** 필터 교환 완료: 선택한 날짜로 교환일 갱신 + 방문 이력(필터교체) 기록 (필터 정보 연결) */
  async function replaceFilters(c: Customer, idx: number[], date: string) {
    const names = idx.filter((i) => c.filters[i]).map((i) => c.filters[i].name);
    try {
      const { customer, record }: { customer: Customer; record: ServiceRecord } =
        await api(`/api/customers/${encodeURIComponent(c.id)}/replace`, { method: "POST", body: JSON.stringify({ names, date }) });
      // 전체 재조회 없이 화면 상태만 바로 갱신
      setCustomers((l) => (l ?? []).map((x) => (x.id === customer.id ? customer : x)));
      setRecords((l) => [record, ...l]);
      setToast(`${record.filters?.map((f) => f.name).join(", ")} 교환 완료 (${date.slice(5)})`);
      setUndo(() => async () => {
        const names = new Set(record.filters?.map((f) => f.name));
        const latest = customersRef.current?.find((x) => x.id === c.id) ?? customer; // 그사이 바뀐 최신 상태 기준으로 되돌림
        const restored = latest.filters.map((f) => {
          const was = c.filters.find((x) => x.name === f.name);
          return names.has(f.name) && was ? { ...f, lastChange: was.lastChange, nextDate: was.nextDate } : f;
        });
        await api(`/api/records/${record.id}`, { method: "DELETE" });
        const back: Customer = await api(`/api/customers/${encodeURIComponent(c.id)}`, { method: "PUT", body: JSON.stringify({ ...latest, filters: restored }) });
        setRecords((l) => l.filter((x) => x.id !== record.id));
        setCustomers((l) => (l ?? []).map((x) => (x.id === back.id ? back : x)));
        setUndo(null); setToast("교환 완료를 취소했습니다.");
      });
    } catch (e) {
      load().catch(() => {}); // 서버 상태와 다시 맞춤
      throw e; // 교환 입력창에서 오류를 바로 보여 주도록 다시 던짐
    }
  }
  /** 이력(필터교체)이 바뀌면 필터의 최근 교환일을 이력 기준으로 다시 맞춤 (화면 상태로 계산, 재조회 없음) */
  async function syncFilters(customerId: string, rs: ServiceRecord[], old?: ServiceRecord, saved?: ServiceRecord) {
    const c = list.find((x) => x.id === customerId);
    if (!c) return;
    const mine = rs.filter((r) => r.customerId === customerId && r.type === "필터교체");
    const namesOf = (r?: ServiceRecord) =>
      !r || r.type !== "필터교체" ? [] : r.filters?.length ? r.filters.map((f) => f.name) : c.filters.filter((f) => r.content?.includes(f.name)).map((f) => f.name);
    const affected = new Set([...namesOf(old), ...namesOf(saved)]);
    let changed = false;
    const filters = c.filters.map((f) => {
      if (!affected.has(f.name)) return f;
      const dates = mine.filter((r) => namesOf(r).includes(f.name)).map((r) => r.date);
      const prev = old?.filters?.find((x) => x.name === f.name)?.prev;
      const last = dates.length ? dates.sort().at(-1)! : prev ?? f.lastChange;
      if (last === f.lastChange) return f;
      changed = true;
      return { ...f, lastChange: last, nextDate: undefined };
    });
    if (!changed) return;
    try {
      const next: Customer = await api(`/api/customers/${encodeURIComponent(c.id)}`, { method: "PUT", body: JSON.stringify({ ...c, filters }) });
      setCustomers((l) => (l ?? []).map((x) => (x.id === c.id ? next : x)));
      setToast("이력 기준으로 필터 교환일도 함께 수정했습니다.");
    } catch (e) { setToast(`이력은 저장됐지만 필터 교환일 수정에 실패했습니다: ${(e as Error).message}`); }
  }
  async function recordSaved(saved: ServiceRecord, old?: ServiceRecord) {
    const rs = records.some((r) => r.id === saved.id) ? records.map((r) => (r.id === saved.id ? saved : r)) : [saved, ...records];
    setRecords(rs);
    await syncFilters(saved.customerId, rs, old, saved);
    // 새 특이사항 이력은 고객 메모(메모사항)에도 함께 남긴다
    const cust = list.find((x) => x.id === saved.customerId);
    if (!old && saved.type === "특이사항" && saved.content?.trim() && cust) {
      await addMemo(cust, saved.content, saved.date).catch((e) => setToast(`이력은 저장됐지만 메모에 추가하지 못했습니다: ${(e as Error).message}`));
    }
  }
  async function recordRemoved(old: ServiceRecord) {
    const rs = records.filter((r) => r.id !== old.id);
    setRecords(rs);
    await syncFilters(old.customerId, rs, old);
  }
  /** 방문 예정 처리: 완료 처리 / 취소 (이력은 만들지 않음 — 교체했다면 필터교체 이력이 남는다) */
  const [visitBusy, setVisitBusy] = useState(false);
  async function visitAction(customerId: string, act: { type: "done" } | { type: "cancel" }) {
    const src = pendingVisitRecord(records.filter((r) => r.customerId === customerId));
    if (!src || visitBusy) return;
    setVisitBusy(true);
    try {
      const upd: ServiceRecord = await api(`/api/records/${src.id}`, { method: "PUT", body: JSON.stringify(
{ ...src, visitClosed: true }) });
      setRecords((l) => l.map((x) => (x.id === upd.id ? upd : x)));
      setToast(act.type === "done" ? "방문 예정을 완료 처리했습니다." : "방문 예정을 취소했습니다.");
    } catch (e) { setToast((e as Error).message); await load().catch(() => {}); } finally { setVisitBusy(false); }
  }
  /** 전화 결과 기록: 이번 달 연락 상태를 고객에 저장하고, 연락됨이면 방문 예정(방문예약 이력)도 함께 등록 */
  async function saveCall(c: Customer, status: CallLog["status"], note: string, visit?: string) {
    const today = todayStr();
    try {
      const next: Customer = await api(`/api/customers/${encodeURIComponent(c.id)}`, { method: "PUT", body: JSON.stringify({ ...c, callLog: nextCallLog(c, thisMonth(), status, note, today, visit) }) });
      setCustomers((l) => (l ?? []).map((x) => (x.id === next.id ? next : x)));
      if (status === "연락됨" && visit) {
        const rec: ServiceRecord = await api("/api/records", { method: "POST", body: JSON.stringify({ customerId: c.id, date: today, type: "방문예약", content: note.trim() ? `전화 연락됨 · ${note.trim()}` : "전화 연락됨", nextVisit: visit }) });
        setRecords((l) => [rec, ...l]);
      }
      setToast(status === "연락됨" ? `${c.name} 연락됨 · ${visit?.slice(5).replace("-", "/")} 방문 예정` : status === "부재중" ? `${c.name} 부재중으로 기록` : `${c.name} 보류`);
    } catch (e) { setToast((e as Error).message); await load().catch(() => {}); throw e; }
  }
  /** 특이사항 메모: 메모사항 맨 아래에 "[MM-DD] 내용" 한 줄 추가 */
  async function addMemo(c: Customer, text: string, date = todayStr()) {
    const line = `[${date.slice(5)}] ${text.trim()}`;
    const memo = c.memo?.trim() ? `${c.memo.trimEnd()}\n${line}` : line;
    const next: Customer = await api(`/api/customers/${encodeURIComponent(c.id)}`, { method: "PUT", body: JSON.stringify({ ...c, memo }) });
    setCustomers((l) => (l ?? []).map((x) => (x.id === next.id ? next : x)));
    setToast("메모에 추가했습니다.");
  }
  async function remove(c: Customer) {
    await api(`/api/customers/${encodeURIComponent(c.id)}`, { method: "DELETE" });
    // 휴지통으로 옮긴 고객과 그 수납·이력을 화면에서 바로 뺀다 (되돌리기·복구 때는 다시 불러온다)
    setMode(null);
    setCustomers((l) => (l ?? []).filter((x) => x.id !== c.id));
    setTrash((l) => [{ ...c, deletedAt: new Date().toISOString() }, ...l]);
    setPayments((l) => l.filter((x) => x.customerId !== c.id));
    setRecords((l) => l.filter((x) => x.customerId !== c.id));
    setToast(`"${c.name}" 고객을 휴지통으로 이동했습니다.`);
    setUndo(() => async () => { await api(`/api/customers/${encodeURIComponent(c.id)}/restore`, { method: "POST" }); await load(); setUndo(null); setToast("삭제를 취소했습니다."); });
  }
  async function restoreCustomer(c: Customer) {
    await api(`/api/customers/${encodeURIComponent(c.id)}/restore`, { method: "POST" });
    await load(); setToast(`"${c.name}" 고객을 복구했습니다.`);
  }
  async function purgeCustomer(c: Customer) {
    await api(`/api/customers/${encodeURIComponent(c.id)}?permanent=1`, { method: "DELETE" });
    setTrash((l) => l.filter((x) => x.id !== c.id)); setToast(`"${c.name}" 고객을 영구 삭제했습니다.`);
  }
  function go(t: "customers" | "payments" | "activity", f?: string) {
    if (t === "customers") { setSeg("all"); setSegKey((k) => k + 1); }
    setTab(t);
  }

  return (
    <div className="mx-auto min-h-dvh max-w-6xl pb-24 sm:pb-10">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
        <div className="flex items-center justify-between gap-2 px-4 py-3">
          <h1 className="min-w-0 truncate text-[15px] font-extrabold tracking-tight text-slate-900 sm:text-lg">정수기 고객관리</h1>
          <nav className="hidden gap-1 sm:flex">
            {TABS.map((t) => (
              <button key={t.k} onClick={() => { if (t.k === "map") setMapOnly(null); setTab(t.k); }} className={`rounded-lg px-4 py-2 text-sm font-semibold ${(MORE_PAGES.includes(tab) ? "more" : tab) === t.k ? "bg-sky-700 text-white" : "text-slate-600 hover:bg-slate-100"}`}>{t.icon} {t.label}</button>
            ))}
          </nav>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <button onClick={refresh} disabled={refreshing} title="새로고침" aria-label="새로고침" className="grid h-9 w-9 place-items-center rounded-[10px] border border-slate-200 bg-white text-slate-800 active:bg-slate-50 disabled:opacity-50"><span className={refreshing ? "inline-block animate-spin" : ""}>{REFRESH_ICON}</span></button>
            {USE_SUPABASE && (
              <button onClick={logout} title={email} className="h-9 whitespace-nowrap rounded-[10px] border border-slate-200 bg-white px-2.5 text-sm font-medium text-slate-600 active:bg-slate-50">로그아웃</button>
            )}
          </div>
        </div>
      </header>

      {customers === null ? (
        loadErr ? (
          <div className="flex flex-col items-center gap-3 py-24 text-center">
            <p className="px-6 text-sm text-red-600">{loadErr}</p>
            <button onClick={firstLoad} className="rounded-xl bg-sky-700 px-5 py-2.5 font-semibold text-white active:bg-sky-800">다시 불러오기</button>
          </div>
        ) : <p className="py-24 text-center text-slate-400">불러오는 중…</p>
      ) : (
        <main>
          {tab === "home" && <DashboardView customers={list} payments={payments} records={records} open={open} go={go} onVisit={visitAction} onCall={saveCall} onMap={(ids) => { setMapOnly(ids); setTab("map"); }} />}
          {tab === "customers" && <CustomersView key={segKey} customers={list} balances={balances} records={records} initialSeg={seg} open={open} trashCount={trash.length} onTrash={() => setTab("trash")} onImport={() => setTab("import")} onNew={() => setMode({ type: "new" })} />}
          {tab === "map" && <MapView customers={list} records={records} balances={balances} open={open} reload={load} notify={setToast} only={mapOnly} clearOnly={() => setMapOnly(null)} />}
          {tab === "calendar" && <CalendarView customers={list} payments={payments} records={records} open={open} reload={load} notify={setToast} />}
          {MORE_PAGES.includes(tab) && tab !== "more" && (
            <div className="sticky top-[57px] z-10 border-b border-slate-200 bg-white/95 px-2 py-1.5 backdrop-blur">
              <button onClick={() => setTab("more")} className="flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-sky-700 active:bg-slate-100"><Chevron dir="left" />더보기 <span className="font-bold text-slate-900">· {PAGE_TITLE[tab]}</span></button>
            </div>
          )}
          {(tab === "activity" || tab === "debt" || tab === "recent" || tab === "regions") && <InsightView kind={tab} customers={list} payments={payments} records={records} open={open} go={go} />}
          {tab === "more" && <MoreView go={setTab} trashCount={trash.length} />}
          {tab === "payments" && <PaymentsView customers={list} payments={payments} open={open} />}
          {tab === "trash" && <TrashView trash={trash} onRestore={restoreCustomer} onPurge={purgeCustomer} notify={setToast} />}
          {tab === "check" && <CheckView customers={list} records={records} open={open} reload={load} notify={setToast} />}
          {tab === "import" && <ImportView reload={load} notify={setToast} />}
        </main>
      )}

      {/* 모바일 하단 메뉴 */}
      <nav className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t border-slate-200 bg-white/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 backdrop-blur sm:hidden">
        {TABS.map((t) => {
          const on = (MORE_PAGES.includes(tab) ? "more" : tab) === t.k;
          return (
            <button key={t.k} onClick={() => { if (t.k === "map") setMapOnly(null); setTab(t.k); }} aria-current={on ? "page" : undefined}
              className={`flex flex-col items-center gap-0.5 py-1 text-[11px] active:opacity-70 ${on ? "font-extrabold text-sky-700" : "font-medium text-slate-500"}`}>
              {NAV_ICON[t.k]}{t.label}
            </button>
          );
        })}
      </nav>

      {mode && (
        <div className="fixed inset-0 z-30 flex justify-end bg-slate-900/50" onClick={() => setMode(null)}>
          <div className="flex h-full w-full flex-col bg-white shadow-2xl sm:max-w-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
              <h2 className="truncate text-base font-bold">{mode.type === "new" ? "신규 고객 등록" : mode.type === "edit" ? "고객 정보 수정" : current?.name}</h2>
              <button onClick={() => setMode(null)} className="rounded-lg px-3 py-1.5 text-slate-500 active:bg-slate-100" aria-label="닫기">✕</button>
            </div>
            <div className="min-h-0 flex-1">
              {mode.type === "new" && <CustomerForm key="new" isNew initial={emptyCustomer()} onSave={save} onCancel={() => setMode(null)} />}
              {mode.type === "edit" && current && <CustomerForm key={current.id} isNew={false} initial={current} onSave={save} onDelete={() => remove(current)} onCancel={() => setMode({ type: "view", id: current.id })} />}
              {mode.type === "view" && current && (
                <CustomerDetail key={current.id} c={current}
                  payments={payments.filter((p) => p.customerId === current.id)}
                  records={records.filter((r) => r.customerId === current.id)}
                  notify={setToast} onMemo={(t) => addMemo(current, t)} onVisit={visitAction} onRecordSaved={recordSaved} onRecordRemoved={recordRemoved}
                  onPaymentSaved={(p) => setPayments((l) => (l.some((x) => x.id === p.id) ? l.map((x) => (x.id === p.id ? p : x)) : [p, ...l]))}
                  onPaymentRemoved={(id) => setPayments((l) => l.filter((x) => x.id !== id))}
                  onEdit={() => setMode({ type: "edit", id: current.id })}
                  onReplace={(idx, date) => replaceFilters(current, idx, date)} />
              )}
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="fixed bottom-28 left-1/2 z-40 flex w-max max-w-[92vw] -translate-x-1/2 items-center gap-3 rounded-2xl bg-slate-900 px-4 py-3 text-sm leading-snug text-white shadow-lg sm:bottom-8">
          <span className="break-keep">{toast}</span>
          {undo && <button onClick={() => undo().catch((e) => { setUndo(null); setToast((e as Error).message); })} className="shrink-0 font-bold text-sky-300 underline">되돌리기</button>}
        </div>
      )}
    </div>
  );
}
