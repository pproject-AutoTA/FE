import { useEffect, useState } from "react";
import { errorMessage } from "../../api/client";
import { fetchMyCourses, type Course } from "../../api/professorCoursesApi";
import { getUser } from "../../auth/storage";
import { ROUTES } from "../../routes";
import { ArrowRight, BookOpen, ListChecks } from "lucide-react";
import { useNavigate } from "react-router-dom";
import {
  Button,
  ProfessorLayout,
  Card,
  EmptyState,
  ErrorMessage,
  ListRow,
  PageHeader,
  StatCard,
} from "../../components";
import { toProfessorClass } from "./professorClassData";

const ICON = { size: 24, strokeWidth: 1.75 } as const;

export function ProfessorHome() {
  const navigate = useNavigate();
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<
    { courses: Course[] } | { error: string }
  >();

  useEffect(() => {
    const controller = new AbortController();
    void fetchMyCourses(controller.signal)
      .then((courses) => {
        if (!controller.signal.aborted) setResult({ courses });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ error: errorMessage(error, "수업 현황을 불러오지 못했어요.") });
        }
      });
    return () => controller.abort();
  }, [attempt]);

  const courses = result && "courses" in result ? result.courses : undefined;
  const assignmentCount = courses?.reduce((total, course) => total + course.assignmentCount, 0);
  const user = getUser();
  const professorName = user?.role === "PROFESSOR" ? user.name : courses?.[0]?.professorName;

  return (
    <ProfessorLayout>
      <PageHeader
        responsive
        title={professorName ? `안녕하세요, ${professorName} 교수님` : "교수 홈"}
        description="수업과 과제 운영 현황을 확인하고 필요한 업무를 이어가세요."
      />

      <div className="grid gap-4 min-[1000px]:grid-cols-2">
        <StatCard
          wrapValue
          icon={<BookOpen {...ICON} />}
          label="내 수업"
          value={courses?.length ?? "—"}
          aria-label="수업 관리로 이동"
          onClick={() => navigate(ROUTES.professorClasses)}
        />
        <StatCard
          wrapValue
          tone="green"
          icon={<ListChecks {...ICON} />}
          label="등록된 과제"
          value={assignmentCount ?? "—"}
        />
      </div>

      <Card
        padding="table"
        title="수업 현황"
        subtitle="담당 수업별 수강생 수와 등록된 과제를 확인하세요."
        action={
          <Button variant="link" type="button" onClick={() => navigate(ROUTES.professorClasses)}>
            전체 수업
            <ArrowRight size={24} strokeWidth={1.75} />
          </Button>
        }
      >
        {!result && (
          <p role="status" className="px-5 py-4 text-sm text-fg-secondary">
            수업 현황을 불러오는 중이에요.
          </p>
        )}
        {result && "error" in result && (
          <div className="flex flex-col items-start gap-3 px-5 py-4">
            <ErrorMessage>{result.error}</ErrorMessage>
            <Button
              variant="secondary"
              onClick={() => {
                setResult(undefined);
                setAttempt((value) => value + 1);
              }}
            >
              다시 시도
            </Button>
          </div>
        )}
        {courses?.length === 0 && <EmptyState title="등록된 수업이 없어요" />}
        {courses?.map((item) => {
          const course = toProfessorClass(item, []);
          return (
            <ListRow
              keyboardNavigation
              preserveTrailingWidth
              key={course.id}
              leading={<BookOpen {...ICON} aria-hidden />}
              title={course.title}
              subtitle={course.term}
              onClick={() =>
                navigate(`${ROUTES.professorClasses}?course=${encodeURIComponent(course.id)}`)
              }
              trailing={
                <>
                  <span className="w-24">
                    <small className="block text-sm leading-5 text-fg-secondary">수강생</small>
                    <b className="text-base leading-6">{course.count}명</b>
                  </span>
                  <span className="w-28">
                    <small className="block text-sm leading-5 text-fg-secondary">
                      과제
                    </small>
                    <b className="text-base leading-6">
                      {item.assignmentCount}개
                    </b>
                  </span>
                </>
              }
            />
          );
        })}
      </Card>

    </ProfessorLayout>
  );
}
