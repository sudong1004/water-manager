import { expect, it } from "vitest";
import { callKind, callTries, needsCall, nextCallLog } from "../lib/calls";
import { normalizeCustomer } from "../lib/utils";

const base = normalizeCustomer({ id: "1", name: "홍길동" });

it("기록이 없거나 지난 달이면 미연락", () => {
  expect(callKind(base, "2026-12")).toBe("none");
  const old = { ...base, callLog: { month: "2026-11", status: "연락됨" as const, tries: 0, note: "", at: "2026-11-05" } };
  expect(callKind(old, "2026-12")).toBe("none");
  expect(callTries(old, "2026-12")).toBe(0);
});

it("부재중은 누를 때마다 횟수가 늘고 전화할 곳에 남는다", () => {
  const a = { ...base, callLog: nextCallLog(base, "2026-12", "부재중", "", "2026-12-08") };
  expect(callKind(a, "2026-12")).toBe("miss");
  expect(callTries(a, "2026-12")).toBe(1);
  const b = { ...a, callLog: nextCallLog(a, "2026-12", "부재중", "", "2026-12-09") };
  expect(callTries(b, "2026-12")).toBe(2);
  expect(needsCall(callKind(b, "2026-12"))).toBe(true);
});

it("연락됨은 방문일을 기록하고 전화할 곳에서 빠진다, 메모를 비우면 이전 메모 유지", () => {
  const a = { ...base, callLog: nextCallLog(base, "2026-12", "부재중", "오후만 가능", "2026-12-08") };
  const b = { ...a, callLog: nextCallLog(a, "2026-12", "연락됨", "", "2026-12-09", "2026-12-11") };
  expect(b.callLog.visit).toBe("2026-12-11");
  expect(b.callLog.note).toBe("오후만 가능");
  expect(b.callLog.tries).toBe(1);
  expect(needsCall(callKind(b, "2026-12"))).toBe(false);
  expect(callKind({ ...b, callLog: nextCallLog(b, "2026-12", "보류", "", "2026-12-09") }, "2026-12")).toBe("hold");
});
