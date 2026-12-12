import type { ReactNode } from "react";
import { Badge, Button, Card, EmptyState, FormField, MetaStats, PageHeader, ProfessorLayout, Select } from "../../components";

type ReviewTestcase = {
  no: number;
  input: string;
  expectedOutput: string;
  isPublic: boolean;
};

type ReviewProblem = {
  description: string;
  inputFormat: string;
  outputFormat: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  testcases: ReviewTestcase[];
};

export function ProfessorTestcases({
  testcases,
}: {
  testcases: ReviewTestcase[];
}) {
  return (
    <Card
      title="테스트케이스"
      action={<Badge tone="info">{testcases.length}개</Badge>}
    >
      {testcases.length > 0 ? (
        <ul className="m-0 grid list-none gap-4 p-0">
          {testcases.map((testCase) => (
            <li key={testCase.no} className="rounded-xl border border-border p-5">
              <div className="mb-3 flex items-center justify-between gap-3">
                <strong className="text-base leading-6">케이스 {testCase.no}</strong>
                <Badge tone={testCase.isPublic ? "success" : "neutral"}>
                  {testCase.isPublic ? "공개" : "비공개"}
                </Badge>
              </div>
              <dl className="m-0 grid min-w-0 grid-cols-2 gap-4">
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
            </li>
          ))}
        </ul>
      ) : (
        <EmptyState title="등록된 테스트케이스가 없어요" />
      )}
    </Card>
  );
}

type ReviewViewProps = {
  filters?: ReactNode;
  requestError?: ReactNode;
  problem?: ReviewProblem;
  problemTitle?: string;
  problemStatus?: ReactNode;
  emptyTitle?: string;
};

export function GradingReviewView({
  filters,
  requestError,
  problem,
  problemTitle,
  problemStatus,
  emptyTitle = "수업·과제·문제 정보를 아직 조회할 수 없어요",
}: ReviewViewProps) {
  return (
    <ProfessorLayout>
      <PageHeader responsive eyebrow="PROFESSOR · GRADING REVIEW" title="채점 검토" />
      {filters}
      {requestError ?? (
        <div className="grid items-start gap-6 min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="grid min-w-0 gap-6">
            <Card title="문제 정보" subtitle={problemTitle}>
              {problemStatus ?? (problem ? (
                <dl className="m-0 grid gap-5">
                  {[
                    ["문제 설명", problem.description],
                    ["입력 형식", problem.inputFormat],
                    ["출력 형식", problem.outputFormat],
                    ["시간 제한", problem.timeLimitMs + " ms"],
                    ["메모리 제한", problem.memoryLimitMb + " MB"],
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
              <ProfessorTestcases testcases={problem.testcases} />
            ) : (
              <Card title="테스트케이스">
                <EmptyState title="문제를 불러오면 테스트케이스를 확인할 수 있어요" />
              </Card>
            )}
          </div>
          <div className="grid min-w-0 gap-6">
            <Card title="학생 제출 답안">
              <Select
                label="학생 선택"
                value=""
                options={[{ value: "", label: "제출한 학생을 선택해 주세요" }]}
                disabled
              />
              <EmptyState
                title={
                  problemTitle ? "학생별 제출 답안을 조회할 수 없어요" : "문제를 선택해 주세요"
                }
                description={
                  problemTitle ? "교수용 학생 제출 조회 API 연결이 필요해요." : undefined
                }
              />
            </Card>
            <Card title="제출 활동">
              <MetaStats
                items={[
                  { label: "제출 횟수", value: "—" },
                  { label: "최종 제출 시간", value: "—" },
                ]}
              />
              <div className="border-t border-border pt-4">
                <h3 className="m-0 text-sm font-bold text-fg">화면 이탈 기록</h3>
                <p className="mt-2 mb-0 text-sm text-fg-secondary">
                  화면 이탈 기록을 아직 조회할 수 없어요.
                </p>
              </div>
            </Card>
            <Card title="점수 조정" subtitle="교수용 점수 조회와 저장 API 연결이 필요해요.">
              <div className="grid gap-4">
                <div className="grid gap-4 min-[1000px]:grid-cols-2">
                  <FormField label="자동 채점 점수" type="number" disabled />
                  <FormField label="조정 후 점수" type="number" min={0} max={100} disabled />
                </div>
                <FormField label="조정 사유" multiline disabled />
                <div className="flex justify-end">
                  <Button disabled>점수 확정</Button>
                </div>
              </div>
            </Card>
          </div>
        </div>
      )}
    </ProfessorLayout>
  );
}
