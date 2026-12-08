import type { CallLog, Customer } from "./types";
import type { Due } from "./utils";

/** 홈 목록의 한 줄: 이번 달에 교환할 고객과 그 교환 정보 */
export type PlanItem = { c: Customer; d: Due; im: string; names: string[] };

export type CallKind = "none" | "ok" | "miss" | "hold";

/** 이번 달(month)의 연락 상태. 지난 달 기록이나 기록 없음은 "미연락" */
export function callKind(c: Customer, month: string): CallKind {
  const l = c.callLog;
  if (!l || l.month !== month) return "none";
  return l.status === "연락됨" ? "ok" : l.status === "부재중" ? "miss" : "hold";
}
export const callTries = (c: Customer, month: string) => (c.callLog?.month === month ? c.callLog.tries : 0);
/** 전화를 더 걸어야 하는 상태 (미연락 + 부재중) */
export const needsCall = (k: CallKind) => k === "none" || k === "miss";

/** 결과를 고르면 새 기록을 만든다. 부재중이면 횟수를 1 올리고, 메모를 비우면 이전 메모를 유지한다 */
export function nextCallLog(c: Customer, month: string, status: CallLog["status"], note: string, today: string, visit?: string): CallLog {
  const prev = c.callLog?.month === month ? c.callLog : undefined;
  return {
    month, status, at: today,
    tries: status === "부재중" ? (prev?.tries ?? 0) + 1 : prev?.tries ?? 0,
    note: note.trim() || (prev?.note ?? ""),
    ...(status === "연락됨" && visit ? { visit } : {}),
  };
}
