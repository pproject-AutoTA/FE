import { useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, FlaskConical, Plus, ShieldCheck } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Badge,
  Button,
  Card,
  DateTimePicker,
  EmptyState,
  FormField,
  PageHeader,
  Select,
  ProgressStepper,
  Toggle,
  useToast,
} from "../../components";
import { ProfessorLayout } from "../../components/layout/ProfessorSidebar";
import { readProfessorClasses } from "./professorClassData";
import {
  saveProblem,
  type TestCase,
} from "./savedProblems";

const STEPS = [
  { title: "문제 입력", description: "문제와 실행 조건", icon: BookOpen },
  { title: "테스트케이스 설정", description: "입력과 출력 예제", icon: FlaskConical },
  { title: "정책 설정", description: "재제출 여부", icon: ShieldCheck },
];
const STEP_DESCRIPTION = [
  "과제 내용과 실행 조건을 입력하세요.",
  "채점에 사용할 테스트케이스를 등록하세요.",
  "문제의 재제출 여부를 설정하세요.",
];

export function ProblemEditor() {
  const [searchParams] = useSearchParams();
  const courseId = searchParams.get("course");
  return <ProblemEditorForm key={courseId} courseId={courseId} />;
}

function PolicyRow({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-8 border-b border-border py-5 first:pt-0 last:border-b-0">
      <div>
        <strong className="block text-base leading-6 font-bold text-fg">
          {title}
        </strong>
        <span className="block text-sm leading-5 text-fg-secondary">
          {description}
        </span>
      </div>
      <div className="flex-none [&>label]:flex-row-reverse">{children}</div>
    </div>
  );
}

function ProblemEditorForm({ courseId }: { courseId: string | null }) {
  const navigate = useNavigate();
  const toast = useToast();
  const course = readProfessorClasses().find((item) => item.id === courseId);
  const returnPath = course
    ? `/professor/classes?course=${encodeURIComponent(course.id)}`
    : "/professor/problems";
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [inputFormat, setInputFormat] = useState("");
  const [outputFormat, setOutputFormat] = useState("");
  const [timeLimit, setTimeLimit] = useState("1");
  const [memoryLimit, setMemoryLimit] = useState("128");
  const [deadline, setDeadline] = useState("");
  const [resubmission, setResubmission] = useState(true);
  const [step, setStep] = useState(0);
  const [testCases, setTestCases] = useState<TestCase[]>([]);
  const [nextCaseId, setNextCaseId] = useState(1);
  const [saved, setSaved] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const titleError =
    showErrors && !title.trim() ? "과제 제목을 입력해주세요" : undefined;
  const descriptionError =
    showErrors && !description.trim() ? "과제 설명을 입력해주세요" : undefined;

  const addTestCase = () => {
    setTestCases((cases) => [
      ...cases,
      { id: nextCaseId, input: "", expectedOutput: "", visibility: "private" },
    ]);
    setNextCaseId((id) => id + 1);
  };
  const updateTestCase = (
    id: number,
    changes: Partial<Omit<TestCase, "id">>,
  ) => {
    setTestCases((cases) =>
      cases.map((testCase) =>
        testCase.id === id ? { ...testCase, ...changes } : testCase,
      ),
    );
  };
  const validateProblem = () => {
    if (!title.trim() || !description.trim()) {
      setShowErrors(true);
      toast("error", "과제 제목과 설명을 입력해주세요.");
      return false;
    }
    return true;
  };
  const nextStep = () => {
    if (step === 0 && !validateProblem()) return;
    setStep(step + 1);
  };
  const save = () => {
    if (saved) return;
    if (courseId && !course) {
      toast("error", "등록할 수업을 찾지 못했어요.");
      return;
    }
    if (!validateProblem()) {
      if (step !== 0) setStep(0);
      return;
    }
    try {
      saveProblem(
        {
          classId: course?.id,
          title: title.trim(),
          description,
          inputFormat,
          outputFormat,
          timeLimit,
          memoryLimit,
          deadline,
          resubmission,
          trackLeave: false,
          testCases,
          status: "공개",
        },
      );
    } catch {
      toast(
        "error",
        "문제를 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.",
      );
      return;
    }
    setSaved(true);
    toast("success", "문제를 등록했어요.");
    navigate(returnPath);
  };

  return (
    <ProfessorLayout>
      <PageHeader
        eyebrow={course?.title ?? "PROFESSOR"}
        title="새 문제 만들기"
        description={STEP_DESCRIPTION[step]}
        actions={
          <Button
            variant="secondary"
            icon={<ArrowLeft size={24} strokeWidth={1.75} />}
            onClick={() => navigate(returnPath)}
          >
            목록으로 돌아가기
          </Button>
        }
      />

      <ProgressStepper
        steps={STEPS}
        current={step}
        label="문제 등록 단계"
        onChange={setStep}
        disabled={saved}
      />

      {step === 0 && (
        <>
          <Card title="기본 정보">
            <div className="grid gap-5">
              <FormField
                label="과제 제목"
                placeholder="문제 제목을 입력하세요"
                value={title}
                error={titleError}
                onChange={(e) => setTitle(e.target.value)}
              />
              <FormField
                label="과제 설명"
                multiline
                placeholder="문제의 설명을 입력하세요."
                value={description}
                error={descriptionError}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="grid grid-cols-2 gap-5">
                <FormField
                  label="입력 형식"
                  multiline
                  placeholder="입력값의 형식을 설명하세요."
                  value={inputFormat}
                  onChange={(e) => setInputFormat(e.target.value)}
                />
                <FormField
                  label="출력 형식"
                  multiline
                  placeholder="출력값의 형식을 설명하세요."
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                />
              </div>
            </div>
          </Card>
          <Card title="실행 조건">
            <div className="grid gap-5">
              <div className="flex items-center justify-between gap-4 rounded-[14px] border border-border bg-th-bg px-6 py-[18px]">
                <div>
                  <strong className="block text-base leading-6">
                    채점 언어
                  </strong>
                  <span className="block text-sm leading-5 text-fg-secondary">
                    이 서비스는 Python 과제만 지원합니다.
                  </span>
                </div>
                <Badge tone="info" large>
                  Python 3.12
                </Badge>
              </div>
              <div className="grid grid-cols-3 gap-5">
                <FormField
                  label="시간 제한 (초)"
                  type="number"
                  min="1"
                  value={timeLimit}
                  onChange={(e) => setTimeLimit(e.target.value)}
                />
                <FormField
                  label="메모리 제한 (MB)"
                  type="number"
                  min="16"
                  value={memoryLimit}
                  onChange={(e) => setMemoryLimit(e.target.value)}
                />
                <DateTimePicker
                  label="제출 마감"
                  value={deadline}
                  onChange={setDeadline}
                />
              </div>
            </div>
          </Card>
        </>
      )}

      {step === 1 && (
        <Card
          title="등록된 테스트케이스"
          subtitle="채점에 사용할 입력과 기대 출력을 등록하세요."
          action={<Badge tone="info">등록 {testCases.length}개</Badge>}
        >
          {testCases.length === 0 && (
            <div className="mb-5 rounded-xl bg-bg">
              <EmptyState
                title="등록된 테스트케이스가 없습니다"
                description="아래 버튼으로 첫 테스트케이스를 추가하세요."
              />
            </div>
          )}
          <div className="grid gap-5">
            {testCases.map((testCase, index) => (
              <fieldset
                key={testCase.id}
                className="m-0 grid gap-5 rounded-2xl border border-border p-6"
              >
                <legend className="px-2 text-base leading-6 font-bold">
                  케이스 {index + 1}
                </legend>
                <div className="flex items-end justify-between gap-4">
                  <div className="w-[240px]">
                    <Select
                      label="공개 여부"
                      value={testCase.visibility}
                      onChange={(visibility) =>
                        updateTestCase(testCase.id, { visibility })
                      }
                      options={[
                        { value: "private", label: "비공개" },
                        { value: "public", label: "공개" },
                      ]}
                    />
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    aria-label={`케이스 ${index + 1} 삭제`}
                    onClick={() =>
                      setTestCases((cases) =>
                        cases.filter((item) => item.id !== testCase.id),
                      )
                    }
                  >
                    삭제
                  </Button>
                </div>
                <div className="grid grid-cols-2 gap-5">
                  <FormField
                    label="입력값"
                    multiline
                    spellCheck={false}
                    value={testCase.input}
                    onChange={(e) =>
                      updateTestCase(testCase.id, { input: e.target.value })
                    }
                  />
                  <FormField
                    label="기대 출력값"
                    multiline
                    spellCheck={false}
                    value={testCase.expectedOutput}
                    onChange={(e) =>
                      updateTestCase(testCase.id, {
                        expectedOutput: e.target.value,
                      })
                    }
                  />
                </div>
              </fieldset>
            ))}
          </div>
          <div className={testCases.length ? "mt-5" : undefined}>
            <Button
              variant="secondary"
              icon={<Plus size={20} strokeWidth={1.75} />}
              onClick={addTestCase}
            >
              테스트케이스 추가
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && (
        <Card title="제출 정책">
            <PolicyRow
              title="재제출 허용"
              description="마감 전까지 여러 번 제출 가능"
            >
              <Toggle
                checked={resubmission}
                onChange={setResubmission}
                label="허용"
              />
            </PolicyRow>
        </Card>
      )}

      <div className="flex justify-end gap-3">
        {step > 0 && (
          <Button
            variant="secondary"
            disabled={saved}
            onClick={() => setStep(step - 1)}
          >
            이전
          </Button>
        )}
        {step < STEPS.length - 1 && (
          <Button
            disabled={saved}
            onClick={nextStep}
          >
            다음
          </Button>
        )}
        {step === STEPS.length - 1 && (
          <Button disabled={saved} onClick={save}>
            문제 등록
          </Button>
        )}
      </div>
    </ProfessorLayout>
  );
}
