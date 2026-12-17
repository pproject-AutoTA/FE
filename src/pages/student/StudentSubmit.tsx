import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  ChevronRight,
  Clock,
  History,
  Maximize2,
  Play,
} from "lucide-react";
import { Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  Badge,
  Banner,
  Button,
  Card,
  CodeEditor,
  ConfirmModal,
  EmptyState,
  CodeBlock,
  MetaStats,
  SampleIO,
  Skeleton,
  SubmissionStatusBadge,
  Tabs,
  useToast,
} from "../../components";
import { errorMessage } from "../../api/client";
import { getUser } from "../../auth/storage";
import { reportAway, type AwayType } from "../../api/away";
import { listCourseAssignments } from "../../api/courses";
import { getProblem, listMySubmissions } from "../../api/problems";
import { getMySubmission, submitCode } from "../../api/submissions";
import type { ProblemDetailData, SubmissionSummary } from "../../api/types";
import { useLoad } from "../../api/useLoad";
import { FEATURES } from "../../features";
import { useStudentCourseData } from "./courseData";
import { resolveExamRules, type ExamRules } from "./examRules";
import {
  formatDateTime,
  isClosed,
  submissionLabel,
  toUiStatus,
} from "./format";
import { RunResultPanel } from "./RunResultPanel";
import { useActivityTracker } from "./useActivityTracker";
import { useCodeRun } from "./useCodeRun";
import { formatAway, useFullscreenGuard } from "./useFullscreenGuard";

/** 문장 안에 끼워 넣는 작은 코드 표시 */
const Code = ({ children }: { children: string }) => (
  <code className="mx-0.5 rounded-md bg-blue-50 px-2 py-0.5 font-mono text-sm text-blue-600">
    {children}
  </code>
);

/** 백틱(`)으로 감싼 부분을 작은 코드 표시로 바꿔서 보여준다 */
const Rich = ({ text }: { text: string }) => (
  <>
    {text
      .split(/`([^`]+)`/)
      .map((part, i) => (i % 2 ? <Code key={i}>{part}</Code> : part))}
  </>
);

const heading = "m-0 mb-3 text-lg leading-7 font-medium";
const body = "m-0 text-[15px] leading-7 text-fg-secondary";

const TEMPLATE = "# 여기에 코드를 작성하세요\n";

/**
 * 임시 저장은 서버 API가 없어서 이 브라우저에만 저장한다.
 * 같은 PC를 여러 학생이 쓸 수 있어서 키에 사용자 ID와 문제 ID를 함께 넣는다.
 * (예전에 문제 ID만 쓰던 키는 다른 학생의 코드일 수 있어 읽지 않는다)
 */
const draftKey = (userId: number, problemId: number) =>
  `autota.draft.${userId}.${problemId}`;
const readDraft = (userId: number | null, problemId: number) => {
  if (userId === null) return null;
  try {
    return localStorage.getItem(draftKey(userId, problemId));
  } catch {
    return null;
  }
};
/** 저장했으면 true */
const writeDraft = (userId: number | null, problemId: number, code: string) => {
  if (userId === null) return false;
  try {
    localStorage.setItem(draftKey(userId, problemId), code);
    return true;
  } catch {
    /* 저장이 막힌 브라우저에서는 건너뛴다 */
    return false;
  }
};
const clearDraft = (userId: number | null, problemId: number) => {
  if (userId === null) return;
  try {
    localStorage.removeItem(draftKey(userId, problemId));
  } catch {
    /* noop */
  }
};

/** 주소의 ?problem=문제ID 로 문제를 불러온다. 문제가 정해지지 않았으면 마감 전 문제로 보낸다 */
export function StudentSubmit() {
  const [params] = useSearchParams();
  if (params.get("problem") === null) return <PickProblem />;
  const id = Number(params.get("problem"));
  if (!Number.isInteger(id) || id <= 0)
    return <LoadFailed description="목록에서 문제를 다시 선택해 주세요." />;
  // key: 문제가 바뀌면 편집기·탭 상태를 새로 시작한다
  return <SubmitLoader key={id} id={id} />;
}

/** 사이드바의 "코드 제출"처럼 문제 없이 들어오면, 마감 전 첫 문제의 제출 화면으로 보낸다 */
function PickProblem() {
  const navigate = useNavigate();
  const { data, error } = useStudentCourseData();
  if (error) return <LoadFailed description={errorMessage(error)} />;
  if (!data)
    return (
      <div className="grid gap-5" aria-busy>
        <Skeleton width="40%" height={48} />
        <Skeleton height={520} />
      </div>
    );
  const target = data.problems.find((p) => !p.closed);
  if (!target)
    return (
      <EmptyState
        title="제출할 수 있는 문제가 없어요"
        description="마감 전인 문제가 생기면 여기에서 제출할 수 있어요."
        action={
          <Button
            variant="secondary"
            onClick={() => navigate("/student/problems")}
          >
            문제 목록으로
          </Button>
        }
      />
    );
  return <Navigate to={`/student/submit?problem=${target.id}`} replace />;
}

function LoadFailed({ description, onRetry }: { description: string; onRetry?: () => void }) {
  const navigate = useNavigate();
  return (
    <EmptyState
      title="문제를 불러오지 못했어요"
      description={description}
      action={
        <Button
          variant="secondary"
          onClick={onRetry ?? (() => navigate("/student/problems"))}
        >
          {onRetry ? "다시 시도" : "문제 목록으로"}
        </Button>
      }
    />
  );
}

function SubmitLoader({ id }: { id: number }) {
  const [attempt, setAttempt] = useState(0);
  const { data, error, loading } = useLoad(async () => {
    // 제출 목록을 못 불러와도(서버에 제출 API가 배포되기 전 등) 문제 화면은 열어 준다.
    // 이때 history는 빈 배열이 아니라 null이다. 제출 0건과 조회 실패를 구분하기 위해서다
    const [problem, history] = await Promise.all([
      getProblem(id),
      listMySubmissions(id).catch((): SubmissionSummary[] | null => null),
    ]);
    // 마지막으로 낸 코드는 제출 상세에만 들어 있어서 따로 불러온다. 못 불러와도 화면은 연다
    let lastCode: string | null = null;
    if (history && history[0]) {
      try {
        lastCode = (await getMySubmission(history[0].id)).code;
      } catch {
        lastCode = null;
      }
    }
    let rules = resolveExamRules(problem);
    if (!rules) {
      const assignments = await listCourseAssignments(problem.courseId);
      rules = resolveExamRules(problem, assignments.find((a) => a.id === problem.assignmentId));
    }
    if (!rules) throw new Error("과제의 제출 정책을 확인할 수 없어요.");
    return { problem, history, lastCode, rules };
  }, [id, attempt]);

  if (error) return <LoadFailed description={errorMessage(error)} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!data)
    return (
      <div className="grid gap-5" aria-busy>
        <Skeleton width="40%" height={48} />
        <Skeleton height={84} />
        <Skeleton height={520} />
      </div>
    );
  return (
    <SubmitView
      problem={data.problem}
      history={data.history}
      lastCode={data.lastCode}
      rules={data.rules}
      retrying={loading}
      onRetry={() => setAttempt((n) => n + 1)}
    />
  );
}

function SubmitView({
  problem,
  history,
  lastCode,
  rules,
  retrying,
  onRetry,
}: {
  problem: ProblemDetailData;
  /** null이면 제출 이력을 불러오지 못한 것이다 (제출 0건이면 빈 배열) */
  history: SubmissionSummary[] | null;
  lastCode: string | null;
  /** 교수가 이 과제에 정한 응시 제한 설정 */
  rules: ExamRules;
  retrying: boolean;
  onRetry: () => void;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [tab, setTab] = useState("problem");
  const [saved, setSaved] = useState(true);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const tracker = useActivityTracker();
  /** 제출 전 코드 실행 (SUB-08). 제출 이력·성적에 남지 않는다 */
  const codeRun = useCodeRun(problem.id);
  /** pytest 방식 문제: 서버가 코드 실행(Run)을 지원하지 않고(RUN-003), 입출력 예시 대신 공개 테스트 파일을 보여 준다 */
  const isPytest = problem.judgeMode === "PYTEST";

  const userId = getUser()?.id ?? null;
  /** 이력 조회에 실패하면 이미 제출했는지 알 수 없다 */
  const historyFailed = history === null;
  const list = history ?? [];

  // history는 최신순이라 첫 항목이 가장 최근 제출이다
  const latest = list[0];
  const status = latest ? toUiStatus(latest.status) : "NONE";
  const closed = isClosed(problem.dueAt);
  const pending = status === "QUEUED" || status === "RUNNING";
  const failed = status === "FAILED";
  /**
   * 마감 전이고, 아직 안 냈거나 재제출이 되는 문제면 코드를 수정·제출할 수 있다.
   * 재제출이 막힌 문제도 직전 제출이 FAILED(채점 시스템 실패)면 다시 낼 수 있다.
   */
  const editable = !closed && (!latest || problem.resubmitAllowed || failed);
  /** 문제 영역의 복사·잘라내기·우클릭 메뉴·끌기를 막는다 */
  const blockProblemCopy = (e: { preventDefault: () => void }) => {
    e.preventDefault();
  };
  /** 붙여넣기 차단이 켜진 과제에서, 제출할 수 있는 동안만 막는다 */
  const blockCopy = editable && rules.pasteBlocked;
  /** 이미 낸 적이 있는데 다시 내는 경우 */
  const isResubmit = editable && !!latest;
  /** 이력을 확인하지 못했으면 제출 가능 여부를 알 수 없어서 제출 버튼을 막는다 */
  const canSubmit = editable && !historyFailed;

  const initialCode = () =>
    editable
      ? (readDraft(userId, problem.id) ?? lastCode ?? TEMPLATE)
      : (lastCode ?? "# 제출한 코드가 없어요\n");
  const [code, setCode] = useState(initialCode);
  // 이력을 다시 불러와 상태가 확인되면, 아직 수정하지 않았을 때만 편집기를 그 상태에 맞춰 바꾼다
  const touched = useRef(false);
  useEffect(() => {
    if (!touched.current) setCode(initialCode());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [history, lastCode]);

  /** 제목 옆 상태 배지 (채점 실패는 아래 안내로 알린다) */
  const badgeStatus = status === "NONE" || status === "FAILED" ? null : status;

  /** 전체화면 필수이거나 과정 기록을 수집하는 과제에서만 이탈을 감지·기록한다 */
  const watching = rules.fullscreenRequired || rules.activityLogged;
  /** 과제 정책에 따라 이탈·복귀를 서버에 알린다 */
  const sendAway = (type: AwayType) => {
    if (FEATURES.awayReport && watching) void reportAway(problem.id, type);
  };
  const guard = useFullscreenGuard(
    editable && watching,
    (r) =>
      toast(
        "info",
        `화면을 벗어났다가 돌아왔어요 (${formatAway((r.returnedAt ?? r.leftAt) - r.leftAt)}).\n이탈 기록이 남아요.`,
      ),
    sendAway,
  );
  /** 전체화면 필수 과제는 전체 화면이 아니면 코드를 입력할 수 없다 (지원하는 브라우저에서) */
  const locked =
    rules.fullscreenRequired &&
    guard.supported &&
    editable &&
    !guard.isFullscreen;

  /** 제출 상태에 따라 맨 위에 보이는 안내 */
  const banner = (() => {
    if (historyFailed && !closed)
      return {
        type: "warning" as const,
        title: "제출 이력을 불러오지 못했어요",
        text: "이미 제출했는지 확인할 수 없어서 제출 버튼을 잠시 막았어요. 이력을 다시 불러온 뒤 제출해 주세요. 코드는 계속 작성하고 임시 저장할 수 있어요.",
      };
    if (status === "QUEUED")
      return {
        type: "info" as const,
        title: "채점 대기 중",
        text: problem.resubmitAllowed
          ? "제출한 코드가 채점 순서를 기다리고 있어요. 코드를 수정해 다시 제출할 수도 있어요."
          : "제출한 코드가 채점 순서를 기다리고 있어요. 곧 채점이 시작돼요.",
      };
    if (status === "RUNNING")
      return {
        type: "info" as const,
        title: "채점 중",
        text: problem.resubmitAllowed
          ? "테스트케이스를 실행하고 있어요. 코드를 수정해 다시 제출할 수도 있어요."
          : "테스트케이스를 실행하고 있어요. 채점이 끝나면 결과를 확인할 수 있어요.",
      };
    if (closed)
      return {
        type: "warning" as const,
        title: "마감된 문제",
        text: historyFailed
          ? "제출 기간이 끝나 더 이상 제출할 수 없어요. 제출 이력은 불러오지 못했어요."
          : !latest
            ? "제출 기간이 끝나 더 이상 제출할 수 없어요."
            : "제출 기간이 끝났어요. 제출한 코드는 확인만 할 수 있어요.",
      };
    if (failed)
      return {
        type: "warning" as const,
        title: "채점 실패",
        text: "채점 시스템 문제로 채점하지 못했어요. 학생 잘못이 아니니 다시 제출해 주세요. 제출 횟수에는 세지 않아요.",
      };
    if (status === "DONE")
      return {
        type: "info" as const,
        title: `채점 완료 · ${latest?.passedCount ?? 0} / ${latest?.totalCount ?? 0} 통과`,
        text: problem.resubmitAllowed
          ? "마감 전까지 다시 제출할 수 있으며, 마지막 제출이 성적에 반영돼요."
          : "이 문제는 한 번만 제출할 수 있어서 다시 제출할 수 없어요.",
      };
    return {
      type: "info" as const,
      title: problem.resubmitAllowed ? "재제출 가능" : "한 번만 제출",
      text: problem.resubmitAllowed
        ? "마감 전까지 다시 제출할 수 있으며, 마지막 제출이 성적에 반영돼요."
        : "이 문제는 한 번만 제출할 수 있어요. 제출 전에 코드를 꼭 확인하세요.",
    };
  })();

  const save = () => {
    // 임시 저장 API는 없어서 이 브라우저에만 저장한다
    if (!writeDraft(userId, problem.id, code))
      return toast(
        "error",
        "임시 저장하지 못했어요. 브라우저 저장 설정을 확인해 주세요.",
      );
    setSaved(true);
    toast("success", "임시 저장했어요. 이 브라우저에만 저장돼요.");
  };

  const openConfirm = () => {
    if (!canSubmit) return;
    if (!code.trim()) return toast("error", "코드를 입력해 주세요.");
    setConfirmOpen(true);
  };

  const submit = async () => {
    setSubmitting(true);
    try {
      // 과정 기록 수집이 켜진 과제에서만 입력 지표를 함께 보낸다 (없어도 제출은 받는다)
      const activity = rules.activityLogged ? tracker.snapshot(code) : undefined;
      const res = await submitCode(problem.id, code, activity);
      clearDraft(userId, problem.id);
      setConfirmOpen(false);
      toast("success", "코드를 제출했어요. 채점이 시작됩니다.");
      // 방금 낸 제출의 결과 화면에서 채점이 끝날 때까지 자동으로 새로고침한다
      navigate(`/student/results/${res.id}`);
    } catch (err) {
      setConfirmOpen(false);
      toast("error", errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      {/* 경로 */}
      <nav
        aria-label="현재 위치"
        className="-mb-2 flex items-center gap-3.5 text-sm leading-5"
      >
        <button
          type="button"
          className="cursor-pointer border-0 bg-transparent p-0 text-blue-600 hover:underline"
          onClick={() => navigate("/student/problems")}
        >
          문제 목록
        </button>
        <ChevronRight
          size={16}
          strokeWidth={1.75}
          className="text-fg-tertiary"
          aria-hidden
        />
        <span className="text-fg-secondary">{problem.title}</span>
      </nav>

      {/* 제목 줄 */}
      <div className="flex items-center justify-between gap-6">
        <div className="flex items-center gap-5">
          <span className="grid h-[58px] w-[60px] flex-none place-items-center rounded-xl bg-navy-900 text-base font-bold text-white">
            {String(problem.id).padStart(2, "0")}
          </span>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="m-0 text-[34px] leading-[44px] font-medium tracking-[-.02em]">
                {problem.title}
              </h1>
              {badgeStatus && <SubmissionStatusBadge status={badgeStatus} />}
            </div>
            <div className="text-[15px] leading-6 text-fg-secondary">
              Python
            </div>
          </div>
        </div>
        <div className="flex items-center gap-6">
          <div className="flex items-center gap-2.5 text-sm leading-5 text-fg-secondary">
            <Clock size={20} strokeWidth={1.75} aria-hidden />
            마감{" "}
            <strong className="font-bold text-fg">
              {formatDateTime(problem.dueAt)}
            </strong>
          </div>
          {rules.fullscreenRequired &&
            guard.supported &&
            editable &&
            !guard.isFullscreen && (
            <Button variant="secondary" onClick={guard.enter}>
              <Maximize2 size={20} strokeWidth={1.75} aria-hidden />
              전체 화면으로 풀기
            </Button>
          )}
          <Button variant="secondary" onClick={save} disabled={!editable}>
            임시 저장
          </Button>
          {historyFailed && (
            <Button variant="secondary" onClick={onRetry} disabled={retrying}>
              이력 다시 불러오기
            </Button>
          )}
          <Button onClick={openConfirm} disabled={!canSubmit}>
            {isResubmit ? "다시 제출" : "코드 제출"}
            <ArrowRight size={20} strokeWidth={1.75} />
          </Button>
        </div>
      </div>

      {/* 재제출 안내 */}
      <Banner
        type={banner.type}
        title={banner.title}
        icon={<History size={26} strokeWidth={1.75} aria-hidden />}
      >
        {banner.text}
      </Banner>

      {/* 전체 화면 진입 실패 안내 */}
      {guard.enterFailed && !guard.isFullscreen && (
        <Banner type="warning" title="전체 화면으로 들어가지 못했어요">
          <span className="grid justify-items-start gap-3">
            <span>
              브라우저가 전체 화면을 허용하지 않았어요. 잠시 후 다시 시도해 주세요.
            </span>
            <Button variant="secondary" onClick={guard.enter}>
              다시 시도
            </Button>
          </span>
        </Banner>
      )}

      {/* 전체 화면 해제 안내: 점수에는 반영되지 않고 교수에게 참고용으로만 보인다 */}
      {guard.fullscreenLost && (
        <Banner type="warning" title="전체 화면이 해제되었어요">
          <span className="grid justify-items-start gap-3">
            <span>
              해제 기록이 교수에게 참고용으로 남아요.
              {guard.count > 0 &&
                ` (이탈 ${guard.count}회 · ${formatAway(guard.totalMs)})`}
            </span>
            <Button variant="secondary" onClick={guard.enter}>
              다시 전체 화면
            </Button>
          </span>
        </Banner>
      )}

      <div className="grid grid-cols-[5fr_7fr] items-start gap-[22px]">
        {/* 문제 영역: 문제 설명과 예제 입출력을 복사하지 못하게 한다 (제출할 수 있는 동안) */}
        <div
          className={`relative ${blockCopy ? "select-none" : ""}`}
          onCopy={blockCopy ? blockProblemCopy : undefined}
          onCut={blockCopy ? blockProblemCopy : undefined}
          onContextMenu={blockCopy ? blockProblemCopy : undefined}
          onDragStart={blockCopy ? blockProblemCopy : undefined}
        >
        {/* 문제 / 제출 현황 */}
        <Card>
          <Tabs
            variant="line"
            active={tab}
            onChange={setTab}
            items={[
              { value: "problem", label: "문제" },
              { value: "history", label: "제출 현황" },
            ]}
          />

          {tab === "problem" ? (
            <div className="grid gap-7 pt-7">
              <section>
                <h3 className={heading}>문제 설명</h3>
                {problem.description.split("\n\n").map((para, i) => (
                  <p key={i} className={`${body} ${i > 0 ? "mt-3" : ""}`}>
                    <Rich text={para} />
                  </p>
                ))}
              </section>

              <section>
                <h3 className={heading}>{isPytest ? "함수 인자" : "입력 형식"}</h3>
                <p className={body}>
                  <Rich text={problem.inputFormat} />
                </p>
              </section>

              <section>
                <h3 className={heading}>{isPytest ? "반환값" : "출력 형식"}</h3>
                <p
                  className={`${body} ${!isPytest && problem.testcases.length ? "mb-5" : ""}`}
                >
                  <Rich text={problem.outputFormat} />
                </p>
                {!isPytest && (
                  <div className="grid gap-4">
                    {problem.testcases.map((t) => (
                      <SampleIO
                        key={t.no}
                        input={t.input}
                        output={t.expectedOutput}
                      />
                    ))}
                  </div>
                )}
              </section>

              {isPytest && (
                <section>
                  <h3 className={heading}>공개 테스트 코드</h3>
                  <p className={`${body} mb-3`}>
                    제출한 코드는 solution.py로 저장되어 아래 테스트 함수로 채점돼요. 비공개 테스트는 마감 후에 결과를 볼 수 있어요.
                  </p>
                  {problem.publicTestCode ? (
                    <CodeBlock code={problem.publicTestCode} />
                  ) : (
                    <p className={body}>공개 테스트 코드가 없어요.</p>
                  )}
                </section>
              )}

              <MetaStats
                items={[
                  {
                    label: "시간 제한",
                    value: `${problem.timeLimitMs / 1000}초`,
                  },
                  {
                    label: "메모리 제한",
                    value: `${problem.memoryLimitMb} MB`,
                  },
                  {
                    label: isPytest ? "테스트 함수" : "테스트케이스",
                    value: `${problem.totalTestcaseCount}개`,
                  },
                ]}
              />
            </div>
          ) : historyFailed ? (
            <EmptyState
              title="제출 이력을 불러오지 못했어요"
              description="잠시 뒤 다시 불러와 주세요."
              action={
                <Button
                  variant="secondary"
                  onClick={onRetry}
                  disabled={retrying}
                >
                  다시 불러오기
                </Button>
              }
            />
          ) : list.length === 0 ? (
            <EmptyState
              title="아직 제출한 기록이 없어요"
              description="코드를 제출하면 여기에 결과가 쌓여요."
            />
          ) : (
            <div className="pt-4">
              {list.map((h, i) => (
                <button
                  key={h.id}
                  type="button"
                  onClick={() => navigate(`/student/results/${h.id}`)}
                  className="flex w-full cursor-pointer items-center justify-between border-0 border-b border-border bg-transparent py-5 text-left last:border-b-0 hover:bg-blue-25"
                >
                  <div className={h.isLatest ? "" : "text-fg-secondary"}>
                    {/* 가장 오래된 제출이 #1 */}
                    <strong className="text-base">#{list.length - i}</strong>
                    <span className="ml-3 text-[15px]">
                      {submissionLabel(h)}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs text-fg-secondary">
                      {formatDateTime(h.submittedAt)}
                    </span>
                    {h.status === "DONE" || h.status === "FAILED" ? (
                      h.isLatest && <Badge tone="info">최종 반영</Badge>
                    ) : (
                      <SubmissionStatusBadge
                        status={toUiStatus(h.status) as "QUEUED" | "RUNNING"}
                      />
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </Card>
        {locked && (
          <div className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-white/60 backdrop-blur-md">
            <div className="grid justify-items-center gap-3 text-center text-fg-secondary">
              <Maximize2 size={32} strokeWidth={1.75} aria-hidden />
              <div className="text-base font-medium">
                전체 화면에서 문제를 볼 수 있어요
              </div>
            </div>
          </div>
        )}
        </div>

        {/* 오른쪽: 코드 편집기와 실행 결과 */}
        <div className="grid gap-[22px]">
        {/* 코드 편집기: 전체 화면이 아니면 잠그고 안내를 덮어 보여 준다 */}
        <div className="relative">
        <CodeEditor
          value={code}
          readOnly={!editable || locked}
          blockExternalPaste={rules.pasteBlocked}
          onPasteBlocked={() =>
            toast("error", "다른 곳에서 복사한 글은 붙여넣을 수 없어요. 편집기 안에서 복사한 글은 붙여넣을 수 있어요.")
          }
          onPasteAttempt={
            editable && rules.activityLogged ? tracker.onPasteAttempt : undefined
          }
          onChange={(v) => {
            touched.current = true;
            if (editable && rules.activityLogged) tracker.onEdit(code, v);
            setCode(v);
            setSaved(false);
          }}
          footer={
            <>
              <span className="flex items-center gap-2">
                <i
                  className={`size-2 rounded-full ${!editable ? "bg-[#8A94AD]" : saved ? "bg-[#4BBB77]" : "bg-[#E7B84F]"}`}
                  aria-hidden
                />
                {!editable
                  ? "제출한 코드 · 읽기 전용"
                  : locked
                    ? "전체 화면에서 작성할 수 있어요"
                    : saved
                      ? "저장됨"
                      : "수정됨"}
              </span>
              <span className="flex items-center gap-4">
                {editable && watching && (
                  <span>
                    이탈 {guard.count}회 · {formatAway(guard.totalMs)}
                  </span>
                )}
                <span>Spaces: 4 · UTF-8</span>
              </span>
            </>
          }
        />
        {locked && (
          <div className="absolute inset-0 z-10 grid place-items-center rounded-2xl bg-black/55 backdrop-blur-[2px]">
            <div className="grid justify-items-center gap-4 text-center text-white">
              <Maximize2 size={36} strokeWidth={1.75} aria-hidden />
              <div className="text-xl font-medium">
                전체 화면에서 코드를 작성할 수 있어요
              </div>
              <Button onClick={guard.enter}>전체 화면으로 풀기</Button>
            </div>
          </div>
        )}
        </div>

        {/* 코드 실행: 공개 테스트케이스로 돌려 본다. 마감 후에도 쓸 수 있다 */}
        {FEATURES.run && isPytest && (
          <p className="m-0 text-[13px] leading-5 text-fg-secondary">
            이 문제는 코드 실행을 지원하지 않아요. 제출하면 테스트 함수별 결과를 볼 수 있어요.
          </p>
        )}
        {FEATURES.run && !isPytest && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-[13px] leading-5 text-fg-secondary">
                제출하기 전에 공개 테스트케이스로 실행해 볼 수 있어요.
              </span>
              <Button
                variant="secondary"
                onClick={() => void codeRun.run(code)}
                disabled={
                  !code.trim() || locked || codeRun.busy || codeRun.cooling
                }
                loading={codeRun.busy}
                icon={<Play size={18} strokeWidth={1.75} aria-hidden />}
              >
                코드 실행
              </Button>
            </div>
            <RunResultPanel
              phase={codeRun.phase}
              result={codeRun.result}
              error={codeRun.error}
            />
          </>
        )}
        </div>
      </div>

      <ConfirmModal
        open={confirmOpen}
        title="코드를 제출할까요?"
        description={
          problem.resubmitAllowed
            ? "마감 전까지 다시 제출할 수 있고, 마지막으로 제출한 코드가 성적에 반영돼요."
            : "이 문제는 한 번만 제출할 수 있어요. 제출한 뒤에는 수정할 수 없습니다."
        }
        confirmLabel="제출하기"
        loading={submitting}
        onCancel={() => !submitting && setConfirmOpen(false)}
        onConfirm={submit}
      />
    </>
  );
}
