// 첫 화면: 단축어 도우미 한 장으로 구성한다(PRD 6번 '화면은 1장').
import ShortcutHelper from "./shortcut-helper";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col bg-zinc-50 dark:bg-black">
      <ShortcutHelper />
    </main>
  );
}
