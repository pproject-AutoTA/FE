import {
  useRef,
  type ClipboardEvent,
  type DragEvent,
  type ReactNode,
} from "react";

/* ============ CodeEditor ============ */
export interface CodeEditorProps {
  value: string;
  onChange: (v: string) => void;
  /** FLAG가 걸린 줄(1부터) — 제출 직후 강조 */
  flagLines?: number[];
  filename?: string;
  language?: string;
  ariaLabel?: string;
  readOnly?: boolean;
  minLines?: number;
  /** 한 번에 보여 주는 줄 수. 넘는 내용은 본문에서 스크롤한다. */
  visibleLines?: number;
  compact?: boolean;
  /** 편집기 맨 아래 상태 줄 (예: "저장됨", "Spaces: 4 · UTF-8") */
  footer?: ReactNode;
  /**
   * true면 편집기 밖에서 복사한 글은 붙여넣을 수 없다.
   * 편집기 안에서 복사·잘라낸 글을 편집기 안에 붙여넣거나 끌어 옮기는 건 된다.
   */
  blockExternalPaste?: boolean;
  /** 붙여넣기·끌어놓기를 막았을 때 호출 (예: 안내 토스트) */
  onPasteBlocked?: () => void;
  /** 붙여넣기·끌어놓기를 시도할 때마다 호출한다. 막은 경우는 blocked가 true (과정 기록 수집용) */
  onPasteAttempt?: (info: { chars: number; blocked: boolean }) => void;
}
/** 줄바꿈 표기(\r\n)가 달라도 같은 글로 비교한다 */
const norm = (s: string) => s.replace(/\r\n/g, "\n");
const EDITOR_LAYOUT = {
  default: {
    lineHeight: 31, padding: 20, header: "px-7 py-5", gap: "gap-2.5", dot: "size-3.5",
    chip: "px-3.5 py-[9px] text-sm", text: "text-[19px]", gutter: "pr-[22px] pl-7", end: "pr-7",
  },
  compact: {
    lineHeight: 22, padding: 12, header: "px-4 py-2", gap: "gap-1.5", dot: "size-2.5",
    chip: "px-2 py-1 text-xs", text: "text-sm", gutter: "pr-3 pl-4", end: "pr-4",
  },
} as const;
export function CodeEditor({
  value,
  onChange,
  flagLines = [],
  filename = "main.py",
  language = "Python 3.12",
  ariaLabel = "Python 코드 입력",
  readOnly,
  minLines = 16,
  visibleLines,
  compact,
  footer,
  blockExternalPaste,
  onPasteBlocked,
  onPasteAttempt,
}: CodeEditorProps) {
  const ref = useRef<HTMLTextAreaElement>(null);
  /** 편집기 안에서 마지막으로 복사·잘라낸·끌기 시작한 글 (화면에 다시 그릴 필요가 없어 ref) */
  const inner = useRef({ clip: "", drag: "" });
  const selected = (t: HTMLTextAreaElement) =>
    t.value.slice(t.selectionStart, t.selectionEnd);
  const rememberClip = (e: ClipboardEvent<HTMLTextAreaElement>) => {
    const text = selected(e.currentTarget);
    if (text) inner.current.clip = text;
  };
  const guard = (
    e: ClipboardEvent<HTMLTextAreaElement> | DragEvent<HTMLTextAreaElement>,
    text: string,
    known: string,
  ) => {
    if (readOnly || !text) return;
    // 편집기 안에서 온 글은 차단이 켜져 있어도 막지 않는다
    const blocked =
      !!blockExternalPaste && !(known && norm(text) === norm(known));
    onPasteAttempt?.({ chars: norm(text).length, blocked });
    if (!blocked) return;
    e.preventDefault();
    onPasteBlocked?.();
  };
  const lines = Math.max(value.split("\n").length, visibleLines ?? minLines);
  const layout = EDITOR_LAYOUT[compact ? "compact" : "default"];
  const { lineHeight, padding } = layout;
  const chip = `rounded-md border border-white/8 bg-code-chip leading-none font-medium text-[#CDD5E7] ${layout.chip}`;
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-code-bg text-code-text">
      <div className={`flex items-center justify-between border-b border-white/6 ${layout.header}`}>
        <span className={`flex ${layout.gap}`} aria-hidden>
          <span className={`rounded-full bg-[#EF6B6B] ${layout.dot}`} />
          <span className={`rounded-full bg-[#E7B84F] ${layout.dot}`} />
          <span className={`rounded-full bg-[#4BBB77] ${layout.dot}`} />
        </span>
        <span className={`flex ${layout.gap}`}>
          <span className={chip}>{language}</span>
          <span className={chip}>{filename}</span>
        </span>
      </div>
      <div style={{ paddingBlock: padding }}>
        <div
          className={visibleLines === undefined ? undefined : "overflow-y-auto"}
          style={visibleLines === undefined ? undefined : { height: visibleLines * lineHeight }}
        >
          <div
            className={`relative flex font-mono font-normal ${layout.text}`}
            style={{ height: lines * lineHeight, lineHeight: `${lineHeight}px` }}
          >
            {flagLines.map((n) => (
              <div
                key={n}
                aria-hidden
                className="absolute inset-x-0 bg-[rgba(255,176,64,.18)]"
                style={{ top: (n - 1) * lineHeight, height: lineHeight }}
              />
            ))}
            <div
              aria-hidden
              className={`relative text-right text-code-no ${layout.gutter}`}
            >
              {Array.from({ length: lines }, (_, i) => (
                <div key={i} style={{ height: lineHeight }}>
                  {i + 1}
                </div>
              ))}
            </div>
            <textarea
              ref={ref}
              value={value}
              readOnly={readOnly}
              spellCheck={false}
              aria-label={ariaLabel}
              onChange={(e) => onChange(e.target.value)}
              onCopy={blockExternalPaste ? rememberClip : undefined}
              onCut={blockExternalPaste ? rememberClip : undefined}
              onPaste={(e) =>
                guard(e, e.clipboardData.getData("text"), inner.current.clip)
              }
              onDragStart={(e) => {
                if (blockExternalPaste)
                  inner.current.drag = selected(e.currentTarget);
              }}
              onDrop={(e) => {
                guard(e, e.dataTransfer.getData("text"), inner.current.drag);
                inner.current.drag = ""; // 놓은 뒤에는 기억을 지운다
              }}
              onDragEnd={() => {
                inner.current.drag = ""; // 취소하거나 밖에 놓은 경우도 지운다
              }}
              onKeyDown={(e) => {
                if (readOnly || e.key !== "Tab") return;
                e.preventDefault();
                const t = e.currentTarget,
                  s = t.selectionStart;
                onChange(value.slice(0, s) + "    " + value.slice(t.selectionEnd));
                requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
              }}
              className={`relative m-0 flex-1 resize-none overflow-hidden border-0 bg-transparent py-0 pl-0 text-inherit outline-none whitespace-pre [font:inherit] ${layout.end}`}
              style={{ lineHeight: `${lineHeight}px` }}
            />
          </div>
        </div>
      </div>
      {footer && (
        <div className="flex items-center justify-between border-t border-white/6 px-7 py-4 text-xs leading-4 text-code-no">
          {footer}
        </div>
      )}
    </div>
  );
}
