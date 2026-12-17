import { Search } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { ApiError, errorMessage } from "../../api/client";
import { parseAssignmentDueAt } from "../../api/professorCourseAssignmentsApi";
import type { ProfessorProblemDetails } from "../../api/professorProblemDetailsApi";
import type { ProfessorSubmissionDetail } from "../../api/professorSubmissionsApi";
import {
  Badge,
  Banner,
  Button,
  Card,
  ConfirmModal,
  ErrorMessage,
  FormField,
  ListRow,
  MetaStats,
  Skeleton,
  useToast,
  type Tone,
} from "../../components";
import type {
  ReviewLoad,
  ReviewScoreChange,
  ReviewStatus,
  ReviewStudent,
  ReviewStudentDetails,
} from "./gradingReviewData";
import { ReadOnlyCodeEditor } from "./ReadOnlyCodeEditor";

const STATUS: Record<ReviewStatus, { label: string; tone: Tone }> = {
  PENDING: { label: "검토 대기", tone: "neutral" },
  HELD: { label: "보류", tone: "amber" },
  CONFIRMED: { label: "확정", tone: "success" },
};

const JUDGE_STATUS = {
  PENDING: "채점 대기",
  RUNNING: "채점 중",
  DONE: "채점 완료",
  FAILED: "채점 실패",
};

const SUSPICION_LABELS = new Map<string, string>([
  ["NO_LOG", "과정 기록 이상"],
  ["BULK_INSERT", "대량 입력"],
  ["LOW_EDIT", "수정 부족"],
  ["TOO_FAST", "짧은 입력 시간"],
  ["AWAY", "화면 이탈"],
]);

function formatSuspicionLabel(code: unknown) {
  const name = typeof code === "string" ? code.trim() : "";
  return name ? SUSPICION_LABELS.get(name) ?? name : "알 수 없는 유형";
}

const dateTime = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "medium",
  timeZone: "Asia/Seoul",
});

function formatTime(value: string | null | undefined) {
  if (!value) return "—";
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  const timestamp = Date.parse(hasOffset ? value : value + "+09:00");
  return Number.isFinite(timestamp) ? dateTime.format(timestamp) : "—";
}

function formatDuration(ms: number) {
  if (ms > 0 && ms < 1000) return "1초 미만";
  const seconds = Math.floor(ms / 1000);
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [
    hours > 0 && hours + "시간",
    minutes > 0 && minutes + "분",
    seconds % 60 > 0 && seconds % 60 + "초",
  ].filter(Boolean).join(" ") || "0초";
}

function formatValue(value: number | null | undefined, unit: string) {
  return value == null ? "—" : value.toLocaleString("ko-KR") + unit;
}

function SectionMessage({
  state,
  empty,
}: {
  state?: ReviewLoad<unknown>;
  empty: string;
}) {
  if (state?.status === "error") return <ErrorMessage>{state.message}</ErrorMessage>;
  if (state?.status === "loading") {
    return (
      <div role="status" aria-label="불러오는 중" className="grid gap-3 py-3">
        <Skeleton />
        <Skeleton />
      </div>
    );
  }
  return <p className="m-0 text-sm leading-6 text-fg-secondary">{empty}</p>;
}

export function ReviewRoster({
  students,
  selectedId,
  onSelect,
  emptyMessage,
}: {
  students?: ReviewLoad<ReviewStudent[]>;
  selectedId?: number;
  onSelect: (id: number) => void;
  emptyMessage: string;
}) {
  const [query, setQuery] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const rows = students?.status === "ready" ? students.data : [];
  const search = query.trim().toLocaleLowerCase("ko-KR");
  const matches = search
    ? rows.filter(
        ({ name, studentNo }) => name.toLocaleLowerCase("ko-KR").includes(search) ||
          studentNo?.toLocaleLowerCase("ko-KR").includes(search),
      )
    : rows;

  return (
    <Card title="학생 선택" padding="table">
      {rows.length > 0 && (
        <div className="border-b border-border px-[30px] pb-4">
          <FormField
            label="학생 이름 또는 학번 검색"
            hideLabel
            type="search"
            placeholder="이름 또는 학번 검색"
            icon={<Search size={24} strokeWidth={1.75} aria-hidden />}
            value={query}
            onChange={(event) => {
              setQuery(event.currentTarget.value);
              if (listRef.current) listRef.current.scrollTop = 0;
            }}
          />
        </div>
      )}
      {rows.length === 0 && (
        <div className="px-[30px] pb-6">
          <SectionMessage
            state={students}
            empty={students?.status === "ready" ? "표시할 학생이 없어요." : emptyMessage}
          />
        </div>
      )}
      {rows.length > 0 && matches.length === 0 && (
        <p role="status" className="m-0 px-[30px] py-4 text-sm text-fg-secondary">
          검색 결과가 없어요.
        </p>
      )}
      {matches.length > 0 && (
        <div
          ref={listRef}
          role="region"
          aria-label="학생 목록"
          className="max-h-80 overflow-y-auto overscroll-contain [&>div[role=button]]:py-3"
        >
          {matches.map((student) => {
            const status = student.reviewStatus && STATUS[student.reviewStatus];
            const submission = student.latestSubmission;
            return (
              <ListRow
                key={student.id}
                title={student.name}
                subtitle={student.studentNo ?? undefined}
                selected={student.id === selectedId}
                keyboardNavigation
                onClick={() => onSelect(student.id)}
                trailing={
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    {submission === null ? (
                      <Badge>미제출</Badge>
                    ) : (
                      <>
                        <span className="text-sm">{formatTime(submission.submittedAt)}</span>
                        <span className="text-sm">{formatValue(submission.autoScore, "점")}</span>
                        {status && <Badge tone={status.tone}>{status.label}</Badge>}
                      </>
                    )}
                    {submission?.suspicionLabels.map(({ code }) => (
                      <Badge key={code} tone="flag">{formatSuspicionLabel(code)}</Badge>
                    ))}
                    {submission?.tamperSuspected === true && <Badge tone="danger">변조 의심</Badge>}
                  </div>
                }
              />
            );
          })}
        </div>
      )}
    </Card>
  );
}

type ScoreActions = {
  adjust?: (change: ReviewScoreChange) => Promise<void>;
  saving?: boolean;
};

function ScoreReview({
  student,
  autoScore,
  currentScore,
  adjustments,
  submissionStatus,
  dueAt,
  actions,
}: {
  student?: ReviewStudent;
  autoScore?: number | null;
  currentScore?: number | null;
  adjustments?: ProfessorSubmissionDetail["adjustments"];
  submissionStatus?: ProfessorSubmissionDetail["status"];
  dueAt?: string;
  actions?: ScoreActions;
}) {
  const [input, setInput] = useState<string>();
  const [reason, setReason] = useState("");
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{ score?: string; reason?: string }>({});
  const [saveError, setSaveError] = useState<string>();
  const [now, setNow] = useState(Date.now);
  const toast = useToast();
  const deadline = dueAt ? parseAssignmentDueAt(dueAt) : NaN;
  const baseline = autoScore;
  const submissionId = student?.latestSubmission?.submissionId;
  const raw = input ?? String(currentScore ?? baseline ?? "");
  const score = Number(raw.trim());
  const canEdit = submissionId != null && baseline != null && submissionStatus === "DONE" &&
    now > deadline && !!actions?.adjust;
  const validScore = /^(?:\d+(?:\.\d{0,2})?|\.\d{1,2})$/.test(raw.trim()) && score <= 100;
  const trimmedReason = reason.trim();
  const canSave = canEdit && validScore && trimmedReason.length > 0 && trimmedReason.length <= 500 &&
    !actions?.saving;
  const delta = validScore && baseline != null ? Math.round((score - baseline) * 100) / 100 : null;
  const rangeError = input !== undefined && !validScore
    ? "0점부터 100점까지 소수 둘째 자리 이내로 입력해 주세요."
    : undefined;
  const status = student?.reviewStatus && STATUS[student.reviewStatus];
  const unavailable = submissionId == null ? undefined : !submissionStatus || !Number.isFinite(deadline)
    ? "제출 상세와 마감 시각을 확인한 뒤 점수를 조정할 수 있어요."
    : now <= deadline ? "과제 마감 후에 점수를 조정할 수 있어요."
    : submissionStatus !== "DONE" ? "채점이 완료된 제출만 점수를 조정할 수 있어요." : undefined;

  useEffect(() => {
    if (!Number.isFinite(deadline) || now > deadline) return;
    const delay = Math.min(Math.max(deadline - Date.now() + 1, 1), 2_147_483_647);
    const timer = window.setTimeout(() => setNow(Date.now()), delay);
    return () => window.clearTimeout(timer);
  }, [deadline, now]);

  async function saveAdjustment() {
    if (!canSave || Date.now() <= deadline || submissionId == null || !actions?.adjust) return;
    setSaveError(undefined);
    setFieldErrors({});
    try {
      await actions.adjust({ submissionId, score, reason: trimmedReason });
      setInput(undefined);
      setReason("");
      setConfirmOpen(false);
      toast("success", "조정 점수를 저장했어요.");
    } catch (error) {
      const errors = error instanceof ApiError ? error.errors : null;
      const scoreError = errors?.find(({ field }) => field === "score")?.reason;
      const reasonError = errors?.find(({ field }) => field === "reason")?.reason;
      setFieldErrors({ score: scoreError, reason: reasonError });
      const fieldMessage = [scoreError, reasonError].filter(Boolean).join(" ");
      setSaveError(fieldMessage || errorMessage(error, "조정 점수를 저장하지 못했어요."));
    }
  }

  return (
    <Card
      title="점수 조정"
      action={status ? <Badge tone={status.tone}>{status.label}</Badge> : undefined}
    >
      <div className="grid gap-4">
        {student?.latestSubmission === null && (
          <p className="m-0 text-sm text-fg-secondary">미제출 학생은 조정할 점수가 없어요.</p>
        )}
        {unavailable && <p className="m-0 text-sm text-fg-secondary">{unavailable}</p>}
        <div className="grid gap-4 min-[1000px]:grid-cols-2">
          <FormField label="자동 채점 점수" value={formatValue(baseline, "점")} readOnly />
          <FormField
            label="조정 후 점수"
            inputMode="decimal"
            value={raw}
            placeholder="—"
            disabled={!canEdit || actions?.saving}
            error={fieldErrors.score ?? rangeError}
            onChange={(event) => {
              setInput(event.currentTarget.value);
              setFieldErrors((current) => ({ ...current, score: undefined }));
            }}
          />
        </div>
        <p className="m-0 text-sm text-fg-secondary" aria-live="polite">
          가감 점수 {delta == null ? "—" : (delta > 0 ? "+" : "") + formatValue(delta, "점")}
        </p>
        <FormField
          label="점수 조정 사유"
          multiline
          maxLength={500}
          value={reason}
          error={fieldErrors.reason}
          disabled={!canEdit || actions?.saving}
          onChange={(event) => {
            setReason(event.currentTarget.value);
            setFieldErrors((current) => ({ ...current, reason: undefined }));
          }}
        />
        <div className="flex flex-wrap justify-end gap-3">
          <Button
            disabled={!canSave}
            loading={actions?.saving}
            onClick={() => {
              setSaveError(undefined);
              setConfirmOpen(true);
            }}
          >
            조정 점수 저장
          </Button>
        </div>
        {adjustments?.length ? (
          <div className="grid gap-3 border-t border-border pt-4">
            <h3 className="m-0 text-base font-bold text-fg">점수 조정 이력</h3>
            <ol className="m-0 grid list-none gap-3 p-0">
              {adjustments.map(({ beforeScore, afterScore, reason, adjustedAt }, index) => (
                <li key={`${adjustedAt}-${index}`} className="rounded-lg bg-bg p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                    <strong className="text-fg">
                      {formatValue(beforeScore, "점")} → {formatValue(afterScore, "점")}
                    </strong>
                    <span className="text-fg-secondary">{formatTime(adjustedAt)}</span>
                  </div>
                  <p className="m-0 mt-2 whitespace-pre-wrap break-words text-sm text-fg-secondary">
                    {reason}
                  </p>
                </li>
              ))}
            </ol>
          </div>
        ) : null}
      </div>
      <ConfirmModal
        open={confirmOpen}
        role="dialog"
        title="조정 점수를 저장할까요?"
        description={`${student?.name ?? ""} 학생의 조정 점수 ${formatValue(score, "점")}을 저장합니다.`}
        confirmLabel="저장"
        loading={actions?.saving}
        cancelDisabled={actions?.saving}
        error={saveError}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => void saveAdjustment()}
      />
    </Card>
  );
}

export function ReviewStudentPanels({
  student,
  details,
  dueAt,
  problem,
  actions,
}: {
  student?: ReviewStudent;
  details?: ReviewStudentDetails;
  dueAt?: string;
  problem?: Pick<ProfessorProblemDetails, "judgeMode" | "testcases">;
  actions?: ScoreActions;
}) {
  const latest = student?.latestSubmission;
  const latestId = latest?.submissionId;
  const submission =
    latestId != null && details?.submission?.status === "ready" &&
    details.submission.data?.id === latestId ? details.submission.data : undefined;
  const pytest = (submission?.judgeMode ?? problem?.judgeMode) === "PYTEST";
  const away = details?.away?.status === "ready" ? details.away.data : undefined;
  const process =
    latestId != null && details?.process?.status === "ready" &&
    details.process.data?.submissionId === latestId ? details.process.data.data : undefined;
  const activity = process?.activityLogged ? process.activity : null;
  const suspicionLabels = process?.suspicionLabels ?? latest?.suspicionLabels ?? [];
  const tamperSuspected = process ? process.tamperSuspected : latest?.tamperSuspected;
  const judge = submission ?? latest;
  const judgeResult = judge ? judge.verdict ?? JUDGE_STATUS[judge.status] : "—";
  const passedCount = submission
    ? submission.status === "DONE" && submission.testcases.length > 0
      ? submission.testcases.filter(({ verdict }) => verdict === "AC").length
      : null
    : latest?.passedCount;
  const testcaseCount = submission ? submission.testcases.length : latest?.totalCount;
  const missing = !student ? "검토할 학생을 선택해 주세요." : latest === null
    ? "아직 제출한 답안이 없어요."
    : "표시할 제출 코드가 없어요.";
  const processMessage = latestId == null ? missing : !process
    ? "표시할 과정 기록이 없어요."
    : !process.activityLogged
      ? "과정 기록 수집이 꺼져 있어요."
      : "제출 과정 기록이 누락되었어요.";

  return (
    <>
      <Card title="학생 제출 답안" subtitle={student?.name}>
        {(latest || submission) && (
          <MetaStats
            items={[
              { label: "자동 채점 결과", value: judgeResult },
              ...(passedCount != null
                ? [{ label: "테스트케이스 통과", value: `${passedCount} / ${testcaseCount}` }]
                : []),
              ...(submission ? [
                { label: "실행 시간", value: formatValue(submission.executionTimeMs, " ms") },
                { label: "메모리", value: formatValue(submission.memoryKb, " KB") },
              ] : []),
            ]}
          />
        )}
        {submission ? (
          <div className="mt-4 grid gap-4">
            <ReadOnlyCodeEditor value={submission.code} language="Python" />
            <h3 className="m-0 text-base font-bold text-fg">테스트케이스 결과</h3>
            {submission.testcases.length > 0 ? (
              <ul className="m-0 grid list-none gap-2 p-0">
                {submission.testcases.map((testcase) => {
                  const name = pytest ? testcase.name ?? problem?.testcases.find(
                    ({ no, isPublic }) => no === testcase.no && isPublic === testcase.isPublic,
                  )?.name : undefined;
                  const fields = pytest
                    ? testcase.verdict !== "AC" && testcase.actualOutput
                      ? [["실패 메시지", testcase.actualOutput]]
                      : []
                    : [
                        ["입력", testcase.input],
                        ["기대 출력", testcase.expectedOutput],
                        ["실제 출력", testcase.actualOutput],
                      ];
                  const row = (
                    <>
                      <span className="ml-1 mr-2 font-bold [overflow-wrap:anywhere]">{name || `${testcase.no}번`}</span>
                      <Badge tone={testcase.verdict === "AC" ? "success" : "danger"}>
                        {testcase.verdict === "AC" ? "통과" : `실패 (${testcase.verdict})`}
                      </Badge>
                      <span className="ml-2 text-fg-secondary">
                        {testcase.isPublic ? "공개" : "비공개"} · {formatValue(testcase.timeMs, " ms")}
                      </span>
                    </>
                  );
                  return (
                    <li key={`${testcase.isPublic}:${testcase.no}`} className="rounded-lg border border-border px-3 py-2">
                      {fields.length === 0 ? (
                        <div className="text-sm text-fg">{row}</div>
                      ) : (
                        <details>
                          <summary className="cursor-pointer text-sm text-fg">{row}</summary>
                          <dl className="m-0 mt-3 grid gap-3">
                            {fields.map(([label, value]) => (
                              <div key={label} className="min-w-0 rounded-lg bg-bg p-3">
                                <dt className="text-sm font-bold text-fg">{label}</dt>
                                <dd className="m-0 mt-1">
                                  <pre className="m-0 overflow-auto whitespace-pre-wrap break-words text-sm text-fg-secondary">
                                    {value}
                                  </pre>
                                </dd>
                              </div>
                            ))}
                          </dl>
                        </details>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <SectionMessage empty="표시할 테스트케이스 결과가 없어요." />
            )}
          </div>
        ) : (
          <SectionMessage state={latestId == null ? undefined : details?.submission} empty={missing} />
        )}
      </Card>

      <Card title="제출 활동" className="[&_strong]:text-base">
        <MetaStats
          items={[
            {
              label: "제출 횟수",
              value: formatValue(latest === null ? 0 : details?.submissionCount, "회"),
            },
            {
              label: "최종 제출 시각",
              value: formatTime(submission?.submittedAt ?? latest?.submittedAt),
            },
            ...(submission ? [{ label: "채점 완료 시각", value: formatTime(submission.judgedAt) }] : []),
          ]}
        />
        <div className="grid gap-2 border-t border-border pt-4">
          <h3 className="m-0 text-sm font-bold text-fg">총 화면 이탈 시간</h3>
          <strong className="text-xl text-fg">
            {away === undefined ? "—" : formatDuration(away?.awayMs ?? 0)}
          </strong>
          {(away?.openAwayCount ?? 0) > 0 && (
            <p className="m-0 text-sm text-fg-secondary">복귀 기록이 없는 이탈이 포함되어 있어요.</p>
          )}
          {(details?.away?.status === "loading" || details?.away?.status === "error") && (
            <SectionMessage state={details.away} empty="" />
          )}
        </div>
      </Card>

      <Card title="제출 과정 지표">
        <dl className="m-0 grid grid-cols-2 gap-4">
          {[
            ["문제 열람 시각", formatTime(activity?.openedAt)],
            ["입력 활동 시간", activity ? formatDuration(activity.activeMs) : "—"],
            ["타이핑 글자 수", formatValue(activity?.insertedChars, "자")],
            ["삭제 글자 수", formatValue(activity?.deletedChars, "자")],
            ["최대 단일 입력", formatValue(activity?.maxInsertChars, "자")],
            ["붙여넣기·끌어다 놓기 시도", formatValue(activity?.pasteAttempts, "회")],
            ["붙여넣기 글자 수", formatValue(activity?.pastedChars, "자")],
            ["제출 코드 길이", formatValue(activity?.finalCodeLength, "자")],
          ].map(([label, value]) => (
            <div key={label} className="min-w-0 rounded-lg bg-bg p-3">
              <dt className="text-sm text-fg-secondary">{label}</dt>
              <dd className="m-0 mt-1 break-words text-sm font-bold text-fg">{value}</dd>
            </div>
          ))}
        </dl>
        {!activity && (
          <div className="mt-4">
            <SectionMessage state={latestId == null ? undefined : details?.process} empty={processMessage} />
          </div>
        )}
      </Card>

      <Card title="의심 라벨 및 변조 의심">
        <div className="grid gap-3">
          {suspicionLabels.map(({ code, detail }) => (
            <div key={code} className="flex flex-wrap items-center gap-2">
              <Badge tone="flag">{formatSuspicionLabel(code)}</Badge>
              <p className="m-0 text-sm text-fg-secondary">{detail}</p>
            </div>
          ))}
          {tamperSuspected === true && (
            <Banner type="warning" title="변조 의심">
              pytest에서 반드시 실패해야 하는 테스트를 통과했어요.
            </Banner>
          )}
          {suspicionLabels.length === 0 && tamperSuspected !== true && (
            <SectionMessage
              state={latestId == null ? undefined : details?.process}
              empty={process ? "표시할 의심 라벨이 없어요." : "표시할 정보가 없어요."}
            />
          )}
        </div>
      </Card>

      <ScoreReview
        student={student}
        autoScore={submission ? submission.autoScore : latest?.autoScore}
        currentScore={submission ? submission.finalScore : latest?.finalScore}
        adjustments={submission?.adjustments}
        submissionStatus={submission?.status}
        dueAt={dueAt}
        actions={actions}
      />
    </>
  );
}
