"use client";
import { useEffect, useState } from "react";
import { api } from "../lib/api";
import type { Part } from "../lib/restore";

type RestorePreview = { fileName: string; data: unknown; customers: Part & { onlyCurrent: number }; payments: Part & { onlyCurrent: number }; records: Part & { onlyCurrent: number } };

/** 전체 백업 받기 + 백업 파일에서 복원 (점검 화면에서 사용) */
export default function BackupPanel({ reload, notify }: { reload: () => Promise<void>; notify: (m: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [rp, setRp] = useState<RestorePreview | null>(null);
  const [rErr, setRErr] = useState("");
  async function onBackupFile(f: File | undefined) {
    if (!f) return;
    setBusy(true); setRErr(""); setRp(null);
    try {
      let data: unknown;
      try { data = JSON.parse(await f.text()); } catch { throw new Error("JSON 파일을 읽을 수 없습니다. 이 앱에서 받은 .json 백업 파일을 선택해 주세요."); }
      const r = await api("/api/restore", { method: "POST", body: JSON.stringify({ data, apply: false }) });
      setRp({ fileName: f.name, data, customers: r.customers, payments: r.payments, records: r.records });
    } catch (e) { setRErr((e as Error).message); } finally { setBusy(false); }
  }
  async function applyRestore() {
    if (!rp) return;
    const n = rp.customers.new + rp.customers.changed + rp.payments.new + rp.payments.changed + rp.records.new + rp.records.changed;
    if (!confirm(`백업 파일 내용으로 ${n}건을 복원합니다.\n(같은 항목은 파일 내용으로 덮어쓰고, 현재에만 있는 데이터는 그대로 둡니다)\n\n복원 전 현재 상태를 백업해 두셨나요?`)) return;
    setBusy(true); setRErr("");
    try {
      await api("/api/restore", { method: "POST", body: JSON.stringify({ data: rp.data, apply: true, fileName: rp.fileName }) });
      notify(`복원 완료: ${n}건`); setRp(null); await reload();
    } catch (e) { setRErr((e as Error).message); } finally { setBusy(false); }
  }
  const [lastBackup, setLastBackup] = useState<string | null>(null);
  useEffect(() => { try { setLastBackup(localStorage.getItem("lastBackup")); } catch { /* 저장소 사용 불가 */ } }, []);
  function markBackup() { const d = new Date().toISOString().slice(0, 10); try { localStorage.setItem("lastBackup", d); } catch { /* 무시 */ } setLastBackup(d); }
  const backupAge = lastBackup ? Math.round((Date.now() - new Date(lastBackup).getTime()) / 86400000) : null;

  return (
    <div className="space-y-3">
      <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-sm font-bold text-sky-800">💾 전체 백업</h2>
        <p className="mt-1 text-sm text-slate-500">고객·수납·이력 전체를 파일로 받아 둡니다. 실수로 지우거나 문제가 생길 때를 대비해 <b>주기적으로(예: 매주)</b> 받아 두세요.</p>
        {(backupAge === null || backupAge > 14) && (
          <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-900 ring-1 ring-amber-200">
            ⚠️ {backupAge === null ? "이 기기에서 백업한 기록이 없습니다." : `마지막 백업이 ${backupAge}일 전입니다.`} 아래 버튼으로 백업을 받아 두세요.
          </p>
        )}
        <p className={`mt-1 text-xs ${backupAge === null || backupAge > 14 ? "font-semibold text-red-600" : "text-slate-400"}`}>
          {lastBackup ? `마지막 백업: ${lastBackup} (${backupAge === 0 ? "오늘" : `${backupAge}일 전`})` : "이 기기에서 백업한 기록이 없습니다."}
        </p>
        <div className="mt-3 flex gap-3">
          <a href="/api/backup?format=json" download onClick={markBackup} className="flex-1 rounded-xl bg-sky-700 py-3 text-center font-semibold text-white active:bg-sky-800">백업 파일 (JSON)</a>
          <a href="/api/backup?format=xlsx" download onClick={markBackup} className="flex-1 rounded-xl border border-sky-300 bg-sky-50 py-3 text-center font-semibold text-sky-800 active:bg-sky-100">엑셀로 보기</a>
        </div>
        <p className="mt-2 text-xs text-slate-400">JSON은 모든 정보가 들어 있는 복구용, 엑셀은 열어서 보기용입니다.</p>
      </section>

      <section className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <h2 className="text-sm font-bold text-sky-800">♻️ 백업에서 복원</h2>
        <p className="mt-1 text-sm text-slate-500">위에서 받은 <b>JSON 백업 파일</b>로 지운 고객·기록을 되살립니다. 먼저 미리보기로 확인하며, 현재에만 있는 데이터는 지우지 않습니다. 복원 전에 <b>현재 상태 백업</b>을 먼저 받아 두세요.</p>
        <label className="mt-3 flex cursor-pointer items-center justify-center rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 py-4 font-semibold text-slate-600 active:bg-slate-100">
          {busy ? "처리 중…" : "백업 파일(.json) 선택"}
          <input type="file" accept=".json,application/json" className="hidden" disabled={busy} onChange={(e) => { onBackupFile(e.target.files?.[0]); e.target.value = ""; }} />
        </label>
        {rErr && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-700">{rErr}</p>}
        {rp && (
          <div className="mt-3 space-y-2">
            <p className="truncate text-sm font-semibold">{rp.fileName}</p>
            <table className="w-full text-center text-sm">
              <thead><tr className="text-xs text-slate-500"><th className="py-1 text-left font-medium"></th><th className="font-medium">신규</th><th className="font-medium">변경</th><th className="font-medium">동일</th><th className="font-medium">현재에만</th></tr></thead>
              <tbody className="divide-y divide-slate-100">
                {([["고객", rp.customers], ["수납", rp.payments], ["이력", rp.records]] as const).map(([l, p]) => (
                  <tr key={l}><td className="py-1.5 text-left font-medium">{l}</td>
                    <td className={p.new ? "font-bold text-emerald-600" : "text-slate-400"}>{p.new}</td>
                    <td className={p.changed ? "font-bold text-amber-600" : "text-slate-400"}>{p.changed}</td>
                    <td className="text-slate-400">{p.same}</td><td className="text-slate-400">{p.onlyCurrent}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="text-xs text-slate-400">신규=현재에 없어서 되살림 · 변경=현재와 달라서 파일 내용으로 덮어씀 · 현재에만=파일에 없지만 그대로 둠</p>
            {(() => { const n = rp.customers.new + rp.customers.changed + rp.payments.new + rp.payments.changed + rp.records.new + rp.records.changed; return (
              <div className="flex gap-3">
                <button onClick={() => setRp(null)} disabled={busy} className="flex-1 rounded-xl border border-slate-300 py-3 font-medium text-slate-600">취소</button>
                <button onClick={applyRestore} disabled={busy || n === 0} className="flex-[2] rounded-xl bg-sky-700 py-3 font-semibold text-white disabled:opacity-50">{n === 0 ? "복원할 변경 없음" : `${n}건 복원`}</button>
              </div>); })()}
          </div>
        )}
      </section>
    </div>
  );
}
