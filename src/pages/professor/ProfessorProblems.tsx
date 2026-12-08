import { useMemo, useState } from "react";
import { Plus } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Badge, Button, Card, DataTable, EmptyState, IndexChip, PageHeader, Pagination, Select } from "../../components";
import { ProfessorLayout } from "../../components/layout/ProfessorSidebar";
import { usePagination } from "./usePagination";
import { ClassAssignmentDetails } from "./ClassAssignmentDetails";
import { ASSIGNMENT_SORT_OPTIONS, getAssignmentStatus, readProfessorAssignments, sortAssignments, useAssignmentClock, type AssignmentView } from "./professorAssignments";

const STATUS_TONE = { 공개: "success", 예약: "info", 종료: "neutral" } as const;
export function ProfessorProblems() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const detailKey = searchParams.get("assignment");
  const [assignments] = useState(readProfessorAssignments);
  const now = useAssignmentClock(assignments);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(ASSIGNMENT_SORT_OPTIONS[0].value);
  const filtered = useMemo(() => assignments
    .filter((item) => item.title.toLowerCase().includes(query.trim().toLowerCase()))
    .map((item) => ({ ...item, status: getAssignmentStatus(item, now) })), [assignments, query, now]);
  const pager = usePagination(sortAssignments(filtered, sort), 5, JSON.stringify([query, sort]), true);
  const detail = detailKey ? assignments.find((item) => item.editKey === detailKey) : undefined;

  const openAssignment = (item: AssignmentView) => {
    if (!item.editKey) return;
    const params = { assignment: item.editKey };
    setSearchParams(params);
  };

  return (
    <ProfessorLayout onSearch={setQuery} searchPlaceholder="과제 검색">
      {detailKey ? (
        <ClassAssignmentDetails assignment={detail && { ...detail, status: getAssignmentStatus(detail, now) }} listPath="/professor/problems" />
      ) : (
        <>
          <PageHeader
            eyebrow="PROFESSOR · PROBLEMS" title="문제 관리" description="과제와 등록한 문제를 확인하세요."
            actions={<Button icon={<Plus size={20} strokeWidth={1.75} />} onClick={() => navigate("/professor/problems/new")}>새 문제 등록</Button>}
          />

          <div className="self-end w-52">
            <Select label="과제 정렬" value={sort} onChange={setSort} options={ASSIGNMENT_SORT_OPTIONS} />
          </div>
          <Card padding="table" title="과제 목록" subtitle="마감과 제출 현황을 한눈에 확인하세요.">
            <DataTable<AssignmentView>
              rows={pager.items} rowKey={(item) => item.id} onRowClick={openAssignment}
              empty={<EmptyState title="검색한 과제가 없어요" description="다른 이름으로 검색해 보세요." />}
              columns={[
                {
                  key: "title", header: "과제",
                  render: (item) => (
                    <span className="flex items-center gap-4">
                      <IndexChip>{String(item.id).padStart(2, "0")}</IndexChip>
                      <strong className="text-[17px] leading-6 text-fg">{item.title}</strong>
                    </span>
                  ),
                },
                { key: "due", header: "마감" },
                { key: "submitted", header: "제출 수", render: (item) => <strong className="text-fg">{item.submitted} / {item.total}</strong> },

                { key: "status", header: "상태", render: (item) => <Badge tone={STATUS_TONE[item.status]}>{item.status}</Badge> },
              ]}
            />
            {pager.show && <Pagination page={pager.page} pageCount={pager.pageCount} onChange={pager.setPage} summary={pager.summary} />}
          </Card>
        </>
      )}
    </ProfessorLayout>
  );
}
