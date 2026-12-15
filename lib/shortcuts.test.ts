// 약어 규칙 자동 점검. PLAN.md 성공 기준 2·3번과 PRD 5번 규칙을 확인한다.
import { describe, expect, it } from "vitest";
import {
  MAX_SHORTCUTS,
  MESSAGES,
  addShortcut,
  findPhrase,
  normalizeAbbrForLookup,
  removeShortcut,
  updateShortcut,
  type Shortcut,
} from "./shortcuts";

const EMAIL = "me@example.com";
const base: Shortcut[] = [{ abbr: "nmnm", phrase: EMAIL }];

function mustAdd(list: Shortcut[], abbr: string, phrase: string): Shortcut[] {
  const r = addShortcut(list, abbr, phrase);
  if (!r.ok) throw new Error(r.error);
  return r.list;
}

describe("약어 → 전체 문구 찾기 (성공 기준 2)", () => {
  it("정확한 약어로 찾는다", () => {
    expect(findPhrase(base, "nmnm")).toBe(EMAIL);
  });
  it("대문자로 쳐도 찾는다", () => {
    expect(findPhrase(base, "NMNM")).toBe(EMAIL);
  });
  it("한글 자판 상태(ㅜㅡㅜㅡ)로 쳐도 찾는다", () => {
    expect(findPhrase(base, "ㅜㅡㅜㅡ")).toBe(EMAIL);
  });
  it("조합된 한글도 영문 자리로 바꾼다", () => {
    expect(normalizeAbbrForLookup("ㅁㅇㅇㄱ")).toBe("addr");
    expect(normalizeAbbrForLookup("홈")).toBe("gha"); // ㅎ+ㅗ+ㅁ
    expect(normalizeAbbrForLookup("ㅗㅐㅡㄷ")).toBe("home");
    expect(normalizeAbbrForLookup("왜")).toBe("dho"); // ㅇ + ㅙ(ㅗㅐ)
    expect(normalizeAbbrForLookup("ㄸㅒ")).toBe("eo"); // Shift 글자는 소문자로
  });
  it("등록되지 않은 약어는 찾지 않는다 (문구를 지어내지 않음)", () => {
    expect(findPhrase(base, "abcd")).toBeNull();
    expect(findPhrase(base, "nmn")).toBeNull(); // 비슷해도 짐작하지 않음
    expect(findPhrase(base, "")).toBeNull();
  });
  it("앞부분이 겹치는 약어는 끝까지 치면 긴 약어의 문구가 나온다", () => {
    const list = mustAdd(base, "nm", "짧은 문구");
    expect(findPhrase(list, "nm")).toBe("짧은 문구");
    expect(findPhrase(list, "nmnm")).toBe(EMAIL);
  });
  it("문구는 저장한 그대로(앞뒤 공백·줄바꿈 포함) 돌려준다", () => {
    const phrase = "  대전시 유성구\n과학로 1  ";
    const list = mustAdd([], "addr", phrase);
    expect(findPhrase(list, "addr")).toBe(phrase);
  });
});

describe("등록 규칙 (성공 기준 3)", () => {
  it("대문자 약어는 소문자로 바꿔 저장한다", () => {
    expect(mustAdd([], "NMNM", EMAIL)[0].abbr).toBe("nmnm");
  });
  it("이미 있는 약어는 덮어쓰지 않는다", () => {
    const r = addShortcut(base, "nmnm", "다른 문구");
    expect(r).toEqual({ ok: false, error: MESSAGES.duplicateAbbr });
    expect(base[0].phrase).toBe(EMAIL);
  });
  it("약어는 영문 소문자·숫자 2~10자만 허용한다", () => {
    for (const bad of ["a", "abcdefghijk", "ab-c", "한글", "a b"]) {
      expect(addShortcut([], bad, "문구")).toEqual({ ok: false, error: MESSAGES.invalidAbbr });
    }
    expect(addShortcut([], "a1", "문구").ok).toBe(true);
    expect(addShortcut([], "abcdefghij", "문구").ok).toBe(true);
  });
  it("빈 문구·공백만 있는 문구는 저장하지 않는다", () => {
    expect(addShortcut([], "ab", "")).toEqual({ ok: false, error: MESSAGES.emptyPhrase });
    expect(addShortcut([], "ab", "   \n ")).toEqual({ ok: false, error: MESSAGES.emptyPhrase });
  });
  it("문구는 500자까지만 허용한다", () => {
    expect(addShortcut([], "ab", "가".repeat(500)).ok).toBe(true);
    expect(addShortcut([], "ab", "가".repeat(501))).toEqual({
      ok: false,
      error: MESSAGES.tooLongPhrase,
    });
  });
  it("100개가 차면 더 등록하지 않는다", () => {
    const full: Shortcut[] = Array.from({ length: MAX_SHORTCUTS }, (_, i) => ({
      abbr: `k${i}`,
      phrase: "문구",
    }));
    expect(addShortcut(full, "zz", "문구")).toEqual({ ok: false, error: MESSAGES.tooMany });
  });
  it("목록은 약어 알파벳순으로 정렬된다", () => {
    let list = mustAdd([], "zz", "1");
    list = mustAdd(list, "aa", "2");
    list = mustAdd(list, "mm", "3");
    expect(list.map((s) => s.abbr)).toEqual(["aa", "mm", "zz"]);
  });
});

describe("고치기·지우기 (성공 기준 4)", () => {
  const two = mustAdd(base, "addr", "회사 주소");

  it("문구를 고칠 수 있다", () => {
    const r = updateShortcut(two, "nmnm", "nmnm", "new@example.com");
    expect(r.ok && findPhrase(r.list, "nmnm")).toBe("new@example.com");
  });
  it("약어도 고칠 수 있다", () => {
    const r = updateShortcut(two, "nmnm", "mail", EMAIL);
    expect(r.ok && r.list.map((s) => s.abbr)).toEqual(["addr", "mail"]);
  });
  it("이미 있는 약어로 고치려 하면 막는다", () => {
    expect(updateShortcut(two, "nmnm", "addr", EMAIL)).toEqual({
      ok: false,
      error: MESSAGES.duplicateAbbr,
    });
  });
  it("고칠 때도 약어 규칙을 검사한다", () => {
    expect(updateShortcut(two, "nmnm", "x", EMAIL)).toEqual({
      ok: false,
      error: MESSAGES.invalidAbbr,
    });
  });
  it("지우면 목록에서 사라진다", () => {
    expect(removeShortcut(two, "nmnm").map((s) => s.abbr)).toEqual(["addr"]);
  });
});
