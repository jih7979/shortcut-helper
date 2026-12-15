// 단축어 도우미의 규칙(앱의 두뇌). 화면과 상관없이 약어 검사·변환만 담당한다.
// 규칙의 근거는 PRD.md 5번 "AI가 지킬 규칙"이다.

export type Shortcut = {
  abbr: string; // 약어 (영문 소문자·숫자 2~10자)
  phrase: string; // 전체 문구 (1~500자, 줄바꿈 허용, 저장한 그대로 보관)
};

export const MAX_SHORTCUTS = 100;
export const MAX_PHRASE_LENGTH = 500;

// 화면에 보여 줄 안내 문구를 한곳에 모아 둔다.
export const MESSAGES = {
  invalidAbbr: "약어는 영문 소문자·숫자로 2~10자만 쓸 수 있습니다.",
  duplicateAbbr: "이미 등록된 약어입니다.",
  emptyPhrase: "전체 문구를 입력해 주세요.",
  tooLongPhrase: `전체 문구는 ${MAX_PHRASE_LENGTH}자까지 쓸 수 있습니다.`,
  tooMany: "더 이상 등록할 수 없습니다. 안 쓰는 약어를 지워 주세요.",
  notFound: "등록되지 않은 약어입니다.",
  notFoundToEdit: "고치려는 약어를 찾을 수 없습니다.",
} as const;

export type Result =
  | { ok: true; list: Shortcut[] }
  | { ok: false; error: string };

// ── 한글 자판 → 영문 자판 바꾸기 ──────────────────────────────
// 두벌식 자판에서 같은 자리에 있는 영문 글자(소문자)로 바꾼다.
const JAMO_TO_KEY: Record<string, string> = {
  ㅂ: "q", ㅈ: "w", ㄷ: "e", ㄱ: "r", ㅅ: "t", ㅛ: "y", ㅕ: "u", ㅑ: "i", ㅐ: "o", ㅔ: "p",
  ㅁ: "a", ㄴ: "s", ㅇ: "d", ㄹ: "f", ㅎ: "g", ㅗ: "h", ㅓ: "j", ㅏ: "k", ㅣ: "l",
  ㅋ: "z", ㅌ: "x", ㅊ: "c", ㅍ: "v", ㅠ: "b", ㅜ: "n", ㅡ: "m",
  // Shift 와 함께 누르는 글자는 대문자 자리지만, 약어는 소문자로 맞추므로 소문자로 둔다.
  ㅃ: "q", ㅉ: "w", ㄸ: "e", ㄲ: "r", ㅆ: "t", ㅒ: "o", ㅖ: "p",
  // 두 번 눌러 만드는 겹모음·겹받침
  ㅘ: "hk", ㅙ: "ho", ㅚ: "hl", ㅝ: "nj", ㅞ: "np", ㅟ: "nl", ㅢ: "ml",
  ㄳ: "rt", ㄵ: "sw", ㄶ: "sg", ㄺ: "fr", ㄻ: "fa", ㄼ: "fq", ㄽ: "ft",
  ㄾ: "fx", ㄿ: "fv", ㅀ: "fg", ㅄ: "qt",
};

const CHOSEONG = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
const JUNGSEONG = "ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ";
const JONGSEONG = ["", ..."ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ"];

// '가'~'힣' 처럼 조합된 글자는 초성·중성·종성으로 나눈 뒤 바꾼다.
function hangulToKeys(text: string): string {
  let out = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0) - 0xac00;
    if (code >= 0 && code < 11172) {
      const cho = CHOSEONG[Math.floor(code / 588)];
      const jung = JUNGSEONG[Math.floor((code % 588) / 28)];
      const jong = JONGSEONG[code % 28];
      out += JAMO_TO_KEY[cho] + JAMO_TO_KEY[jung] + (jong ? JAMO_TO_KEY[jong] : "");
    } else {
      out += JAMO_TO_KEY[ch] ?? ch;
    }
  }
  return out;
}

// ── 약어 다듬기 ───────────────────────────────────────────────
// 저장할 때: 앞뒤 공백을 빼고 소문자로 바꾼다.
export function normalizeAbbrForSave(input: string): string {
  return input.trim().toLowerCase();
}

// 찾을 때: 저장할 때 다듬기에 더해, 한글 자판으로 친 글자도 영문으로 바꾼다.
export function normalizeAbbrForLookup(input: string): string {
  return hangulToKeys(input.trim()).toLowerCase();
}

export function isValidAbbr(abbr: string): boolean {
  return /^[a-z0-9]{2,10}$/.test(abbr);
}

// 문구 검사. 공백만 있으면 빈 칸으로 본다. 글자 수는 이모지도 한 글자로 센다.
function checkPhrase(phrase: string): string | null {
  if (phrase.trim() === "") return MESSAGES.emptyPhrase;
  if (Array.from(phrase).length > MAX_PHRASE_LENGTH) return MESSAGES.tooLongPhrase;
  return null;
}

// ── 등록·수정·삭제 ───────────────────────────────────────────
// 모든 함수는 원래 목록을 바꾸지 않고 새 목록을 돌려준다.

export function addShortcut(list: Shortcut[], rawAbbr: string, phrase: string): Result {
  const abbr = normalizeAbbrForSave(rawAbbr);
  if (!isValidAbbr(abbr)) return { ok: false, error: MESSAGES.invalidAbbr };
  if (list.some((s) => s.abbr === abbr)) return { ok: false, error: MESSAGES.duplicateAbbr };
  const phraseError = checkPhrase(phrase);
  if (phraseError) return { ok: false, error: phraseError };
  if (list.length >= MAX_SHORTCUTS) return { ok: false, error: MESSAGES.tooMany };
  return { ok: true, list: sortShortcuts([...list, { abbr, phrase }]) };
}

export function updateShortcut(
  list: Shortcut[],
  oldAbbr: string,
  rawNewAbbr: string,
  phrase: string,
): Result {
  if (!list.some((s) => s.abbr === oldAbbr)) return { ok: false, error: MESSAGES.notFoundToEdit };
  const abbr = normalizeAbbrForSave(rawNewAbbr);
  if (!isValidAbbr(abbr)) return { ok: false, error: MESSAGES.invalidAbbr };
  // 자기 자신은 빼고 중복을 검사한다.
  if (abbr !== oldAbbr && list.some((s) => s.abbr === abbr)) {
    return { ok: false, error: MESSAGES.duplicateAbbr };
  }
  const phraseError = checkPhrase(phrase);
  if (phraseError) return { ok: false, error: phraseError };
  const next = list.map((s) => (s.abbr === oldAbbr ? { abbr, phrase } : s));
  return { ok: true, list: sortShortcuts(next) };
}

export function removeShortcut(list: Shortcut[], abbr: string): Shortcut[] {
  return list.filter((s) => s.abbr !== abbr);
}

// 약어 알파벳순(숫자가 먼저)으로 정렬한다.
export function sortShortcuts(list: Shortcut[]): Shortcut[] {
  return [...list].sort((a, b) => (a.abbr < b.abbr ? -1 : a.abbr > b.abbr ? 1 : 0));
}

// ── 약어 → 전체 문구 ─────────────────────────────────────────
// 정확히 같은 약어가 있을 때만 문구를 돌려준다. 비슷한 약어로 짐작하지 않는다.
export function findPhrase(list: Shortcut[], input: string): string | null {
  const key = normalizeAbbrForLookup(input);
  if (key === "") return null;
  return list.find((s) => s.abbr === key)?.phrase ?? null;
}
