import { ASSIGNMENT_STATUS_LABEL } from "./professorAssignments";
import { ROUTES } from "../../routes";
import { useEffect, useMemo, useState } from "react";
import { errorMessage } from "../../api/client";
import { fetchCourseAssignments, type CourseAssignment } from "../../api/professorCourseAssignmentsApi";
import { fetchMyCourses } from "../../api/professorCoursesApi";
import { Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  ProfessorLayout,
  Badge,
  Button,
  Card,
  DataTable,
  EmptyState,
  ErrorMessage,
  IndexChip,
  PageHeader,
  Pagination,
  Select,
} from "../../components";
import { usePagination } from "./usePagination";
import { ClassAssignmentDetails } from "./ClassAssignmentDetails";
import {
  ASSIGNMENT_SORT_OPTIONS,
  formatAssignmentDeadline,
  getAssignmentStatus,
  sortAssignments,
  useAssignmentClock,
  type Assignment,
} from "./professorAssignments";
import { toProfessorClass } from "./professorClassData";

const STATUS_TONE = { PUBLISHED: "success", SCHEDULED: "info", CLOSED: "neutral" } as const;

type CourseAssignmentRow = Assignment & {
  classId: string;
  source: CourseAssignment;
};

async function loadAssignments(signal: AbortSignal): Promise<CourseAssignmentRow[]> {
  const courses = await fetchMyCourses(signal);
  const lists = await Promise.all(
    courses.map(async (course) => {
      const classId = toProfessorClass(course, []).id;
      const assignments = await fetchCourseAssignments(course.id, signal);
      return assignments.map((source): CourseAssignmentRow => ({
        id: source.id,
        title: source.title,
        classId,
        deadline: source.dueAt,
        status: "PUBLISHED",
        submitted: source.problems[0]?.submittedStudentCount ?? 0,
        total: source.studentCount ?? 0,
        flags: 0,
        source,
      }));
    }),
  );
  return lists.flat();
}

export function ProfessorProblems() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const detailKey = searchParams.get("assignment");
  const detailCourse = searchParams.get("course");
  const [assignments, setAssignments] = useState<CourseAssignmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void loadAssignments(controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setAssignments(data);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(errorMessage(reason, "과제 목록을 불러오지 못했어요."));
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [attempt]);

  const now = useAssignmentClock(assignments);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(ASSIGNMENT_SORT_OPTIONS[0].value);
  const filtered = useMemo(
    () =>
      assignments
        .filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
        .map((item) => ({ ...item, status: getAssignmentStatus(item, now) })),
    [assignments, query, now],
  );
  const pager = usePagination(
    sortAssignments(filtered, sort),
    5,
    JSON.stringify([query, sort]),
    true,
  );
  const detail = assignments.find(
    (item) => String(item.id) === detailKey && item.classId === detailCourse,
  );

  return (
    <ProfessorLayout onSearch={setQuery} searchPlaceholder="과제 검색">
      {detailKey && !loading && !error ? (
        <ClassAssignmentDetails
          key={`${detailCourse}/${detailKey}`}
          assignment={detail && { ...detail, status: getAssignmentStatus(detail, now) }}
          problems={detail?.source.problems}
          listPath={ROUTES.professorProblems}
        />
      ) : (
        <>
          <PageHeader
            responsive
            eyebrow="PROFESSOR · PROBLEMS"
            title="문제 관리"
            description="과제와 등록한 문제를 확인하세요."
            actions={
              <Button
                icon={<Plus size={24} strokeWidth={1.75} />}
                onClick={() => navigate(ROUTES.professorProblemNew)}
              >
                새 문제 등록
              </Button>
            }
          />

          <div className="self-end w-52">
            <Select
              label="과제 정렬"
              value={sort}
              onChange={setSort}
              options={ASSIGNMENT_SORT_OPTIONS}
            />
          </div>
          <Card padding="table" title="과제 목록" subtitle="마감과 제출 현황을 한눈에 확인하세요.">
            {error ? (
              <div className="flex flex-col items-start gap-3 p-5">
                <ErrorMessage>{error}</ErrorMessage>
                <Button
                  variant="secondary"
                  onClick={() => {
                    setError(undefined);
                    setLoading(true);
                    setAttempt((value) => value + 1);
                  }}
                >
                  다시 시도
                </Button>
              </div>
            ) : loading ? (
              <p className="p-5 text-sm text-fg-secondary" role="status">
                과제 목록을 불러오는 중이에요.
              </p>
            ) : (
              <DataTable
                horizontalScroll
                keyboardNavigation
                rows={pager.items}
                rowKey={(item) => `${item.classId}/${item.id}`}
                onRowClick={(item) =>
                  setSearchParams({ course: item.classId, assignment: String(item.id) })
                }
                empty={
                  <EmptyState
                    title="검색한 과제가 없어요"
                    description="다른 이름으로 검색해 보세요."
                  />
                }
                columns={[
                  {
                    key: "title",
                    header: "과제",
                    render: (item) => (
                      <span className="flex items-center gap-4">
                        <IndexChip>{String(item.id).padStart(2, "0")}</IndexChip>
                        <strong className="text-[17px] leading-6 text-fg">{item.title}</strong>
                      </span>
                    ),
                  },
                  {
                    key: "deadline",
                    header: "마감",
                    render: (item) => formatAssignmentDeadline(item.deadline, now),
                  },
                  {
                    key: "submitted",
                    header: "제출 수",
                    render: ({ source }) => {
                      const submitted = source.problems[0]?.submittedStudentCount;
                      return source.problems.length === 1 && submitted != null &&
                        source.studentCount != null ? `${submitted} / ${source.studentCount}` : "—";
                    },
                  },
                  {
                    key: "status",
                    header: "상태",
                    render: (item) => (
                      <Badge tone={STATUS_TONE[item.status]}>
                        {ASSIGNMENT_STATUS_LABEL[item.status]}
                      </Badge>
                    ),
                  },
                ]}
              />
            )}
            {!loading && !error && pager.show && (
              <Pagination
                page={pager.page}
                pageCount={pager.pageCount}
                onChange={pager.setPage}
                summary={pager.summary}
              />
            )}
          </Card>
        </>
      )}
    </ProfessorLayout>
  );
}
