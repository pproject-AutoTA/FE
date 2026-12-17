import {
  ASSIGNMENT_POLICY_OPTIONS,
  ASSIGNMENT_STATUS_LABEL,
  formatAssignmentPolicy,
  type AssignmentView,
} from "./professorAssignments";
import { useEffect, useState } from "react";
import { ArrowLeft } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { errorMessage } from "../../api/client";
import type { CourseAssignment } from "../../api/professorCourseAssignmentsApi";
import { ROUTES } from "../../routes";
import { Badge, Button, Card, EmptyState, ErrorMessage, PageHeader, Select } from "../../components";
import { ProfessorTestcases } from "./GradingReviewView";
import {
  fetchProfessorProblemDetails,
  type ProfessorProblemDetails,
} from "../../api/professorProblemDetailsApi";

const dateFormatter = new Intl.DateTimeFormat("ko-KR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function formatDate(value?: string) {
  const time = Date.parse(value ?? "");
  return Number.isFinite(time) ? dateFormatter.format(time) : "미설정";
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-sm leading-5 text-fg-secondary">{label}</dt>
      <dd className="m-0 mt-1 text-base leading-6 font-bold text-fg">{value}</dd>
    </div>
  );
}

function TextBlock({ label, value }: { label: string; value?: string }) {
  return (
    <div className="rounded-xl bg-bg p-5">
      <dt className="text-sm leading-5 font-bold text-fg-secondary">{label}</dt>
      <dd className="m-0 mt-1.5 text-base leading-[26px] whitespace-pre-wrap text-fg-body [overflow-wrap:anywhere]">
        {value || "미입력"}
      </dd>
    </div>
  );
}

export function ClassAssignmentDetails({
  assignment,
  listPath,
  problems,
  initialProblemId,
  problemRegistrationPath,
}: {
  assignment?: AssignmentView;
  listPath: string;
  problems?: Pick<CourseAssignment["problems"][number], "id" | "title" | "judgeMode" | "testcaseCount">[];
  initialProblemId?: number;
  problemRegistrationPath?: string;
}) {
  const navigate = useNavigate();
  const options = problems ?? [];
  const [selectedProblemId, setSelectedProblemId] = useState(initialProblemId);
  const selectedProblem = options.find((item) => item.id === selectedProblemId) ?? options[0];
  const problemId = selectedProblem?.id;
  const [attempt, setAttempt] = useState(0);
  const [response, setResponse] = useState<{
    problemId: number;
    attempt: number;
    result: { data: ProfessorProblemDetails } | { error: string };
  }>();

  useEffect(() => {
    if (problemId === undefined) return;
    const controller = new AbortController();
    void fetchProfessorProblemDetails(problemId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setResponse({ problemId, attempt, result: { data } });
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        const message = errorMessage(error, "문제 상세를 불러오지 못했어요.");
        setResponse({ problemId, attempt, result: { error: message } });
      });
    return () => controller.abort();
  }, [problemId, attempt]);

  const result =
    response?.problemId === problemId && response?.attempt === attempt ? response.result : undefined;
  const loading = problemId !== undefined && !result;
  const error = result && "error" in result ? result.error : undefined;
  const details = result && "data" in result ? result.data : undefined;
  const problem = details && { ...details, judgeMode: details.judgeMode ?? selectedProblem?.judgeMode };
  const reviewPath = assignment?.classId
    ? ROUTES.professorReview + "?" + new URLSearchParams({
        course: assignment.classId,
        assignmentId: String(assignment.id),
        ...(selectedProblem && { problem: String(selectedProblem.id) }),
      })
    : undefined;

  return (
    <>
      <PageHeader
        responsive
        eyebrow="과제 상세"
        title={assignment?.title ?? "과제를 찾을 수 없어요"}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={<ArrowLeft size={24} strokeWidth={1.75} aria-hidden />}
              onClick={() => navigate(listPath)}
            >
              과제 목록
            </Button>
            {reviewPath && (
              <Button variant="secondary" size="sm" onClick={() => navigate(reviewPath)}>
                채점 검토
              </Button>
            )}
            {problemRegistrationPath && (
              <Button size="sm" onClick={() => navigate(problemRegistrationPath)}>
                문제 등록
              </Button>
            )}
          </>
        }
      />
      {assignment && (
        <Card title="과제 일정 및 제출 정책">
          <dl className="m-0 grid gap-4 min-[1000px]:grid-cols-3">
            <Fact label="상태" value={ASSIGNMENT_STATUS_LABEL[assignment.status]} />
            <Fact label="공개 시각" value={formatDate(assignment.publishAt)} />
            <Fact label="마감 시각" value={formatDate(assignment.deadline)} />
            {ASSIGNMENT_POLICY_OPTIONS.map(({ key, label }) => (
              <Fact
                key={key}
                label={label}
                value={formatAssignmentPolicy(problem?.[key] ?? assignment.policies[key])}
              />
            ))}
          </dl>
        </Card>
      )}
      {selectedProblem && options.length > 1 && (
        <Select
          label="문제 선택"
          value={String(selectedProblem.id)}
          options={options.map(({ id, title }) => ({ value: String(id), label: title }))}
          onChange={(value) => setSelectedProblemId(Number(value))}
        />
      )}
      {loading ? (
        <Card>
          <p role="status" className="text-sm text-fg-secondary">
            문제 상세를 불러오는 중이에요.
          </p>
        </Card>
      ) : error ? (
        <Card>
          <div className="flex flex-col items-start gap-3">
            <ErrorMessage>{error}</ErrorMessage>
            <Button variant="secondary" onClick={() => setAttempt((value) => value + 1)}>
              다시 시도
            </Button>
          </div>
        </Card>
      ) : problem && assignment ? (
        <>
          <Card title={problem.title} subtitle="문제 설명">
            <p className="m-0 mb-5 text-base leading-[26px] whitespace-pre-wrap text-fg-body [overflow-wrap:anywhere]">
              {problem.description || "등록된 설명이 없어요."}
            </p>
            <dl className="m-0 grid grid-cols-2 gap-4">
              <TextBlock label="입력 형식" value={problem.inputFormat} />
              <TextBlock label="출력 형식" value={problem.outputFormat} />
            </dl>
          </Card>
          <Card title="실행 조건 및 제출 정책">
            <dl className="m-0 grid grid-cols-3 gap-6">
              <Fact label="시간 제한" value={problem.timeLimitMs + " ms"} />
              <Fact label="메모리 제한" value={problem.memoryLimitMb + " MB"} />
              <Fact label="제출 마감" value={formatDate(problem.dueAt)} />
              <Fact label="재제출" value={problem.resubmitAllowed ? "허용" : "허용 안 함"} />
              <Fact label="문제 상태" value={ASSIGNMENT_STATUS_LABEL[assignment.status]} />
              <Fact label="채점 방식" value={problem.judgeMode === "PYTEST" ? "pytest" : "입출력 비교"} />
              {problem.judgeMode === "PYTEST" && (
                <Fact label="테스트 함수 수" value={`${selectedProblem?.testcaseCount ?? problem.testcases.length}개`} />
              )}
            </dl>
          </Card>
          <ProfessorTestcases problem={problem} />
        </>
      ) : (
        <Card>
          {assignment && problems?.length === 0 ? (
            <EmptyState
              title="등록된 문제가 없어요"
              description={problemRegistrationPath ? "문제 등록 버튼으로 추가해주세요." : undefined}
            />
          ) : (
            <EmptyState
              title="과제를 찾을 수 없어요"
              description="목록으로 돌아가 다시 선택해 주세요."
            />
          )}
        </Card>
      )}
    </>
  );
}
