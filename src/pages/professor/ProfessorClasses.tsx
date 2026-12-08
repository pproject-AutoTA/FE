import { useState } from "react";
import { ArrowLeft, Code2, Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import {
  Badge, Button, Card, ClassCodeBox, DataTable, EmptyState, FormField, Modal, PageHeader,
  Pagination, Select, useToast,
} from "../../components";
import { ProfessorLayout } from "../../components/layout/ProfessorSidebar";
import { ClassAssignmentDetails } from "./ClassAssignmentDetails";
import { ASSIGNMENT_SORT_OPTIONS, getAssignmentStatus, readProfessorAssignments, sortAssignments, useAssignmentClock, type AssignmentState } from "./professorAssignments";
import { usePagination } from "./usePagination";
import { readProfessorClasses, saveProfessorClasses, type ClassInfo } from "./professorClassData";

const SEMESTER_PATTERN = /^\d{4}-[1-9]$/;
const STATUS_TONE = { 공개: "success", 예약: "info", 종료: "neutral" } as const satisfies Record<AssignmentState, "success" | "info" | "neutral">;

const randomPart = (length: number) => Math.random().toString(36).slice(2, 2 + length).toUpperCase();

export function ProfessorClasses() {
  const navigate = useNavigate();
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [classes, setClasses] = useState(readProfessorClasses);
  const courseId = searchParams.get("course");
  const legacyIndex = Number(searchParams.get("class") ?? -1);
  const selected = courseId ? classes.findIndex((course) => course.id === courseId) : legacyIndex;
  const [query, setQuery] = useState("");
  const [assignmentSort, setAssignmentSort] = useState(ASSIGNMENT_SORT_OPTIONS[0].value);
  const [showNew, setShowNew] = useState(false);
  const [newName, setNewName] = useState("");
  const [newNameError, setNewNameError] = useState("");
  const [newTerm, setNewTerm] = useState("");
  const [newTermError, setNewTermError] = useState("");
  const current = classes[selected];
  const [allAssignments] = useState(readProfessorAssignments);
  const now = useAssignmentClock(allAssignments);
  const assignments = allAssignments
    .filter((item) => item.classId === current?.id)
    .map((item) => ({ ...item, status: getAssignmentStatus(item, now) }));
  const assignmentKey = searchParams.get("assignment");

  const updateClasses = (nextClasses: ClassInfo[]) => {
    try {
      saveProfessorClasses(nextClasses);
    } catch {
      toast("error", "수업을 저장하지 못했어요. 브라우저 저장 공간을 확인해주세요.");
      return false;
    }
    setClasses(nextClasses);
    return true;
  };
  const closeNew = () => { setShowNew(false); setNewName(""); setNewNameError(""); setNewTerm(""); setNewTermError(""); };
  const createClass = () => {
    const title = newName.trim();
    if (!title) { setNewNameError("수업명을 입력해주세요"); return; }
    const term = newTerm.trim();
    if (!SEMESTER_PATTERN.test(term)) {
      setNewTermError("학기를 YYYY-N 형식으로 입력해주세요. N은 1부터 9까지예요.");
      return;
    }
    const next: ClassInfo = { id: `local-${classes.length}`, title, term, count: 0, code: `CL-${randomPart(4)}-${randomPart(2)}`, open: true };
    if (!updateClasses([...classes, next])) return;
    closeNew();
    toast("success", "새 수업을 만들었어요.");
  };
  const keyword = query.trim().toLowerCase();
  const filteredClasses = classes.filter((item) => item.title.toLowerCase().includes(keyword) || item.code.toLowerCase().includes(keyword));
  const classPager = usePagination(filteredClasses, 5, keyword, true);
  const assignmentPager = usePagination(sortAssignments(assignments, assignmentSort), 5, JSON.stringify([current?.id, assignmentSort]), true);

  return (
    <ProfessorLayout onSearch={setQuery} searchPlaceholder="수업 이름 또는 코드 검색">
      {current && assignmentKey ? (
        <ClassAssignmentDetails
          assignment={assignments.find((item) => item.editKey === assignmentKey)}
          listPath={`/professor/classes?course=${encodeURIComponent(current.id)}`}
        />
      ) : (
        <>
          <PageHeader
            eyebrow="PROFESSOR · CLASSES" title={current ? current.title : "수업 관리"}
            description={current ? `${current.term} 수업 정보와 과제 목록을 확인하세요.` : "내 수업을 선택해 상세 정보와 과제를 확인하세요."}
            actions={current
              ? <Button variant="secondary" icon={<ArrowLeft size={20} strokeWidth={1.75} />} onClick={() => navigate("/professor/classes")}>내 수업 목록</Button>
              : <Button icon={<Plus size={20} strokeWidth={1.75} />} onClick={() => setShowNew(true)}>새 수업 만들기</Button>}
          />

          {!current ? (
            <Card padding="table" title="내 수업" subtitle="관리할 수업을 선택하면 상세 정보로 이동해요." action={<Badge tone="info">{classes.length}개</Badge>}>
              <DataTable<ClassInfo>
                rows={classPager.items} rowKey={(item) => item.id} onRowClick={(item) => setSearchParams({ course: item.id })}
                empty={<EmptyState title="검색 결과가 없어요" description="다른 수업 이름이나 코드로 검색해 보세요." />}
                columns={[
                  { key: "title", header: "수업", render: (item) => <strong className="text-fg">{item.title}</strong> },
                  { key: "term", header: "학기" },
                  { key: "count", header: "수강생", render: (item) => <strong className="text-fg">{item.count}명</strong> },
                  { key: "code", header: "수업 코드", render: (item) => <span className="font-mono tracking-[.04em]">{item.code}</span> },

                ]}
              />
              {classPager.show && <Pagination page={classPager.page} pageCount={classPager.pageCount} onChange={classPager.setPage} summary={classPager.summary} />}
            </Card>
          ) : (
            <>
              <Card
                icon={<Code2 size={24} strokeWidth={1.75} />}
                title="수업 상세 정보"
                subtitle={`${current.term} · ${current.count}명 참여 중`}
              >
                <div className="max-w-lg">
                  <p className="m-0 mb-3 text-[15px] leading-5 font-bold">학생 참여 코드</p>
                  <ClassCodeBox
                    code={current.code}
                    onCopy={() => toast("success", "수업 코드를 복사했어요.")}
                    hideReissue
                  />
                  <p className="m-0 mt-3.5 text-sm leading-5 text-fg-secondary">
                    학생에게 이 코드를 전달해 수업에 참여하도록 안내하세요.
                  </p>
                </div>
              </Card>

                <div className="self-end w-52">
                  <Select label="과제 정렬" value={assignmentSort} onChange={setAssignmentSort} options={ASSIGNMENT_SORT_OPTIONS} />
                </div>
                <Card
                  padding="table" title="과제 목록" subtitle="과제를 선택하면 상세 정보를 볼 수 있어요."
                  action={<Button size="sm" icon={<Plus size={18} strokeWidth={1.75} />} onClick={() => navigate(`/professor/problems/new?course=${encodeURIComponent(current.id)}`)}>과제 등록</Button>}
                >
                  <DataTable
                    rows={assignmentPager.items} rowKey={(item) => item.id}
                    empty={<EmptyState title="등록된 과제가 없어요" description="과제 등록 버튼으로 첫 과제를 만들어 보세요." />}
                    onRowClick={(assignment) => {
                      if (!assignment.editKey) return;
                      const params = { course: current.id, assignment: assignment.editKey };
                      setSearchParams(params);
                    }}
                    columns={[
                      { key: "title", header: "과제", render: (item) => <strong className="text-fg">{item.title}</strong> },
                      { key: "due", header: "마감" },
                      { key: "submitted", header: "제출 수", render: (item) => <>{item.submitted} / {item.total}</> },
                      { key: "status", header: "상태", render: (item) => <Badge tone={STATUS_TONE[item.status]}>{item.status}</Badge> },
                    ]}
                  />
                  {assignmentPager.show && <Pagination page={assignmentPager.page} pageCount={assignmentPager.pageCount} onChange={assignmentPager.setPage} summary={assignmentPager.summary} />}
                </Card>
            </>
          )}
        </>
      )}

      <Modal
        open={showNew} onClose={closeNew} title="새 수업 만들기" description="수업 기본 정보를 입력하세요."
        footer={<><Button variant="secondary" onClick={closeNew}>취소</Button><Button onClick={createClass}>수업 만들기</Button></>}
      >
        <form className="grid gap-5" onSubmit={(e) => { e.preventDefault(); createClass(); }}>
          <FormField label="수업명" placeholder="예: 자료구조" autoFocus value={newName} error={newNameError} onChange={(e) => { setNewName(e.target.value); setNewNameError(""); }} />
          <FormField label="학기" placeholder="2026-2" value={newTerm} error={newTermError} onChange={(e) => { setNewTerm(e.target.value); setNewTermError(""); }} />
        </form>
      </Modal>
    </ProfessorLayout>
  );
}
