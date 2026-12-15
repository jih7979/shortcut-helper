// 브라우저 메모지(localStorage)에 약어 목록을 저장하고 불러온다.
// 약어와 문구는 이 브라우저 안에만 있고 서버로 보내지 않는다(PRD 7번).
import { MAX_SHORTCUTS, sortShortcuts, type Result, type Shortcut } from "./shortcuts";

export const STORAGE_KEY = "shortcut-helper:v1";

export const SAVE_FAILED_MESSAGE = "저장되지 않았습니다. 브라우저 저장 공간을 확인해 주세요.";

// 점검할 때 가짜 메모지를 넣을 수 있도록 필요한 기능만 정해 둔다.
export type MemoPad = Pick<Storage, "getItem" | "setItem">;

function browserMemoPad(): MemoPad | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    // 브라우저가 저장을 막아 둔 경우
    return null;
  }
}

// 저장된 목록을 불러온다. 내용이 망가져 있으면 올바른 항목만 살린다.
export function loadShortcuts(pad: MemoPad | null = browserMemoPad()): Shortcut[] {
  if (!pad) return [];
  try {
    const raw = pad.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return [];
    const list = data.filter(
      (s): s is Shortcut =>
        typeof s === "object" &&
        s !== null &&
        typeof (s as Shortcut).abbr === "string" &&
        typeof (s as Shortcut).phrase === "string",
    );
    return sortShortcuts(list).slice(0, MAX_SHORTCUTS);
  } catch {
    return [];
  }
}

// 목록을 저장한다. 실패하면 false 를 돌려주어 화면이 "저장되지 않았습니다"를 알리게 한다.
export function saveShortcuts(list: Shortcut[], pad: MemoPad | null = browserMemoPad()): boolean {
  if (!pad) return false;
  try {
    pad.setItem(STORAGE_KEY, JSON.stringify(list));
    return true;
  } catch {
    return false;
  }
}

// 목록을 바꿀 때는 화면에 들고 있던 목록이 아니라, 메모지에서 방금 다시 읽은 최신 목록에 적용한다.
// 같은 앱을 탭 두 개로 열어 두어도, 다른 탭에서 저장한 약어를 덮어써서 지우지 않기 위해서다.
export function applyChange(
  change: (current: Shortcut[]) => Result,
  pad: MemoPad | null = browserMemoPad(),
): Result {
  const result = change(loadShortcuts(pad));
  if (!result.ok) return result;
  if (!saveShortcuts(result.list, pad)) return { ok: false, error: SAVE_FAILED_MESSAGE };
  return result;
}

// 다른 탭에서 목록을 바꾸면 알려 준다. 돌려주는 함수를 부르면 알림을 멈춘다.
export function watchOtherTabs(onChange: (list: Shortcut[]) => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (e: StorageEvent) => {
    // key 가 null 이면 메모지 전체가 지워진 경우다.
    if (e.key === STORAGE_KEY || e.key === null) onChange(loadShortcuts());
  };
  window.addEventListener("storage", handler);
  return () => window.removeEventListener("storage", handler);
}
