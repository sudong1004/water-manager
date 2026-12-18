import { describe, expect, it } from "vitest";
import { byVisit, memoTime, timeLabel } from "../lib/utils";

describe("memoTime: 메모에서 방문 시간 읽기", () => {
  it.each([
    ["전화 통화, 목요일 저녁 6시 가능", 18 * 60],
    ["오후 2시 30분", 14 * 60 + 30],
    ["14:30", 14 * 60 + 30],
    ["3시 반", 15 * 60 + 30],
    ["오전 9시", 9 * 60],
    ["낮 12시", 12 * 60],
    ["오전 12시", 0],
    ["11시30", 11 * 60 + 30],
    ["오후 3시 30", 15 * 60 + 30],
    ["11시 반", 11 * 60 + 30],
    ["1130방문", 11 * 60 + 30],
  ])("%s", (t, min) => expect(memoTime(t)).toBe(min));
  it("시간이 없거나 '6시간'은 null", () => {
    expect(memoTime("")).toBeNull();
    expect(memoTime("오후만 가능")).toBeNull();
    expect(memoTime("6시간 걸림")).toBeNull();
    expect(memoTime("11시 2명")).toBe(11 * 60);
  });
  it("라벨", () => { expect(timeLabel(18 * 60)).toBe("오후 6시"); expect(timeLabel(null)).toBe(""); });
});

describe("byVisit: 날짜 → 시간 → 이름", () => {
  it("같은 날은 시간 빠른 순, 시간 없는 건 맨 뒤", () => {
    const x = (v: string, t: number | null, name: string) => ({ v, t, c: { name } });
    const l = [x("2026-12-20", null, "가"), x("2026-12-20", 18 * 60, "나"), x("2026-12-19", 20 * 60, "다"), x("2026-12-20", 9 * 60, "라")];
    expect(l.sort(byVisit).map((i) => i.c.name)).toEqual(["다", "라", "나", "가"]);
  });
});

describe("memoTime: 숫자만 붙여 쓴 시각", () => {
  it.each([["1100방문", 11 * 60], ["1530 방문", 15 * 60 + 30], ["방문 0900", 9 * 60]])("%s", (t, min) => expect(memoTime(t)).toBe(min));
  it("전화번호·연도·범위 밖 숫자는 시각으로 보지 않음", () => {
    expect(memoTime("010-1234-5678")).toBeNull();
    expect(memoTime("2026년")).toBeNull();
    expect(memoTime("0100")).toBeNull();
    expect(memoTime("12345")).toBeNull(); expect(memoTime("1500원")).toBeNull(); expect(memoTime("1503호")).toBeNull();
  });
});

describe("memoTime: 시각 범위", () => {
  it.each([["1030-1130", 10 * 60 + 30], ["1030에서 1130사이", 10 * 60 + 30], ["1100에서1200사이", 11 * 60], ["1100-1200 방문", 11 * 60], ["1100~1200", 11 * 60]])("%s", (t, min) => expect(memoTime(t)).toBe(min));
  it("전화번호는 여전히 제외", () => { expect(memoTime("010-1234-5678")).toBeNull(); expect(memoTime("010-1030-1130")).toBeNull(); });
});

describe("memoTime: 전화번호·날짜 제외", () => {
  it.each(["010-1234-5678", "01012345678", "02-123-4567 연락", "2026-12-20", "2026.12.20", "010-1030-1130"])("%s", (t) => expect(memoTime(t)).toBeNull());
  it("전화번호와 같이 있어도 시각은 읽음", () => expect(memoTime("010-1234-5678 1100방문")).toBe(11 * 60));
});
