import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dueDate, nextDue, pendingVisit, pendingVisitRecord, replacedCount, replacedList } from "../lib/utils";
import type { Customer, ServiceRecord } from "../lib/types";

beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date(2026, 9, 23, 12)); }); // 2026-10-23
afterEach(() => vi.useRealTimers());

const rec = (o: Partial<ServiceRecord>): ServiceRecord => ({ id: Math.random().toString(), customerId: "1", date: "2026-10-01", type: "상담", content: "", nextVisit: "", ...o });
const cust = (filters: Customer["filters"]) => ({ id: "1", filters } as Customer);

describe("dueDate / nextDue", () => {
  it("최근 교환일 + 주기", () => {
    expect(dueDate({ name: "세디", cycleDays: 121, lastChange: "2026-10-23" })).toBe("2027-02-21");
  });
  it("직접 지정한 예정일이 우선", () => {
    expect(dueDate({ name: "세디", cycleDays: 121, lastChange: "2026-10-23", nextDate: "2027-02-28" })).toBe("2027-02-28");
  });
  it("최근 교환일 없이 예정일만 있어도 계산됨, 둘 다 없으면 빈 값", () => {
    expect(dueDate({ name: "세디", cycleDays: 121, lastChange: "", nextDate: "2027-02-28" })).toBe("2027-02-28");
    expect(dueDate({ name: "세디", cycleDays: 121, lastChange: "" })).toBe("");
  });
  it("nextDue는 가장 빠른 예정 필터를 고르고 예정 없는 필터는 건너뜀", () => {
    const c = cust([{ name: "A", cycleDays: 100, lastChange: "" }, { name: "UF", cycleDays: 730, lastChange: "2026-06-05" }, { name: "B", cycleDays: 121, lastChange: "2026-06-05" }]);
    const d = nextDue(c)!;
    expect(d.filter.name).toBe("B");
    expect(d.date).toBe("2026-10-04");
    expect(d.left).toBe(-19); // 10/23 기준 19일 지연
  });
});

describe("pendingVisit (방문 예정)", () => {
  it("예정이 없으면 null", () => expect(pendingVisit([rec({})])).toBeNull());
  it("예약이 있으면 그 예정일", () => {
    expect(pendingVisit([rec({ type: "방문예약", date: "2026-10-20", nextVisit: "2026-10-30" })])).toBe("2026-10-30");
  });
  it("그 뒤에 필터교체 이력이 생기면 예정일 전이어도 완료", () => {
    const rs = [rec({ type: "방문예약", date: "2026-10-20", nextVisit: "2026-10-30" }), rec({ type: "필터교체", date: "2026-10-22" })];
    expect(pendingVisit(rs)).toBeNull();
  });
  it("통화·메모(상담)는 방문으로 치지 않음", () => {
    const rs = [rec({ type: "방문예약", date: "2026-10-20", nextVisit: "2026-10-30" }), rec({ type: "상담", date: "2026-11-05" })];
    expect(pendingVisit(rs)).toBe("2026-10-30");
  });
  it("완료/취소 처리(visitClosed)하면 예정에서 빠짐", () => {
    expect(pendingVisitRecord([rec({ type: "방문예약", nextVisit: "2026-10-30", visitClosed: true })])).toBeNull();
  });
  it("가장 최근에 잡은 예약이 기준", () => {
    const rs = [rec({ type: "방문예약", date: "2026-10-10", nextVisit: "2026-10-15" }), rec({ type: "방문예약", date: "2026-10-12", nextVisit: "2026-10-28" })];
    expect(pendingVisit(rs)).toBe("2026-10-28");
  });
});

import { dueBucket } from "../lib/utils";
it("달 단위 분류: 지난 날은 지연, 오늘은 이번 달, 멀면 다음 달 이후", () => {
  expect(dueBucket(-1)).toBe("overdue");
  expect(dueBucket(0)).toBe("month");
  expect(dueBucket(40)).toBe("later");
});

describe("replacedCount (이번 달 교환 완료 고객 수)", () => {
  it("이번 달 필터교체 이력이 있는 고객만, 같은 고객은 한 번만 센다", () => {
    const rs = [
      rec({ customerId: "1", type: "필터교체", date: "2026-10-03" }),
      rec({ customerId: "1", type: "필터교체", date: "2026-10-20" }),
      rec({ customerId: "2", type: "필터교체", date: "2026-10-11" }),
      rec({ customerId: "3", type: "필터교체", date: "2026-09-30" }),
      rec({ customerId: "4", type: "AS", date: "2026-10-05" }),
    ];
    expect(replacedCount(rs, "2026-10")).toBe(2);
  });
  it("customerIds를 주면 그 고객만 센다(휴지통 고객 제외)", () => {
    const rs = [rec({ customerId: "1", type: "필터교체", date: "2026-10-03" }), rec({ customerId: "2", type: "필터교체", date: "2026-10-04" })];
    expect(replacedCount(rs, "2026-10", new Set(["2"]))).toBe(1);
  });
  it("이력이 없으면 0", () => expect(replacedCount([], "2026-10")).toBe(0));
});

describe("replacedList (이번 달 교환 완료 목록)", () => {
  it("고객마다 한 줄로 최근 날짜와 바꾼 필터를 모으고, 최근 날짜가 위", () => {
    const rs = [
      rec({ customerId: "1", type: "필터교체", date: "2026-10-03", filters: [{ name: "세디", prev: "" }] }),
      rec({ customerId: "2", type: "필터교체", date: "2026-10-11" }),
      rec({ customerId: "1", type: "필터교체", date: "2026-10-20", filters: [{ name: "카본", prev: "" }] }),
    ];
    expect(replacedList(rs, "2026-10")).toEqual([
      { customerId: "1", date: "2026-10-20", filters: ["세디", "카본"] },
      { customerId: "2", date: "2026-10-11", filters: [] },
    ]);
  });
});
