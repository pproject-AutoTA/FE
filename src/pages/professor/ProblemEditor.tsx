import { ROUTES } from "../../routes";
import { readResourceDefaults } from "../../resourcePolicy";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, BookOpen, FlaskConical, Plus, ShieldCheck, Upload } from "lucide-react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import {
  ProfessorLayout,
  Badge,
  Banner,
  Button,
  Card,
  CodeEditor,
  ConfirmModal,
  EmptyState,
  ErrorMessage,
  FormField,
  PageHeader,
  Select,
  ProgressStepper,
  Toggle,
  useToast,
} from "../../components";
import {
  ASSIGNMENT_POLICY_OPTIONS,
  formatAssignmentDeadline,
  formatAssignmentPolicy,
  isAssignmentClosed,
  readEditableProblem,
  toProfessorAssignment,
  useAssignmentClock,
} from "./professorAssignments";
import { InspectionPolicyEditor } from "./InspectionPolicyEditor";
import { saveProblem, type TestCase } from "./savedProblems";
import type { InspectionPolicy } from "../../api/inspectionPolicy";
import { ApiError, errorMessage } from "../../api/client";
import { fetchJudgePackages, type JudgePackages } from "../../api/judgePackagesApi";
import { fetchMyCourses, type Course } from "../../api/professorCoursesApi";
import { fetchCourseAssignments, type CourseAssignment } from "../../api/professorCourseAssignmentsApi";
import {
  PYTEST_FILE_LIMIT_BYTES,
  PYTEST_MINIMUM_LIMITS,
  registerProfessorProblem,
  validateProblemRegistration,
  type RegisterProblemBody,
} from "../../api/professorProblemRegistrationApi";
import type { FieldError, ProblemJudgeMode } from "../../api/types";

const STEPS = [
  { title: "문제 입력", description: "문제와 실행 조건", icon: BookOpen },
  { title: "테스트케이스 설정", description: "입출력 케이스 또는 pytest 코드", icon: FlaskConical },
  { title: "정책 설정", description: "과제 제출 정책과 재제출 여부", icon: ShieldCheck },
];
const STEP_DESCRIPTION = [
  "과제 내용과 실행 조건을 입력하세요.",
  "채점에 사용할 테스트케이스를 등록하세요.",
  "과제의 제출 정책을 확인하고 문제의 재제출 여부를 설정하세요.",
];

type PytestCodeField = "publicTestCode" | "hiddenTestCode";

function isPytestCodeField(field: string) {
  return field === "publicTestCode" || field === "hiddenTestCode";
}

function testConfigurationField(field: string) {
  return field.startsWith("testcases") || isPytestCodeField(field);
}

export function ProblemEditor() {
  const { problemKey } = useParams();
  const [searchParams] = useSearchParams();
  const section = searchParams.get("section");
  const editStep = section === "cases" ? 1 : section === "policy" ? 2 : 0;
  const courseId = searchParams.get("course");
  const assignmentId = searchParams.get("assignmentId");
  return (
    <ProblemEditorForm
      key={JSON.stringify([problemKey, editStep, courseId, assignmentId])}
      problemKey={problemKey}
      editStep={editStep}
      courseId={courseId}
      assignmentId={assignmentId}
    />
  );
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
        <strong className="block text-base leading-6 font-bold text-fg">{title}</strong>
        <span className="block text-sm leading-5 text-fg-secondary">{description}</span>
      </div>
      <div className="flex-none [&>label]:flex-row-reverse">{children}</div>
    </div>
  );
}

function PytestFileDropZone({
  label,
  disabled,
  onFiles,
}: {
  label: string;
  disabled: boolean;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  return (
    <div
      className={`flex flex-wrap items-center gap-3 rounded-xl border-2 border-dashed px-4 py-3 ${
        dragging && !disabled ? "border-blue-600 bg-info-bg" : "border-border bg-bg"
      }`}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        event.dataTransfer.dropEffect = disabled ? "none" : "copy";
        if (!disabled) setDragging(true);
      }}
      onDragLeave={(event) => {
        if (event.relatedTarget instanceof Node && event.currentTarget.contains(event.relatedTarget)) return;
        setDragging(false);
      }}
      onDrop={(event) => {
        if (!event.dataTransfer.types.includes("Files")) return;
        event.preventDefault();
        setDragging(false);
        if (!disabled) onFiles(Array.from(event.dataTransfer.files));
      }}
    >
      <Upload size={20} className="shrink-0 text-blue-600" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="m-0 text-sm font-semibold text-fg">
          {dragging && !disabled ? "여기에 놓아 파일 불러오기" : ".py 파일을 끌어다 놓으세요"}
        </p>
        <p className="m-0 text-xs text-fg-secondary">UTF-8 · 최대 64KB · 파일 1개</p>
      </div>
      <Button
        type="button"
        variant="secondary"
        size="sm"
        aria-label={`${label} 테스트 파일 선택`}
        disabled={disabled}
        onClick={() => inputRef.current?.click()}
      >
        파일 선택
      </Button>
      <input
        ref={inputRef}
        type="file"
        accept=".py"
        hidden
        disabled={disabled}
        onChange={(event) => {
          const files = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = "";
          if (files.length > 0) onFiles(files);
        }}
      />
    </div>
  );
}

function ProblemEditorForm({
  problemKey,
  editStep,
  courseId,
  assignmentId,
}: {
  problemKey?: string;
  editStep: number;
  courseId: string | null;
  assignmentId: string | null;
}) {
  const navigate = useNavigate();
  const toast = useToast();
  const [entry] = useState(() => {
    if (!problemKey) return undefined;
    try {
      const found = readEditableProblem(problemKey);
      return found?.problem.status === "DRAFT" ? undefined : found;
    } catch {
      return undefined;
    }
  });
  const original = entry?.problem;
  const editingAssignment = Boolean(original);
  const linkedCourseId = original ? original.classId : courseId;
  const returnPath =
    !editingAssignment && linkedCourseId
      ? `${ROUTES.professorClasses}?course=${encodeURIComponent(linkedCourseId)}`
      : ROUTES.professorProblems;
  const [title, setTitle] = useState(original?.title ?? "");
  const [description, setDescription] = useState(original?.description ?? "");
  const [inputFormat, setInputFormat] = useState(original?.inputFormat ?? "");
  const [outputFormat, setOutputFormat] = useState(original?.outputFormat ?? "");
  const [judgeMode, setJudgeMode] = useState<ProblemJudgeMode>(original?.judgeMode ?? "STDIO");
  const [resourceLimits, setResourceLimits] = useState(() => {
    const defaults = readResourceDefaults();
    const limits = {
      STDIO: { timeLimit: String(defaults.timeSeconds), memoryLimit: String(defaults.memoryMb) },
      PYTEST: {
        timeLimit: String(PYTEST_MINIMUM_LIMITS.timeLimitMs / 1000),
        memoryLimit: String(PYTEST_MINIMUM_LIMITS.memoryLimitMb),
      },
    };
    if (original) {
      limits[original.judgeMode ?? "STDIO"] = {
        timeLimit: original.timeLimit,
        memoryLimit: original.memoryLimit,
      };
    }
    return limits;
  });
  const { timeLimit, memoryLimit } = resourceLimits[judgeMode];
  const [resubmission, setResubmission] = useState(original?.resubmission ?? true);
  const [trackLeave, setTrackLeave] = useState(original?.trackLeave ?? false);
  const [inspectionPolicy, setInspectionPolicy] = useState<InspectionPolicy>(
    original?.inspectionPolicy ?? {
      mode: "deny",
      deniedTags: [],
      allowedTags: [],
      requiredTags: [],
    },
  );
  const [step, setStep] = useState(editStep);
  const [publicTestCode, setPublicTestCode] = useState(original?.publicTestCode ?? "");
  const [hiddenTestCode, setHiddenTestCode] = useState(original?.hiddenTestCode ?? "");
  const [testCases, setTestCases] = useState<TestCase[]>(original?.testCases ?? []);
  const [nextCaseId, setNextCaseId] = useState(
    () => Math.max(0, ...(original?.testCases ?? []).map((item) => item.id)) + 1,
  );
  const [saved, setSaved] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const registering = !editingAssignment && !problemKey;
  const registeringPytest = registering && judgeMode === "PYTEST";
  const [courses, setCourses] = useState<Course[]>([]);
  const [targetCourse, setTargetCourse] = useState(linkedCourseId ?? "");
  const [targetAssignment, setTargetAssignment] = useState(assignmentId ?? "");
  const [assignments, setAssignments] = useState<CourseAssignment[]>([]);
  const [coursesError, setCoursesError] = useState("");
  const [assignmentsError, setAssignmentsError] = useState("");
  const [registrationError, setRegistrationError] = useState("");
  const [testCodeErrors, setTestCodeErrors] = useState<FieldError[]>([]);
  const [readingPytestFile, setReadingPytestFile] = useState<PytestCodeField | null>(null);
  const [judgeEnvironment, setJudgeEnvironment] = useState<
    { data: JudgePackages } | { error: string }
  >();
  const [environmentAttempt, setEnvironmentAttempt] = useState(0);
  const [pendingRegistration, setPendingRegistration] = useState<RegisterProblemBody>();
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const selectedCourse = courses.find((item) => String(item.id) === targetCourse);
  const environment = judgeEnvironment && "data" in judgeEnvironment
    ? judgeEnvironment.data
    : undefined;

  useEffect(() => {
    const controller = new AbortController();
    void fetchJudgePackages(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setJudgeEnvironment({ data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setJudgeEnvironment({ error: errorMessage(error, "채점 환경 정보를 불러오지 못했어요.") });
        }
      });
    return () => controller.abort();
  }, [environmentAttempt]);

  useEffect(() => {
    if (!registering) return;
    const controller = new AbortController();
    void fetchMyCourses(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCourses(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setCoursesError(errorMessage(error));
      });
    return () => controller.abort();
  }, [registering]);

  useEffect(() => {
    if (!registering || !courses.some((item) => String(item.id) === targetCourse)) return;
    const controller = new AbortController();
    void fetchCourseAssignments(Number(targetCourse), controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAssignments(data);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) setAssignmentsError(errorMessage(error));
      });
    return () => controller.abort();
  }, [registering, courses, targetCourse]);

  const now = useAssignmentClock(assignments.map((item) => toProfessorAssignment(targetCourse, item)));
  const selectedAssignment = assignments.find((item) => String(item.id) === targetAssignment);
  const registrationClosed = isAssignmentClosed(selectedAssignment?.dueAt, now);
  const closedAssignmentMessage = "마감된 과제에는 문제를 등록할 수 없어요.";
  const navigationLocked = saved || submitting || readingPytestFile !== null;

  function updatePytestCode(field: PytestCodeField, code: string) {
    if (field === "publicTestCode") setPublicTestCode(code);
    else setHiddenTestCode(code);
    setTestCodeErrors((errors) => errors.filter((error) => error.field !== field));
  }

  async function loadPytestFile(field: PytestCodeField, files: File[]) {
    const [file] = files;
    if (!file || navigationLocked) return;
    setReadingPytestFile(field);
    try {
      if (files.length > 1) throw new Error("테스트 파일은 한 개씩 불러와 주세요.");
      if (!/\.py$/i.test(file.name)) throw new Error(".py 파일을 선택해 주세요.");
      if (file.size > PYTEST_FILE_LIMIT_BYTES) throw new Error("파일은 64KB 이하여야 해요.");

      const bytes = await file.arrayBuffer();
      const code = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
      updatePytestCode(field, code);
    } catch (error) {
      const reason = error instanceof TypeError || error instanceof DOMException
        ? "파일을 읽지 못했어요. UTF-8로 저장한 .py 파일을 선택해 주세요."
        : errorMessage(error, "테스트 파일을 불러오지 못했어요.");
      setTestCodeErrors((errors) => [
        ...errors.filter((item) => item.field !== field),
        { field, rejectedValue: null, reason },
      ]);
    } finally {
      setReadingPytestFile(null);
    }
  }

  const prepareRegistration = () => {
    if (readingPytestFile) return;
    setRegistrationError("");
    setTestCodeErrors([]);
    if (!selectedAssignment) {
      setRegistrationError("문제를 등록할 과제를 선택해주세요.");
      setStep(0);
      return;
    }
    if (isAssignmentClosed(selectedAssignment.dueAt, Date.now())) {
      setRegistrationError(closedAssignmentMessage);
      setStep(0);
      return;
    }
    const body: RegisterProblemBody = {
      title: title.trim(),
      description,
      inputFormat,
      outputFormat,
      timeLimitMs: Math.round(Number(timeLimit) * 1000),
      memoryLimitMb: Number(memoryLimit),
      resubmitAllowed: resubmission,
      ...(judgeMode === "PYTEST" ? {
        judgeMode,
        publicTestCode: publicTestCode.trim() ? publicTestCode : null,
        hiddenTestCode: hiddenTestCode.trim() ? hiddenTestCode : null,
      } : {
        testcases: testCases.map(({ input, expectedOutput, visibility }) => ({
          input,
          expectedOutput,
          isPublic: visibility === "public",
        })),
      }),
    };
    const errors = validateProblemRegistration(body);
    const [error] = errors;
    if (error) {
      if (body.judgeMode === "PYTEST") {
        setTestCodeErrors(errors.filter(({ field }) => isPytestCodeField(field)));
      }
      if (body.judgeMode !== "PYTEST" || !isPytestCodeField(error.field)) {
        setRegistrationError(error.reason);
      }
      setStep(testConfigurationField(error.field) ? 1 : 0);
      return;
    }
    setPendingRegistration(body);
  };

  const submitRegistration = async () => {
    if (!selectedAssignment || !pendingRegistration || submittingRef.current) return;
    if (isAssignmentClosed(selectedAssignment.dueAt, Date.now())) {
      setPendingRegistration(undefined);
      setRegistrationError(closedAssignmentMessage);
      setStep(0);
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const problem = await registerProfessorProblem(selectedAssignment.id, pendingRegistration);
      setPendingRegistration(undefined);
      toast("success", "문제를 등록했어요.");
      const params = new URLSearchParams({
        course: targetCourse,
        assignmentId: String(problem.assignmentId),
        problem: String(problem.id),
      });
      navigate(`${ROUTES.professorClasses}?${params}`, { replace: true });
    } catch (error) {
      const fields = error instanceof ApiError ? error.errors : null;
      const isInlineError = ({ field }: FieldError) =>
        pendingRegistration.judgeMode === "PYTEST" && isPytestCodeField(field);
      setTestCodeErrors(fields?.filter(isInlineError) ?? []);
      setRegistrationError(
        fields?.length
          ? fields.filter((field) => !isInlineError(field)).map(({ reason }) => reason).join(" ")
          : errorMessage(error),
      );
      if (fields?.some(({ field }) => testConfigurationField(field))) setStep(1);
      else if (fields?.some(({ field }) => field === "judgeMode")) setStep(0);
      setPendingRegistration(undefined);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  const titleError = showErrors && !title.trim() ? "과제 제목을 입력해주세요" : undefined;
  const descriptionError =
    showErrors && !description.trim() ? "과제 설명을 입력해주세요" : undefined;

  const addTestCase = () => {
    setTestCases((cases) => [
      ...cases,
      { id: nextCaseId, input: "", expectedOutput: "", visibility: "private" },
    ]);
    setNextCaseId((id) => id + 1);
  };
  const updateTestCase = (id: number, changes: Partial<Omit<TestCase, "id">>) => {
    setTestCases((cases) =>
      cases.map((testCase) => (testCase.id === id ? { ...testCase, ...changes } : testCase)),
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
  const saveChanges = () => {
    if (saved || !entry) return;
    if (!validateProblem()) {
      if (step !== 0) setStep(0);
      return;
    }
    try {
      saveProblem(
        {
          sampleId: entry.problem.sampleId,
          classId: linkedCourseId ?? undefined,
          title: title.trim(),
          description,
          inputFormat,
          outputFormat,
          timeLimit,
          memoryLimit,
          deadline: entry.problem.deadline,
          resubmission,
          trackLeave,
          testCases,
          judgeMode,
          publicTestCode,
          hiddenTestCode,
          inspectionPolicy,
          status: entry.problem.status,
          publishAt: entry.problem.publishAt,
        },
        entry.index,
      );
    } catch {
      toast("error", "문제를 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.");
      return;
    }
    setSaved(true);
    toast("success", "변경사항을 저장했어요.");
    window.setTimeout(() => navigate(returnPath), 900);
  };

  if (problemKey && !original) {
    return (
      <ProfessorLayout>
        <Card>
          <EmptyState
            title="문제를 찾지 못했어요"
            action={
              <Button
                variant="secondary"
                onClick={() => navigate(ROUTES.professorProblems)}
              >
                문제 목록으로 돌아가기
              </Button>
            }
          />
        </Card>
      </ProfessorLayout>
    );
  }

  return (
    <ProfessorLayout>
      <PageHeader
        responsive
        eyebrow={original?.title ?? selectedCourse?.name ?? "PROFESSOR"}
        title={editingAssignment ? "문제 수정" : "새 문제 만들기"}
        description={step === 1 && judgeMode === "PYTEST"
          ? "채점에 사용할 pytest 테스트 코드를 입력하세요."
          : STEP_DESCRIPTION[step]}
        actions={
          <>
            {editingAssignment && (
              <Button
                variant="secondary"
                icon={<ArrowLeft size={24} strokeWidth={1.75} />}
                onClick={() => navigate(returnPath)}
              >
                문제 목록으로 돌아가기
              </Button>
            )}
            {!editingAssignment && linkedCourseId && (
              <Button
                variant="secondary"
                icon={<ArrowLeft size={24} strokeWidth={1.75} />}
                onClick={() => navigate(returnPath)}
              >
                수업으로 돌아가기
              </Button>
            )}
          </>
        }
      />

      {(registrationError || registrationClosed) && (
        <ErrorMessage>{registrationError || closedAssignmentMessage}</ErrorMessage>
      )}

      <ProgressStepper
        steps={STEPS}
        current={step}
        label={editingAssignment ? "문제 수정 단계" : "문제 등록 단계"}
        onChange={setStep}
        disabled={navigationLocked}
      />

      {step === 0 && (
        <>
          <Card title="기본 정보">
            <div className="grid gap-5">
              {registering && (
                <div className="grid gap-5 min-[1000px]:grid-cols-2">
                  <Select
                    label="수업"
                    value={targetCourse}
                    options={[
                      { value: "", label: "수업을 선택해주세요" },
                      ...courses.map((item) => ({ value: String(item.id), label: item.name })),
                    ]}
                    error={coursesError || undefined}
                    onChange={(value) => {
                      setTargetCourse(value);
                      setTargetAssignment("");
                      setAssignments([]);
                      setAssignmentsError("");
                      setPendingRegistration(undefined);
                      setRegistrationError("");
                    }}
                  />
                  <Select
                    label="과제"
                    value={targetAssignment}
                    options={[
                      { value: "", label: "과제를 선택해주세요" },
                      ...assignments
                        .filter((item) => !isAssignmentClosed(item.dueAt, now))
                        .map((item) => ({ value: String(item.id), label: item.title })),
                    ]}
                    error={assignmentsError || undefined}
                    help={
                      selectedAssignment
                        ? `과제 마감일 ${formatAssignmentDeadline(selectedAssignment.dueAt, now)}`
                        : "선택한 과제에 문제를 등록합니다."
                    }
                    onChange={(value) => {
                      setTargetAssignment(value);
                      setPendingRegistration(undefined);
                      setRegistrationError("");
                    }}
                  />
                </div>
              )}
              <FormField
                label={registering ? "문제 제목" : "과제 제목"}
                placeholder="문제 제목을 입력하세요"
                value={title}
                error={titleError}
                onChange={(e) => setTitle(e.target.value)}
              />
              <FormField
                label={registering ? "문제 설명" : "과제 설명"}
                multiline
                placeholder="문제의 설명을 입력하세요."
                value={description}
                error={descriptionError}
                onChange={(e) => setDescription(e.target.value)}
              />
              <div className="grid gap-5 min-[1000px]:grid-cols-2">
                <FormField
                  label="입력 형식"
                  multiline
                  placeholder={judgeMode === "PYTEST"
                    ? "구현할 함수의 인자를 설명하세요."
                    : "입력값의 형식을 설명하세요."}
                  value={inputFormat}
                  onChange={(e) => setInputFormat(e.target.value)}
                />
                <FormField
                  label="출력 형식"
                  multiline
                  placeholder={judgeMode === "PYTEST"
                    ? "구현할 함수의 반환값을 설명하세요."
                    : "출력값의 형식을 설명하세요."}
                  value={outputFormat}
                  onChange={(e) => setOutputFormat(e.target.value)}
                />
              </div>
            </div>
          </Card>
          <Card title="실행 조건">
            <div className="grid gap-5">
              <Select
                label="채점 방식"
                value={judgeMode}
                options={[
                  { value: "STDIO", label: "입출력 비교 (STDIO)" },
                  { value: "PYTEST", label: "pytest (PYTEST)" },
                ]}
                onChange={(value) => {
                  setJudgeMode(value === "PYTEST" ? "PYTEST" : "STDIO");
                  setRegistrationError("");
                  setTestCodeErrors([]);
                }}
              />
              <div className="flex items-center justify-between gap-4 rounded-[14px] border border-border bg-th-bg px-6 py-[18px]">
                <div>
                  <strong className="block text-base leading-6">채점 언어</strong>
                  <span className="block text-sm leading-5 text-fg-secondary">
                    이 서비스는 Python 과제만 지원합니다.
                  </span>
                </div>
                <Badge tone="info" large>
                  {environment ? `Python ${environment.pythonVersion}` : "Python"}
                </Badge>
              </div>
              <div className="grid gap-2">
                <h3 className="m-0 text-sm font-bold text-fg">사용 가능한 외부 패키지</h3>
                {!judgeEnvironment && (
                  <p role="status" className="m-0 text-sm text-fg-secondary">
                    채점 환경 정보를 불러오는 중이에요.
                  </p>
                )}
                {judgeEnvironment && "error" in judgeEnvironment && (
                  <div className="flex flex-wrap items-center gap-3">
                    <ErrorMessage>{judgeEnvironment.error}</ErrorMessage>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        setJudgeEnvironment(undefined);
                        setEnvironmentAttempt((attempt) => attempt + 1);
                      }}
                    >
                      다시 시도
                    </Button>
                  </div>
                )}
                {environment && environment.packages.length > 0 && (
                  <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                    {environment.packages.map(({ name, version }) => (
                      <li key={name}>
                        <Badge>{`${name} ${version}`}</Badge>
                      </li>
                    ))}
                  </ul>
                )}
                {environment?.packages.length === 0 && (
                  <p className="m-0 text-sm text-fg-secondary">설치된 외부 패키지가 없어요.</p>
                )}
              </div>
              <div className="grid grid-cols-3 gap-5">
                <FormField
                  label="시간 제한 (초)"
                  type="number"
                  min={registeringPytest ? PYTEST_MINIMUM_LIMITS.timeLimitMs / 1000 : registering ? 0.1 : 1}
                  max={registering ? "10" : undefined}
                  step={registering ? "0.001" : undefined}
                  value={timeLimit}
                  help={registeringPytest ? `최소 ${PYTEST_MINIMUM_LIMITS.timeLimitMs / 1000}초` : undefined}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setResourceLimits((limits) => ({
                      ...limits,
                      [judgeMode]: { ...limits[judgeMode], timeLimit: value },
                    }));
                  }}
                />
                <FormField
                  label="메모리 제한 (MB)"
                  type="number"
                  min={registeringPytest ? PYTEST_MINIMUM_LIMITS.memoryLimitMb : registering ? 32 : 16}
                  max={registering ? "512" : undefined}
                  value={memoryLimit}
                  help={registeringPytest ? `최소 ${PYTEST_MINIMUM_LIMITS.memoryLimitMb}MB` : undefined}
                  onChange={(e) => {
                    const value = e.currentTarget.value;
                    setResourceLimits((limits) => ({
                      ...limits,
                      [judgeMode]: { ...limits[judgeMode], memoryLimit: value },
                    }));
                  }}
                />
              </div>
            </div>
          </Card>
        </>
      )}

      {step === 1 && judgeMode === "PYTEST" && (
        <Card
          title="pytest 테스트 코드"
          subtitle="공개·비공개 파일에 최상위 test_ 함수를 하나 이상 작성하세요."
        >
          <p className="m-0 mb-4 text-sm text-fg-secondary">
            학생 함수는 <code>from solution import ...</code>로 가져오세요. 클래스 테스트와{" "}
            <code>parametrize</code>는 지원하지 않아요.
          </p>
          <div className="grid gap-6">
            {([
              ["publicTestCode", "공개", "test_public.py", publicTestCode],
              ["hiddenTestCode", "비공개", "test_hidden.py", hiddenTestCode],
            ] as const).map(([field, label, filename, code]) => {
              const error = testCodeErrors.find((item) => item.field === field)?.reason;
              return (
                <section key={field} className="grid min-w-0 gap-3">
                  <h3 className="m-0 text-base font-bold text-fg">{label} 테스트 코드</h3>
                  <PytestFileDropZone
                    label={label}
                    disabled={navigationLocked}
                    onFiles={(files) => void loadPytestFile(field, files)}
                  />
                  {readingPytestFile === field && <p role="status" className="m-0 text-sm">파일을 불러오는 중이에요.</p>}
                  {error && <ErrorMessage>{error}</ErrorMessage>}
                  <CodeEditor
                    compact
                    ariaLabel={`${label} 테스트 코드 입력`}
                    filename={filename}
                    language="Python"
                    visibleLines={15}
                    value={code}
                    readOnly={saved || submitting || readingPytestFile === field}
                    onChange={(value) => updatePytestCode(field, value)}
                  />
                </section>
              );
            })}
          </div>
        </Card>
      )}

      {step === 1 && judgeMode === "STDIO" && (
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
                <legend className="px-2 text-base leading-6 font-bold">케이스 {index + 1}</legend>
                <div className="flex items-end justify-between gap-4">
                  <div className="w-[240px]">
                    <Select
                      label="공개 여부"
                      value={testCase.visibility}
                      onChange={(visibility) => updateTestCase(testCase.id, { visibility })}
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
                      setTestCases((cases) => cases.filter((item) => item.id !== testCase.id))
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
                    onChange={(e) => updateTestCase(testCase.id, { input: e.target.value })}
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
              icon={<Plus size={24} strokeWidth={1.75} />}
              onClick={addTestCase}
            >
              테스트케이스 추가
            </Button>
          </div>
        </Card>
      )}

      {step === 2 && registering && (
        <Card title="제출 정책">
          {selectedAssignment && (
            <dl className="m-0 mb-4 grid gap-2 text-sm">
              {ASSIGNMENT_POLICY_OPTIONS.map(({ key, label }) => (
                <div key={key} className="flex justify-between gap-3">
                  <dt>{label}</dt>
                  <dd className="m-0 text-fg-secondary">{formatAssignmentPolicy(selectedAssignment[key])}</dd>
                </div>
              ))}
            </dl>
          )}
          <PolicyRow title="재제출 허용" description="마감 전까지 여러 번 제출 가능">
            <Toggle checked={resubmission} onChange={setResubmission} label="허용" />
          </PolicyRow>
        </Card>
      )}
      {step === 2 && !registering && (
        <>
          <InspectionPolicyEditor
            policy={inspectionPolicy}
            onChange={setInspectionPolicy}
            disabled={saved}
          />
          <Card title="제출 정책">
            <PolicyRow title="재제출 허용" description="마감 전까지 여러 번 제출 가능">
              <Toggle checked={resubmission} onChange={setResubmission} label="허용" />
            </PolicyRow>
            <PolicyRow
              title="화면 이탈 기록 사용"
              description="화면 활성이 풀린 횟수와 벗어난 시간을 참고용으로 기록돼요. 점수에는 반영되지 않아요."
            >
              <Toggle checked={trackLeave} onChange={setTrackLeave} label="사용" />
            </PolicyRow>
            <div className="mt-6">
              <Banner type="info" title="점수 공개 정책">
                교수가 확정한 점수만 학생에게 공개됩니다.
              </Banner>
            </div>
          </Card>
        </>
      )}

      <div className="flex justify-end gap-3">
        {step > 0 && (
          <Button variant="secondary" disabled={navigationLocked} onClick={() => setStep(step - 1)}>
            이전
          </Button>
        )}
        {step < STEPS.length - 1 && (
          <Button
            variant={editingAssignment ? "secondary" : "primary"}
            disabled={navigationLocked}
            onClick={nextStep}
          >
            다음
          </Button>
        )}
        {editingAssignment ? (
          <Button disabled={navigationLocked} onClick={saveChanges}>
            변경사항 저장
          </Button>
        ) : (
          step === STEPS.length - 1 && !registrationClosed && (
            <Button disabled={navigationLocked} onClick={prepareRegistration}>
              문제 등록
            </Button>
          )
        )}
      </div>
      <ConfirmModal
        open={Boolean(pendingRegistration) && (!registrationClosed || submitting)}
        role="dialog"
        title="문제를 등록할까요?"
        description="문제는 선택한 과제에 추가되며 과제의 공개 일정과 마감을 따릅니다."
        confirmLabel="문제 등록"
        loading={submitting}
        onConfirm={() => void submitRegistration()}
        onCancel={() => {
          if (!submittingRef.current) setPendingRegistration(undefined);
        }}
      />
    </ProfessorLayout>
  );
}
