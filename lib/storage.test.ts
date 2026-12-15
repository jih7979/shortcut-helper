// 메모지 보관함 자동 점검. 저장 → 다시 불러오기와 저장 실패 안내를 확인한다.
import { describe, expect, it } from "vitest";
import { addShortcut, removeShortcut, updateShortcut } from "./shortcuts";
import {
  SAVE_FAILED_MESSAGE,
  STORAGE_KEY,
  applyChange,
  loadShortcuts,
  saveShortcuts,
  type MemoPad,
} from "./storage";

function fakePad(): MemoPad & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    getItem: (k) => data.get(k) ?? null,
    setItem: (k, v) => void data.set(k, v),
  };
}

describe("메모지 보관함", () => {
  it("저장한 목록을 그대로 다시 불러온다 (새로 고침해도 남음)", () => {
    const pad = fakePad();
    const list = [
      { abbr: "addr", phrase: "대전시\n유성구 " },
      { abbr: "nmnm", phrase: "me@example.com" },
    ];
    expect(saveShortcuts(list, pad)).toBe(true);
    expect(loadShortcuts(pad)).toEqual(list);
  });

  it("저장이 막히면 false 를 돌려준다 (\"저장되지 않았습니다\" 안내용)", () => {
    const broken: MemoPad = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(saveShortcuts([{ abbr: "ab", phrase: "x" }], broken)).toBe(false);
    expect(saveShortcuts([], null)).toBe(false);
  });

  it("비어 있거나 망가진 내용이면 빈 목록으로 시작한다", () => {
    const pad = fakePad();
    expect(loadShortcuts(pad)).toEqual([]);
    pad.data.set(STORAGE_KEY, "{망가진 내용");
    expect(loadShortcuts(pad)).toEqual([]);
    pad.data.set(STORAGE_KEY, JSON.stringify([{ abbr: "ok", phrase: "좋음" }, { abbr: 1 }]));
    expect(loadShortcuts(pad)).toEqual([{ abbr: "ok", phrase: "좋음" }]);
  });
});

describe("탭 두 개로 열어 두었을 때 (검토 '중요' 1번)", () => {
  it("한 탭에서 저장한 약어가 다른 탭의 저장 때문에 사라지지 않는다", () => {
    const pad = fakePad(); // 두 탭이 함께 쓰는 하나의 메모지
    // 탭 A 와 탭 B 가 모두 빈 목록을 보고 있는 상태에서
    applyChange((cur) => addShortcut(cur, "tel", "010-0000-0000"), pad); // 탭 B 에서 저장
    applyChange((cur) => addShortcut(cur, "co", "테스트주식회사"), pad); // 탭 A 에서 저장
    expect(loadShortcuts(pad).map((s) => s.abbr)).toEqual(["co", "tel"]);
  });

  it("다른 탭이 이미 지운 약어를 고치려 하면 되살리지 않고 알린다", () => {
    const pad = fakePad();
    applyChange((cur) => addShortcut(cur, "nmnm", "me@example.com"), pad);
    applyChange((cur) => ({ ok: true, list: removeShortcut(cur, "nmnm") }), pad); // 다른 탭에서 지움
    const r = applyChange((cur) => updateShortcut(cur, "nmnm", "nmnm", "new@example.com"), pad);
    expect(r.ok).toBe(false);
    expect(loadShortcuts(pad)).toEqual([]);
  });

  it("저장에 실패하면 실패를 알리고 목록을 바꾼 것처럼 굴지 않는다", () => {
    const broken: MemoPad = {
      getItem: () => null,
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(applyChange((cur) => addShortcut(cur, "ab", "x"), broken)).toEqual({
      ok: false,
      error: SAVE_FAILED_MESSAGE,
    });
  });
});
