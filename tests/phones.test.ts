import { describe, expect, it } from "vitest";
import { emptyCustomer, notePhones } from "../lib/utils";

const get = (o: Partial<ReturnType<typeof emptyCustomer>>) => notePhones({ ...emptyCustomer(), ...o }).map((x) => [x.label, x.phone]);

describe("notePhones", () => {
  it("관계 말을 번호 앞뒤에서 가져온다", () => {
    expect(get({ note1: "월12,000원회원제/남편010-00001111", note2: "딸직장@;010-0000-2222" }))
      .toEqual([["남편", "010-00001111"], ["딸", "010-0000-2222"]]);
    expect(get({ note1: "쭉50,000원수금/010-0000-3333와이프" })).toEqual([["와이프", "010-0000-3333"]]);
  });
  it("딸 번호가 둘이면 둘 다 나온다", () => {
    expect(get({ contactPerson: "딸;010-0000-4444", ref1: "딸;010-0000-5555" })).toHaveLength(2);
  });
  it("등록된 번호와 겹치는 번호, 같은 번호의 반복은 뺀다", () => {
    expect(get({ mobile1: "010-1111-2222", note1: "01011112222", note2: "아들010-3333-4444", ref1: "010-3333-4444" }))
      .toEqual([["아들", "010-3333-4444"]]);
  });
  it("금액·지번은 번호로 보지 않고, 지역번호는 읽는다", () => {
    expect(get({ note1: "월12,000원/가상동123-45", ref1: "043-000-0000" })).toEqual([["", "043-000-0000"]]);
  });
});

import { mdw } from "../lib/utils";
describe("mdw", () => {
  it("월/일(요일)", () => {
    expect(mdw("2026-12-15")).toBe("12/15(화)");
    expect(mdw("2027-01-05")).toBe("1/5(화)");
  });
});

import { phoneNote } from "../lib/utils";
describe("phoneNote", () => {
  it("등록된 번호가 든 비고 토막을 돌려준다", () => {
    const c = { ...emptyCustomer(), mobile2: "010-0000-1111", tel1: "010-0000-2222", note2: "201동902호;010-0000-1111,305동605호010-0000-2222" };
    expect(phoneNote(c, "010-0000-1111")).toBe("201동902호");
    expect(phoneNote(c, "010-0000-2222")).toBe("305동605호");
    expect(phoneNote({ ...c, mobile1: "010-0000-3333", note1: "남편010-0000-3333/010-0000-4444" }, "010-0000-3333")).toBe("남편");
    expect(phoneNote(c, "010-9999-9999")).toBe("");
  });
});
