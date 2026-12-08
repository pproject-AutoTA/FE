import { useState, type FormEvent } from "react";
import { BookOpen, Code2, Plus } from "lucide-react";
import {
  Badge,
  Button,
  Card,
  DataTable,
  FormField,
  PageHeader,
  Pagination,
  useToast,
} from "../../components";
import { ApiError, errorMessage } from "../../api/client";
import { joinCourse } from "../../api/enrollments";
import { useStudentCourseData, type CourseStat } from "./courseData";

/** 수업 이름 왼쪽 칩에 쓸 짧은 글자 */
const shortName = (name: string) => name.replace(/\s/g, "").slice(0, 2);

const TONES = ["blue", "purple", "green"] as const;

/** 한 페이지에 보여줄 수업 수 */
const PAGE_SIZE = 3;

const CHIP_TONE = {
  blue: "bg-blue-50 text-blue-600",
  purple: "bg-purple-bg text-purple-fg",
  green: "bg-success-bg text-success-fg",
} as const;

const EXAMPLE_CODE = "DS-7K92-QX";

export function StudentJoin() {
  const toast = useToast();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string>();
  const [page, setPage] = useState(1);
  const [joining, setJoining] = useState(false);
  // 수업에 참여하면 올려서 참여 중인 수업 목록을 다시 불러온다
  const [version, setVersion] = useState(0);
  const { data, error: loadError } = useStudentCourseData(version);
  const classes = data?.courseStats ?? [];

  const pageCount = Math.max(1, Math.ceil(classes.length / PAGE_SIZE));
  const start = (page - 1) * PAGE_SIZE;
  const pageRows = classes.slice(start, start + PAGE_SIZE);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (joining) return;
    const value = code.trim();
    if (!/^[A-Z0-9]+(-[A-Z0-9]+)+$/.test(value))
      return setError("올바른 수업 코드 형식이 아니에요");
    setError(undefined);
    setJoining(true);
    try {
      const joined = await joinCourse(value);
      toast("success", `${joined.name} 수업에 참여했어요.`);
      setCode("");
      setVersion((v) => v + 1);
    } catch (err) {
      const apiCode = err instanceof ApiError ? err.code : "";
      if (apiCode === "COURSE-002")
        setError("참여 코드에 해당하는 수업이 없어요");
      else if (apiCode === "COURSE-003") setError("이미 참여한 수업이에요");
      else if (apiCode === "COMMON-400") setError("수업 코드를 입력해 주세요");
      else toast("error", errorMessage(err));
    } finally {
      setJoining(false);
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="STUDENT · CLASSES"
        title="수업 참여"
        description="교수에게 받은 수업 코드를 입력해 새로운 수업에 참여하세요."
      />

      <div className="grid grid-cols-[2fr_3fr] items-stretch gap-7">
        <Card
          className="flex flex-col"
          icon={<Plus size={28} strokeWidth={1.75} />}
          title="수업 코드 입력"
          subtitle="코드를 확인한 뒤 참여할 수업 정보를 먼저 보여드려요."
        >
          <form
            onSubmit={submit}
            noValidate
            className="flex flex-1 flex-col border-t border-border pt-8"
          >
            <FormField
              label="수업 코드"
              placeholder={EXAMPLE_CODE}
              value={code}
              onChange={(e) => {
                setCode(e.target.value.toUpperCase());
                setError(undefined);
              }}
              icon={<Code2 size={22} strokeWidth={1.75} />}
              action={
                <Button type="submit" loading={joining} disabled={!code.trim()}>
                  참여하기
                </Button>
              }
              help="영문 대문자, 숫자와 하이픈을 포함한 코드를 입력하세요."
              error={error}
            />

            {/* 안내 박스는 카드 맨 아래에 붙여서, 오른쪽 카드와 높이가 달라도 균형이 맞게 한다 */}
            <div className="mt-auto pt-6">
              <div className="flex gap-4 rounded-xl bg-blue-25 px-7 py-6">
                <BookOpen
                  size={24}
                  strokeWidth={1.75}
                  className="mt-0.5 flex-none text-blue-600"
                  aria-hidden
                />
                <div>
                  <strong className="block text-base leading-6 font-bold text-blue-600">
                    수업 코드는 어디서 받나요?
                  </strong>
                  <p className="m-0 mt-1.5 text-sm leading-[22px] text-fg-secondary">
                    담당 교수가 수업 공지나 강의 시간에 전달한 코드를
                    입력하세요. 예시 코드는{" "}
                    <code className="rounded bg-surface px-1.5 py-0.5 font-mono text-xs">
                      {EXAMPLE_CODE}
                    </code>{" "}
                    입니다.
                  </p>
                </div>
              </div>
            </div>
          </form>
        </Card>

        <Card
          className="flex flex-col"
          padding="table"
          title="참여 중인 수업"
          subtitle={
            loadError
              ? "참여 중인 수업을 불러오지 못했어요."
              : `현재 ${classes.length}개 수업에 참여하고 있어요.`
          }
          action={<Badge tone="info">{classes.length}개</Badge>}
        >
          <div className="min-h-[320px] flex-1">
            <DataTable<CourseStat>
              rows={pageRows}
              rowKey={(r) => r.id}
              columns={[
                {
                  key: "name",
                  header: "수업",
                  width: "38%",
                  render: (r) => (
                    <div className="flex items-center gap-4">
                      <span
                        className={`grid h-11 w-12 flex-none place-items-center rounded-lg text-xs font-bold ${CHIP_TONE[TONES[r.id % TONES.length]]}`}
                      >
                        {shortName(r.name)}
                      </span>
                      <strong className="text-[15px] font-bold text-fg">
                        {r.name}
                      </strong>
                    </div>
                  ),
                },
                {
                  key: "professorName",
                  header: "교수",
                  width: "22%",
                  render: (r) => (
                    <span className="text-sm text-fg-secondary">
                      {r.professorName}
                    </span>
                  ),
                },
                {
                  key: "problemCount",
                  header: "문제 수",
                  width: "17%",
                  render: (r) => (
                    <strong className="text-sm text-fg">{r.problemCount}개</strong>
                  ),
                },
                {
                  key: "open",
                  header: "마감 전 과제",
                  render: (r) =>
                    r.openAssignmentCount > 0 ? (
                      <Badge tone="flag">{r.openAssignmentCount}개</Badge>
                    ) : (
                      <Badge tone="neutral">없음</Badge>
                    ),
                },
              ]}
            />
          </div>
          <Pagination
            page={page}
            pageCount={pageCount}
            onChange={setPage}
            summary={`총 ${classes.length}개 중 ${classes.length ? start + 1 : 0}–${start + pageRows.length}`}
          />
        </Card>
      </div>
    </>
  );
}
