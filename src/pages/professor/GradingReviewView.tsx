import { useState, type ReactNode } from "react";
import type { ProfessorProblemDetails } from "../../api/professorProblemDetailsApi";
import { Badge, Card, CodeBlock, EmptyState, PageHeader, ProfessorLayout, Select } from "../../components";
import { ReviewRoster, ReviewStudentPanels } from "./GradingReviewStudent";
import { ASSIGNMENT_POLICY_OPTIONS, formatAssignmentPolicy } from "./professorAssignments";
import type {
  ReviewLoad,
  ReviewScoreChange,
  ReviewStudent,
  ReviewStudentDetails,
} from "./gradingReviewData";

type ReviewProblem = ProfessorProblemDetails & { points?: number | null };

export function ProfessorTestcases({
  problem,
}: {
  problem: Pick<ProfessorProblemDetails, "judgeMode" | "testcases" | "publicTestCode" | "hiddenTestCode">;
}) {
  const { testcases, publicTestCode, hiddenTestCode } = problem;
  const pytest = problem.judgeMode === "PYTEST";
  return (
    <Card
      title="테스트케이스"
      action={<Badge tone="info">{testcases.length}개</Badge>}
    >
      {testcases.length > 0 ? (
        <ul className="m-0 grid list-none gap-4 p-0">
          {testcases.map((testCase) => (
            <li key={`${testCase.isPublic}:${testCase.no}`} className="rounded-xl border border-border p-5">
              <div className="flex items-center justify-between gap-3">
                <strong className="min-w-0 text-base leading-6 [overflow-wrap:anywhere]">
                  {pytest && testCase.name ? testCase.name : `케이스 ${testCase.no}`}
                </strong>
                <Badge tone={testCase.isPublic ? "success" : "neutral"}>
                  {testCase.isPublic ? "공개" : "비공개"}
                </Badge>
              </div>
              {!pytest && (
                <dl className="m-0 mt-3 grid min-w-0 grid-cols-2 gap-4">
                  <div className="min-w-0">
                    <dt className="text-sm leading-5 text-fg-secondary">입력값</dt>
                    <dd className="m-0 mt-1.5 overflow-auto rounded-lg bg-bg p-3 font-mono text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {testCase.input || "—"}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-sm leading-5 text-fg-secondary">기대 출력값</dt>
                    <dd className="m-0 mt-1.5 overflow-auto rounded-lg bg-bg p-3 font-mono text-[15px] leading-6 whitespace-pre-wrap [overflow-wrap:anywhere]">
                      {testCase.expectedOutput || "—"}
                    </dd>
                  </div>
                </dl>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="등록된 테스트케이스가 없어요" />
      )}
      {pytest && (publicTestCode != null || hiddenTestCode != null) && (
        <div className="mt-4 grid gap-3">
          {[
            { label: "공개 테스트 코드", code: publicTestCode },
            { label: "비공개 테스트 코드", code: hiddenTestCode },
          ].map(({ label, code }) => code != null && (
            <details key={label} className="min-w-0 rounded-lg border border-border p-3">
              <summary className="cursor-pointer text-sm font-bold text-fg">{label}</summary>
              <div className="mt-3 max-h-80 overflow-auto">
                <CodeBlock code={code} />
              </div>
            </details>
          ))}
        </div>
      )}
    </Card>
  );
}

type ReviewViewProps = {
  filters?: ReactNode;
  requestError?: ReactNode;
  problem?: ReviewProblem & { dueAt?: string };
  problemTitle?: string;
  problemStatus?: ReactNode;
  emptyTitle?: string;
  problemKey?: number;
  students?: ReviewLoad<ReviewStudent[]>;
  studentDetails?: Partial<Record<number, ReviewStudentDetails>>;
  onSelectStudent?: (id: number) => void;
  onAdjustScore?: (change: ReviewScoreChange) => Promise<void>;
  savingScore?: boolean;
};

function ReviewWorkspace({
  problem,
  students,
  studentDetails,
  onSelectStudent,
  onAdjustScore,
  savingScore,
}: Pick<
  ReviewViewProps,
  | "problem"
  | "students"
  | "studentDetails"
  | "onSelectStudent"
  | "onAdjustScore"
  | "savingScore"
>) {
  const [selectedId, setSelectedId] = useState<number>();
  const student = students?.status === "ready"
    ? students.data.find(({ id }) => id === selectedId)
    : undefined;

  return (
    <div className="grid min-w-0 gap-6">
      <ReviewRoster
        students={students}
        selectedId={student?.id}
        emptyMessage={problem ? "표시할 학생이 없어요." : "문제를 선택해 주세요."}
        onSelect={(id) => {
          if (id === selectedId) return;
          setSelectedId(id);
          onSelectStudent?.(id);
        }}
      />
      <ReviewStudentPanels
        key={student ? `${student.id}:${student.latestSubmission?.submissionId}` : "unselected"}
        student={student}
        details={student && studentDetails?.[student.id]}
        dueAt={problem?.dueAt}
        problem={problem}
        actions={{ adjust: onAdjustScore, saving: savingScore }}
      />
    </div>
  );
}

export function GradingReviewView({
  filters,
  requestError,
  problem,
  problemTitle,
  problemStatus,
  emptyTitle = "표시할 문제 정보가 없어요",
  problemKey,
  ...workspace
}: ReviewViewProps) {
  return (
    <ProfessorLayout>
      <PageHeader responsive eyebrow="PROFESSOR · GRADING REVIEW" title="채점 검토" />
      {filters ?? (
        <Card title="검토할 과제">
          <div className="grid gap-4 min-[1000px]:grid-cols-3">
            {["수업", "과제", "문제"].map((label) => (
              <Select
                key={label}
                label={label}
                value=""
                options={[{ value: "", label: label + " 선택" }]}
                disabled
              />
            ))}
          </div>
        </Card>
      )}
      {requestError ?? (
        <div className="grid items-start gap-6 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-6">
            <Card
              title="문제 정보"
              subtitle={problemTitle}
              action={<Badge tone="info">배점 {problem?.points == null ? "—" : problem.points + "점"}</Badge>}
            >
              {problemStatus ?? (problem ? (
                <dl className="m-0 grid gap-5">
                  {[
                    ["문제 설명", problem.description],
                    ["입력 형식", problem.inputFormat],
                    ["출력 형식", problem.outputFormat],
                    ["시간 제한", problem.timeLimitMs + " ms"],
                    ["메모리 제한", problem.memoryLimitMb + " MB"],
                    ["채점 방식", problem.judgeMode === "PYTEST" ? "pytest" : "입출력 비교"],
                    ...ASSIGNMENT_POLICY_OPTIONS.map(({ key, label }) => [
                      label,
                      formatAssignmentPolicy(problem[key]),
                    ]),
                  ].map(([label, value]) => (
                    <div key={label}>
                      <dt className="text-sm font-bold text-fg">{label}</dt>
                      <dd className="mt-1 ml-0 text-sm leading-6 whitespace-pre-wrap break-words text-fg-secondary">
                        {value || "미입력"}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : (
                <EmptyState title={emptyTitle} />
              ))}
            </Card>
            {problem ? (
              <ProfessorTestcases problem={problem} />
            ) : (
              <Card title="테스트케이스">
                <EmptyState title="문제를 불러오면 테스트케이스를 확인할 수 있어요" />
              </Card>
            )}
          </div>
          <ReviewWorkspace key={problemKey} problem={problem} {...workspace} />
        </div>
      )}
    </ProfessorLayout>
  );
}
