import { useEffect, useState, type ComponentProps } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { errorMessage } from "../../api/client";
import {
  fetchCourseAssignments,
  type CourseAssignment,
} from "../../api/professorCourseAssignmentsApi";
import { fetchMyCourses, type Course } from "../../api/professorCoursesApi";
import {
  fetchProfessorProblemDetails,
  type ProfessorProblemDetails,
} from "../../api/professorProblemDetailsApi";
import { Button, Card, ErrorMessage, Select, Skeleton } from "../../components";
import { ROUTES } from "../../routes";
import { GradingReviewView } from "./GradingReviewView";
import { useGradingReviewProcess } from "./useGradingReviewProcess";

type LoadResult<T> = { data: T } | { error: string };

function GradingReviewWithProcess(props: ComponentProps<typeof GradingReviewView>) {
  const process = useGradingReviewProcess(props.problemKey);
  return <GradingReviewView {...props} {...process} />;
}

export function GradingReview() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const [courses, setCourses] = useState<LoadResult<Course[]>>();
  const [assignments, setAssignments] = useState<{
    courseId: number;
    result: LoadResult<CourseAssignment[]>;
  }>();
  const [problemDetails, setProblemDetails] = useState<{
    problemId: number;
    result: LoadResult<ProfessorProblemDetails>;
  }>();
  const [attempt, setAttempt] = useState(0);
  const [detailAttempt, setDetailAttempt] = useState(0);

  const courseList = courses && "data" in courses ? courses.data : [];
  const selectedCourseId = params.get("course") ?? String(courseList[0]?.id ?? "");
  const courseId = courseList.find((course) => String(course.id) === selectedCourseId)?.id;
  const assignmentResult = assignments?.courseId === courseId ? assignments?.result : undefined;
  const assignmentList = assignmentResult && "data" in assignmentResult ? assignmentResult.data : [];
  const selectedAssignmentId = params.get("assignmentId") ?? String(assignmentList[0]?.id ?? "");
  const assignment = assignmentList.find((item) => String(item.id) === selectedAssignmentId);
  const problems = assignment?.problems ?? [];
  const selectedProblemId = params.get("problem") ?? String(problems[0]?.id ?? "");
  const selectedProblem = problems.find((item) => String(item.id) === selectedProblemId);
  const problemId = selectedProblem?.id;
  const detailResult =
    problemDetails?.problemId === problemId ? problemDetails?.result : undefined;
  const details = detailResult && "data" in detailResult ? detailResult.data : undefined;
  const problem = details && { ...details, judgeMode: details.judgeMode ?? selectedProblem?.judgeMode };

  useEffect(() => {
    const controller = new AbortController();
    void fetchMyCourses(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setCourses({ data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setCourses({ error: errorMessage(error, "수업 목록을 불러오지 못했어요.") });
        }
      });
    return () => controller.abort();
  }, [attempt]);

  useEffect(() => {
    if (courseId === undefined) return;
    const controller = new AbortController();
    void fetchCourseAssignments(courseId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAssignments({ courseId, result: { data } });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          const message = errorMessage(error, "과제 목록을 불러오지 못했어요.");
          setAssignments({ courseId, result: { error: message } });
        }
      });
    return () => controller.abort();
  }, [courseId, attempt]);

  useEffect(() => {
    if (problemId === undefined) return;
    const controller = new AbortController();
    void fetchProfessorProblemDetails(problemId, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setProblemDetails({ problemId, result: { data } });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          const message = errorMessage(error, "문제 정보를 불러오지 못했어요.");
          setProblemDetails({ problemId, result: { error: message } });
        }
      });
    return () => controller.abort();
  }, [problemId, detailAttempt]);

  const error =
    courses && "error" in courses
      ? courses.error
      : assignmentResult && "error" in assignmentResult
        ? assignmentResult.error
        : undefined;
  const loading = !courses || (courseId !== undefined && !assignmentResult);
  const emptyTitle =
    courseList.length === 0
      ? "담당 수업이 없어요"
      : courseId === undefined
        ? "수업을 다시 선택해 주세요"
        : assignmentList.length === 0
          ? "이 수업에 등록된 과제가 없어요"
          : !assignment
            ? "과제를 다시 선택해 주세요"
            : problems.length === 0
              ? "과제에 등록된 문제가 없어요"
              : "문제를 다시 선택해 주세요";

  const filters =
    courseList.length > 0 ? (
      <Card
        title="검토할 과제"
        action={courseId !== undefined && assignment ? (
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              const query = new URLSearchParams({
                course: String(courseId),
                assignmentId: String(assignment.id),
              });
              navigate(`${ROUTES.professorScores}?${query}`);
            }}
          >
            점수 공개
          </Button>
        ) : undefined}
      >
        <div className="grid gap-4 min-[1000px]:grid-cols-3">
          <Select
            label="수업"
            value={courseId === undefined ? "" : selectedCourseId}
            options={[
              { value: "", label: "수업 선택" },
              ...courseList.map((course) => ({ value: String(course.id), label: course.name })),
            ]}
            onChange={(course) => {
              if (course === selectedCourseId) return;
              setAssignments(undefined);
              setParams({ course });
            }}
          />
          {assignmentList.length > 0 && (
            <Select
              label="과제"
              value={assignment ? selectedAssignmentId : ""}
              options={[
                { value: "", label: "과제 선택" },
                ...assignmentList.map((item) => ({ value: String(item.id), label: item.title })),
              ]}
              onChange={(assignmentId) => setParams({ course: selectedCourseId, assignmentId })}
            />
          )}
          {problems.length > 0 && (
            <Select
              label="문제"
              value={selectedProblem ? selectedProblemId : ""}
              options={[
                { value: "", label: "문제 선택" },
                ...problems.map((item) => ({
                  value: String(item.id),
                  label: item.judgeMode === "PYTEST" ? `${item.title} · pytest` : item.title,
                })),
              ]}
              onChange={(problemId) =>
                setParams({
                  course: selectedCourseId,
                  assignmentId: selectedAssignmentId,
                  problem: problemId,
                })
              }
            />
          )}
        </div>
      </Card>
    ) : undefined;
  const requestError = error ? (
    <Card>
      <ErrorMessage>{error}</ErrorMessage>
      <Button
        variant="secondary"
        onClick={() => {
          setCourses(undefined);
          setAssignments(undefined);
          setProblemDetails(undefined);
          setAttempt((value) => value + 1);
        }}
      >
        다시 시도
      </Button>
    </Card>
  ) : undefined;
  const problemStatus =
    loading || (selectedProblem && !detailResult) ? (
      <div role="status" aria-label="문제 정보를 불러오는 중" className="grid gap-3">
        <Skeleton />
        <Skeleton />
        <Skeleton />
      </div>
    ) : detailResult && "error" in detailResult ? (
      <div className="grid gap-3">
        <ErrorMessage>{detailResult.error}</ErrorMessage>
        <Button
          variant="secondary"
          onClick={() => {
            setProblemDetails(undefined);
            setDetailAttempt((value) => value + 1);
          }}
        >
          다시 시도
        </Button>
      </div>
  ) : undefined;

  return (
    <GradingReviewWithProcess
      key={problemId}
      filters={filters}
      problemKey={problemId}
      requestError={requestError}
      problem={problem}
      problemTitle={selectedProblem?.title}
      problemStatus={problemStatus}
      emptyTitle={emptyTitle}
    />
  );
}
