import { useCallback, useEffect, useMemo, useRef, useState } from "react";

/** 이탈 종류: 전체 화면을 풀었음 / 다른 탭·창으로 벗어났음 */
export type AwayKind = "fullscreen" | "visibility";

/** 이탈 한 번의 기록. 돌아오기 전이면 returnedAt 이 없다 */
export interface AwayRecord {
  kind: AwayKind;
  leftAt: number;
  returnedAt?: number;
}

/**
 * 전체 화면 풀이와 이탈 기록.
 * - 전체 화면은 학생이 버튼을 눌러야만 들어간다 (브라우저 정책 + 권유 방식).
 * - 직접 들어간 뒤 ESC 등으로 풀면 "전체 화면 해제"로 기록한다.
 * - 다른 탭·창으로 벗어나면 "화면 이탈"로 기록한다.
 * - 기록은 교수 참고용이며 점수에는 쓰지 않는다. 서버 저장 API가 생기면 records 를 보낸다.
 */
export function useFullscreenGuard(
  enabled: boolean,
  /** 이탈했다가 돌아왔을 때 호출 (예: 안내 토스트) */
  onReturn?: (r: AwayRecord) => void,
) {
  const supported =
    typeof document !== "undefined" &&
    document.fullscreenEnabled === true &&
    typeof document.documentElement.requestFullscreen === "function";

  const [isFullscreen, setIsFullscreen] = useState(false);
  const [records, setRecords] = useState<AwayRecord[]>([]);
  const [now, setNow] = useState(() => Date.now());
  /** 브라우저가 전체 화면 진입을 거절했는지 (다시 시도하면 지워진다) */
  const [enterFailed, setEnterFailed] = useState(false);
  /** 학생이 전체 화면으로 풀기를 시작했는지 (처음 들어가기 전의 해제는 기록하지 않는다) */
  const active = useRef(false);
  /** 우리 쪽 버튼으로 직접 나간 경우는 이탈로 세지 않는다 */
  const selfExit = useRef(false);
  const recordsRef = useRef<AwayRecord[]>([]);
  const onReturnRef = useRef(onReturn);
  useEffect(() => {
    onReturnRef.current = onReturn;
    recordsRef.current = records;
  });

  const open = useCallback((kind: AwayKind) => {
    if (recordsRef.current.some((r) => r.kind === kind && r.returnedAt === undefined))
      return;
    recordsRef.current = [
      ...recordsRef.current,
      { kind, leftAt: Date.now() },
    ];
    setRecords(recordsRef.current);
  }, []);
  const close = useCallback((kind: AwayKind) => {
    const target = recordsRef.current.find(
      (r) => r.kind === kind && r.returnedAt === undefined,
    );
    if (!target) return;
    const done = { ...target, returnedAt: Date.now() };
    recordsRef.current = recordsRef.current.map((r) =>
      r === target ? done : r,
    );
    setRecords(recordsRef.current);
    // 전체 화면 해제 → 다시 들어간 경우는 안내 없이 기록만 닫는다
    if (kind === "visibility") onReturnRef.current?.(done);
  }, []);

  useEffect(() => {
    if (!enabled) return;
    const onFullscreen = () => {
      const on = document.fullscreenElement !== null;
      setIsFullscreen(on);
      if (on) {
        setEnterFailed(false);
        return close("fullscreen");
      }
      if (!active.current) return;
      if (selfExit.current) {
        selfExit.current = false;
        active.current = false;
        return;
      }
      open("fullscreen");
    };
    // 다른 탭으로 가거나(visibilitychange), 다른 프로그램 창으로 넘어가면(blur) 이탈
    const onVisibility = () =>
      document.hidden ? open("visibility") : close("visibility");
    const onBlur = () => open("visibility");
    const onFocus = () => close("visibility");
    document.addEventListener("fullscreenchange", onFullscreen);
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", onBlur);
    window.addEventListener("focus", onFocus);
    return () => {
      document.removeEventListener("fullscreenchange", onFullscreen);
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", onBlur);
      window.removeEventListener("focus", onFocus);
    };
  }, [enabled, open, close]);

  /** 화면을 떠나면 전체 화면도 풀어 준다 (이탈로 세지 않음) */
  useEffect(
    () => () => {
      if (document.fullscreenElement) {
        selfExit.current = true;
        void document.exitFullscreen().catch(() => {});
      }
    },
    [],
  );

  const awayNow = records.some((r) => r.returnedAt === undefined);
  useEffect(() => {
    if (!awayNow) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [awayNow]);

  const enter = useCallback(async () => {
    if (!supported) return;
    setEnterFailed(false);
    try {
      active.current = true;
      await document.documentElement.requestFullscreen();
    } catch {
      active.current = false; // 브라우저가 거절한 경우
      setEnterFailed(true);
    }
  }, [supported]);

  const exit = useCallback(async () => {
    if (!document.fullscreenElement) return;
    selfExit.current = true;
    await document.exitFullscreen().catch(() => {});
  }, []);

  /**
   * 학생에게 보여 주는 합계. 이벤트별 기록(records)은 그대로 두고,
   * 시간이 겹치는 기록(예: 탭을 바꾸다 전체 화면까지 풀린 경우)은 한 번의 이탈로 합친다.
   * 누적 시간도 겹치는 구간은 한 번만 센다.
   */
  const summary = useMemo(() => {
    const spans = records
      .map((r) => ({ start: r.leftAt, end: r.returnedAt ?? now }))
      .sort((a, b) => a.start - b.start);
    let count = 0;
    let totalMs = 0;
    let curEnd = -Infinity;
    for (const { start, end } of spans) {
      if (start > curEnd) {
        count += 1;
        totalMs += end - start;
        curEnd = end;
      } else if (end > curEnd) {
        totalMs += end - curEnd;
        curEnd = end;
      }
    }
    return { count, totalMs };
  }, [records, now]);

  return {
    supported,
    isFullscreen,
    /** 전체 화면 진입을 브라우저가 거절한 상태 */
    enterFailed,
    /** 전체 화면으로 풀기를 시작했는데 지금은 풀려 있는 상태 */
    fullscreenLost:
      records.some((r) => r.kind === "fullscreen" && r.returnedAt === undefined),
    records,
    ...summary,
    enter,
    exit,
  };
}

/** 123456ms → "2분 3초" */
export function formatAway(ms: number) {
  const s = Math.round(ms / 1000);
  return s >= 60 ? `${Math.floor(s / 60)}분 ${s % 60}초` : `${s}초`;
}
