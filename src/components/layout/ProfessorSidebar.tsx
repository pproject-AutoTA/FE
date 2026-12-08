import { type ReactNode } from "react";
import { BookOpen, Home, Users } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { Sidebar, type MenuItem } from "./Sidebar";
import { SidebarHelpCard } from "./SidebarHelpCard";
import { Topbar } from "./Topbar";


const ICON = { size: 24, strokeWidth: 1.75 } as const;
const MENU: MenuItem[] = [
  { path: "/professor", label: "홈", icon: <Home {...ICON} /> },
  { path: "/professor/classes", label: "수업 관리", icon: <Users {...ICON} /> },
  { path: "/professor/problems", label: "문제 관리", icon: <BookOpen {...ICON} /> },
];

export interface ProfessorLayoutProps {
  /** 상단 검색창 입력을 받을 때만 넘긴다 */
  onSearch?: (query: string) => void;
  searchPlaceholder?: string;
  children: ReactNode;
}

/** 교수 화면 공통 틀: 학생 화면(StudentLayout)과 같은 Sidebar + Topbar 를 쓴다. 각 교수 화면이 이 틀로 직접 감싼다. */
export function ProfessorLayout({ onSearch, searchPlaceholder, children }: ProfessorLayoutProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  // /professor/problems/new 같은 하위 주소에서도 메뉴가 선택되게 한다. 홈은 정확히 같을 때만 선택한다.
  const activePath =
    MENU.map((m) => m.path)
      .filter((p) => pathname === p || (p !== "/professor" && pathname.startsWith(`${p}/`)))
      .sort((a, b) => b.length - a.length)[0] ?? "";

  return (
    <div className="grid min-h-screen min-w-[1440px] grid-cols-[384px_minmax(0,1fr)]">
      <Sidebar
        role="professor" userInitial="박" sectionLabel="강의 관리"
        menuItems={MENU} activePath={activePath} onNavigate={navigate}
        onLogout={() => navigate("/login")} // TODO: 로그아웃 API 연결
        helpCard={<SidebarHelpCard onClick={() => navigate("/professor/guide")} />}
      />
      <div className="min-w-0">
        <Topbar
          // TODO: 로그인 API 연결 후 로그인한 교수 정보로 교체
          user={{ name: "박서연 교수", sub: "컴퓨터공학과" }}
          hideNotifications
          onSearch={onSearch}
          searchPlaceholder={searchPlaceholder}
        />
        <main className="flex flex-col gap-7 px-14 pt-14 pb-[72px]">{children}</main>
      </div>
    </div>
  );
}
