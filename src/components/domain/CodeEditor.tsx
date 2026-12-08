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
  readOnly?: boolean;
  minLines?: number;
  /** 편집기 맨 아래 상태 줄 (예: "저장됨", "Spaces: 4 · UTF-8") */
  footer?: ReactNode;
  /**
   * true면 편집기 밖에서 복사한 글은 붙여넣을 수 없다.
   * 편집기 안에서 복사·잘라낸 글을 편집기 안에 붙여넣거나 끌어 옮기는 건 된다.
   */
  blockExternalPaste?: boolean;
  /** 붙여넣기·끌어놓기를 막았을 때 호출 (예: 안내 토스트) */
  onPasteBlocked?: () => void;
}
/** 줄바꿈 표기(\r\n)가 달라도 같은 글로 비교한다 */
const norm = (s: string) => s.replace(/\r\n/g, "\n");
const LH = 31; // 줄 높이 (px) — 줄 수에 따라 계산하는 값이라 style 로 전달
const PAD = 20; // 위아래 안쪽 여백 (px) — 위 py-5 와 같은 값
export function CodeEditor({
  value,
  onChange,
  flagLines = [],
  filename = "main.py",
  language = "Python 3.12",
  readOnly,
  minLines = 16,
  footer,
  blockExternalPaste,
  onPasteBlocked,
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
    if (!blockExternalPaste || readOnly || !text) return;
    if (known && norm(text) === norm(known)) return; // 편집기 안에서 온 글
    e.preventDefault();
    onPasteBlocked?.();
  };
  const lines = Math.max(value.split("\n").length, minLines);
  return (
    <div className="flex flex-col overflow-hidden rounded-2xl bg-code-bg text-code-text">
      <div className="flex items-center justify-between border-b border-white/6 px-7 py-5">
        <span className="flex gap-2.5" aria-hidden>
          <span className="size-3.5 rounded-full bg-[#EF6B6B]" />
          <span className="size-3.5 rounded-full bg-[#E7B84F]" />
          <span className="size-3.5 rounded-full bg-[#4BBB77]" />
        </span>
        <span className="flex gap-2.5">
          <span className="rounded-md border border-white/8 bg-code-chip px-3.5 py-[9px] text-sm leading-none font-medium text-[#CDD5E7]">
            {language}
          </span>
          <span className="rounded-md border border-white/8 bg-code-chip px-3.5 py-[9px] text-sm leading-none font-medium text-[#CDD5E7]">
            {filename}
          </span>
        </span>
      </div>
      <div
        className="relative box-content flex py-5 font-mono text-[19px] leading-[31px] font-normal"
        style={{ height: lines * LH }}
      >
        {flagLines.map((n) => (
          <div
            key={n}
            aria-hidden
            className="absolute inset-x-0 bg-[rgba(255,176,64,.18)]"
            style={{ top: PAD + (n - 1) * LH, height: LH }}
          />
        ))}
        <div
          aria-hidden
          className="relative pr-[22px] pl-7 text-right text-code-no"
        >
          {Array.from({ length: lines }, (_, i) => (
            <div key={i} style={{ height: LH }}>
              {i + 1}
            </div>
          ))}
        </div>
        <textarea
          ref={ref}
          value={value}
          readOnly={readOnly}
          spellCheck={false}
          aria-label="Python 코드 입력"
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
            if (e.key !== "Tab") return;
            e.preventDefault();
            const t = e.currentTarget,
              s = t.selectionStart;
            onChange(value.slice(0, s) + "    " + value.slice(t.selectionEnd));
            requestAnimationFrame(() => t.setSelectionRange(s + 4, s + 4));
          }}
          className="relative m-0 flex-1 resize-none overflow-hidden border-0 bg-transparent py-0 pr-7 pl-0 text-inherit outline-none whitespace-pre [font:inherit]"
          style={{ lineHeight: `${LH}px` }}
        />
      </div>
      {footer && (
        <div className="flex items-center justify-between border-t border-white/6 px-7 py-4 text-xs leading-4 text-code-no">
          {footer}
        </div>
      )}
    </div>
  );
}
