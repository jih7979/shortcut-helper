"use client";

// 단축어 도우미 화면. 위에서 아래로 ① 약어 치는 칸 ② 새 약어 저장 칸 ③ 내 약어 목록 순서다(PLAN.md 설계).
import { useEffect, useRef, useState } from "react";
import {
  MAX_PHRASE_LENGTH,
  MAX_SHORTCUTS,
  MESSAGES,
  addShortcut,
  findPhrase,
  isValidAbbr,
  normalizeAbbrForLookup,
  removeShortcut,
  updateShortcut,
  type Result,
  type Shortcut,
} from "@/lib/shortcuts";
import { applyChange, loadShortcuts, watchOtherTabs } from "@/lib/storage";

const inputClass =
  "w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-base text-zinc-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-200 dark:border-zinc-700 dark:bg-zinc-900 dark:text-zinc-100";
const buttonClass =
  "rounded-md bg-blue-600 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-40";
const subButtonClass =
  "rounded-md border border-zinc-300 px-3 py-1.5 text-sm hover:bg-zinc-100 dark:border-zinc-700 dark:hover:bg-zinc-800";
const sectionClass =
  "rounded-xl border border-zinc-200 bg-white p-5 shadow-sm dark:border-zinc-800 dark:bg-zinc-950";

export default function ShortcutHelper() {
  const [list, setList] = useState<Shortcut[]>([]);
  const [loaded, setLoaded] = useState(false);
  // 새 약어 저장 칸의 약어. 약어 치기 칸에서 [이 약어로 새로 저장]을 누르면 여기로 채워 넣는다.
  const [newAbbr, setNewAbbr] = useState("");

  // 처음 열 때 브라우저 메모지에서 목록을 불러온다(서버에는 메모지가 없어서 화면이 뜬 뒤에 읽는다).
  useEffect(() => {
    setList(loadShortcuts()); // eslint-disable-line react-hooks/set-state-in-effect -- 브라우저 메모지는 화면이 뜬 뒤에만 읽을 수 있다
    setLoaded(true);
    // 같은 앱을 연 다른 탭에서 목록을 바꾸면 이 탭 화면도 바로 맞춘다.
    return watchOtherTabs(setList);
  }, []);

  // 목록을 바꿀 때는 메모지의 최신 목록에 적용해 저장하고, 저장에 성공했을 때만 화면을 바꾼다.
  function commit(change: (current: Shortcut[]) => Result): string | null {
    const result = applyChange(change);
    if (!result.ok) return result.error;
    setList(result.list);
    return null;
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 py-8 sm:py-12">
      <header>
        <h1 className="text-2xl font-bold">단축어 도우미</h1>
        <p className="mt-1 text-sm text-zinc-500">
          약어를 치면 저장해 둔 문구가 바로 나옵니다. [복사]를 눌러 원하는 곳에 붙여 넣으세요.
        </p>
      </header>

      <ConvertSection
        list={list}
        loaded={loaded}
        onStartAdd={(abbr) => {
          setNewAbbr(abbr);
          // 바로 문구를 적을 수 있게 저장 칸의 문구 입력으로 옮겨 간다.
          const phraseBox = document.getElementById(ADD_PHRASE_ID);
          phraseBox?.focus();
          phraseBox?.scrollIntoView({ behavior: "smooth", block: "center" });
        }}
      />
      <AddSection
        count={list.length}
        abbr={newAbbr}
        setAbbr={setNewAbbr}
        onAdd={(a, p) => commit((cur) => addShortcut(cur, a, p))}
      />
      <ListSection
        list={list}
        loaded={loaded}
        onUpdate={(oldAbbr, a, p) => commit((cur) => updateShortcut(cur, oldAbbr, a, p))}
        onRemove={(abbr) => commit((cur) => ({ ok: true, list: removeShortcut(cur, abbr) }))}
      />

      <footer className="space-y-1 text-sm text-amber-700 dark:text-amber-400">
        <p>⚠ 비밀번호·주민등록번호·계좌번호 같은 민감 정보는 등록하지 마세요.</p>
        <p>⚠ 브라우저 데이터를 지우면 등록한 약어도 함께 지워집니다.</p>
      </footer>
    </div>
  );
}

// ① 약어 치는 칸: 엔터 없이 칠 때마다 찾아서 보여 주고, [복사]로 클립보드에 담는다.
function ConvertSection({
  list,
  loaded,
  onStartAdd,
}: {
  list: Shortcut[];
  loaded: boolean;
  onStartAdd: (abbr: string) => void;
}) {
  const [input, setInput] = useState("");
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">("idle");
  const resultRef = useRef<HTMLDivElement>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const phrase = findPhrase(list, input);
  const typed = input.trim() !== "";
  // 등록되지 않은 약어가 약어 규칙에 맞으면 바로 저장 칸으로 넘길 수 있게 한다(한글 자판으로 쳤어도 영문으로 바꿔서).
  const newCandidate = normalizeAbbrForLookup(input);
  const canStartAdd = isValidAbbr(newCandidate);

  useEffect(() => () => {
    if (timerRef.current) clearTimeout(timerRef.current);
  }, []);

  function changeInput(value: string) {
    setInput(value);
    setCopyState("idle");
  }

  // 복사가 안 되면 결과 문구 전체를 선택해 두어 직접 복사할 수 있게 한다.
  function selectResult() {
    const el = resultRef.current;
    const selection = window.getSelection();
    if (!el || !selection) return;
    const range = document.createRange();
    range.selectNodeContents(el);
    selection.removeAllRanges();
    selection.addRange(range);
  }

  async function copy() {
    if (phrase === null) return;
    if (timerRef.current) clearTimeout(timerRef.current);
    try {
      await navigator.clipboard.writeText(phrase); // 저장한 그대로(공백·줄바꿈 포함) 복사
      setCopyState("copied");
      timerRef.current = setTimeout(() => setCopyState("idle"), 1500);
    } catch {
      setCopyState("failed");
      selectResult();
    }
  }

  return (
    <section className={sectionClass} aria-labelledby="convert-title">
      <h2 id="convert-title" className="mb-3 text-lg font-semibold">
        약어 치기
      </h2>
      <input
        className={`${inputClass} text-lg`}
        value={input}
        onChange={(e) => changeInput(e.target.value)}
        placeholder="약어를 입력하세요 (예: nmnm)"
        aria-label="약어 입력"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        autoFocus
      />

      <div className="mt-3 min-h-16" aria-live="polite">
        {typed && loaded && phrase === null && (
          <div className="flex flex-wrap items-center gap-3">
            <p className="text-sm text-zinc-500">{MESSAGES.notFound}</p>
            {canStartAdd && (
              <button type="button" className={subButtonClass} onClick={() => onStartAdd(newCandidate)}>
                &apos;{newCandidate}&apos; 약어로 새로 저장
              </button>
            )}
          </div>
        )}
        {phrase !== null && (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start">
            <div
              ref={resultRef}
              data-testid="result"
              className="flex-1 whitespace-pre-wrap break-all rounded-md bg-blue-50 px-3 py-2 text-zinc-900 dark:bg-blue-950 dark:text-zinc-100"
            >
              {phrase}
            </div>
            <div className="flex items-center gap-2">
              <button type="button" className={buttonClass} onClick={copy}>
                복사
              </button>
              {copyState === "copied" && <span className="text-sm text-green-600">복사됨 ✓</span>}
            </div>
          </div>
        )}
        {copyState === "failed" && (
          <p className="mt-2 text-sm text-red-600">
            복사하지 못했습니다. 선택된 문구를 직접 복사하세요(⌘C).
          </p>
        )}
      </div>
    </section>
  );
}

// ② 새 약어 저장 칸
const ADD_PHRASE_ID = "add-phrase";

function AddSection({
  count,
  abbr,
  setAbbr,
  onAdd,
}: {
  count: number;
  abbr: string;
  setAbbr: (abbr: string) => void;
  onAdd: (abbr: string, phrase: string) => string | null;
}) {
  const [phrase, setPhrase] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const full = count >= MAX_SHORTCUTS;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const error = onAdd(abbr, phrase);
    if (error) {
      setMessage({ ok: false, text: error });
      return;
    }
    setMessage({ ok: true, text: `'${abbr.trim().toLowerCase()}' 약어를 저장했습니다.` });
    setAbbr("");
    setPhrase("");
  }

  return (
    <section className={sectionClass} aria-labelledby="add-title">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="add-title" className="text-lg font-semibold">
          새 약어 저장
        </h2>
        <span className="text-sm text-zinc-500">
          {count} / {MAX_SHORTCUTS}개
        </span>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <label className="flex flex-col gap-1 text-sm">
          약어 (영문 소문자·숫자 2~10자)
          <input
            className={inputClass}
            value={abbr}
            onChange={(e) => setAbbr(e.target.value)}
            placeholder="예: nmnm"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          바뀔 문구 (여러 줄 가능, {MAX_PHRASE_LENGTH}자까지)
          <textarea
            id={ADD_PHRASE_ID}
            className={`${inputClass} min-h-20`}
            value={phrase}
            onChange={(e) => setPhrase(e.target.value)}
            placeholder="예: 메일 주소, 회사 주소"
          />
        </label>
        <div className="flex items-center gap-3">
          <button type="submit" className={buttonClass}>
            저장
          </button>
          {message && (
            <span
              role={message.ok ? "status" : "alert"}
              className={`text-sm ${message.ok ? "text-green-600" : "text-red-600"}`}
            >
              {message.text}
            </span>
          )}
        </div>
        {full && !message && <p className="text-sm text-red-600">{MESSAGES.tooMany}</p>}
      </form>
    </section>
  );
}

// ③ 내 약어 목록: 알파벳순, 고치기·지우기
function ListSection({
  list,
  loaded,
  onUpdate,
  onRemove,
}: {
  list: Shortcut[];
  loaded: boolean;
  onUpdate: (oldAbbr: string, abbr: string, phrase: string) => string | null;
  onRemove: (abbr: string) => string | null;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  function remove(abbr: string) {
    if (!window.confirm(`'${abbr}' 약어를 정말 지울까요?`)) return;
    setError(onRemove(abbr));
  }

  return (
    <section className={sectionClass} aria-labelledby="list-title">
      <h2 id="list-title" className="mb-3 text-lg font-semibold">
        내 약어 목록
      </h2>
      {error && (
        <p role="alert" className="mb-2 text-sm text-red-600">
          {error}
        </p>
      )}
      {loaded && list.length === 0 && (
        <p className="text-sm text-zinc-500">아직 저장한 약어가 없습니다.</p>
      )}
      <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
        {list.map((s) =>
          editing === s.abbr ? (
            <EditRow
              key={s.abbr}
              item={s}
              onCancel={() => setEditing(null)}
              onSave={(a, p) => {
                const err = onUpdate(s.abbr, a, p);
                if (!err) setEditing(null);
                return err;
              }}
            />
          ) : (
            <li key={s.abbr} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-start">
              <code className="w-28 shrink-0 font-mono font-semibold text-blue-700 dark:text-blue-400">
                {s.abbr}
              </code>
              <span className="flex-1 whitespace-pre-wrap break-all text-sm">{s.phrase}</span>
              <span className="flex shrink-0 gap-2">
                <button
                  type="button"
                  className={subButtonClass}
                  onClick={() => {
                    setError(null);
                    setEditing(s.abbr);
                  }}
                >
                  고치기
                </button>
                <button type="button" className={subButtonClass} onClick={() => remove(s.abbr)}>
                  지우기
                </button>
              </span>
            </li>
          ),
        )}
      </ul>
    </section>
  );
}

function EditRow({
  item,
  onSave,
  onCancel,
}: {
  item: Shortcut;
  onSave: (abbr: string, phrase: string) => string | null;
  onCancel: () => void;
}) {
  const [abbr, setAbbr] = useState(item.abbr);
  const [phrase, setPhrase] = useState(item.phrase);
  const [error, setError] = useState<string | null>(null);

  return (
    <li className="flex flex-col gap-2 py-3">
      <input
        className={inputClass}
        value={abbr}
        onChange={(e) => setAbbr(e.target.value)}
        aria-label="약어 고치기"
        autoCapitalize="off"
        spellCheck={false}
      />
      <textarea
        className={`${inputClass} min-h-20`}
        value={phrase}
        onChange={(e) => setPhrase(e.target.value)}
        aria-label="문구 고치기"
      />
      <div className="flex items-center gap-2">
        <button type="button" className={buttonClass} onClick={() => setError(onSave(abbr, phrase))}>
          고친 내용 저장
        </button>
        <button type="button" className={subButtonClass} onClick={onCancel}>
          취소
        </button>
        {error && (
          <span role="alert" className="text-sm text-red-600">
            {error}
          </span>
        )}
      </div>
    </li>
  );
}
