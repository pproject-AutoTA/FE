import "@fontsource/noto-sans-kr/400.css";
import "@fontsource/noto-sans-kr/500.css";
import "@fontsource/noto-sans-kr/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "./styles/tailwind.css";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "./components";
import { AdminHome } from "./pages/admin/AdminHome";
import { ROUTES } from "./routes";
import { AdminLogin, ContactAdmin, ForgotPassword, Login } from "./pages/auth";
import { ComponentGallery } from "./pages/ComponentGallery";
import {
  ProblemEditor,
  ProfessorClasses,
  ProfessorGuide,
  ProfessorHome,
  ProfessorProblems,
} from "./pages/professor";
import {
  StudentGuide,
  StudentHome,
  StudentJoin,
  StudentLayout,
  StudentNotices,
  StudentProblems,
  StudentResultDetail,
  StudentResults,
  StudentSubmit,
} from "./pages/student";
import { Showcase } from "./Showcase";
import { RequireAuth } from "./auth/RequireAuth";

createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <ToastProvider>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/admin/login" element={<AdminLogin />} />
        <Route path="/contact-admin" element={<ContactAdmin />} />

        {/* 학생: 공통 틀(StudentLayout) 안에 화면이 들어간다 */}
        <Route element={<RequireAuth role="STUDENT" />}>
          <Route path="/student" element={<StudentLayout />}>
            <Route index element={<StudentHome />} />
            <Route path="notices" element={<StudentNotices />} />
            <Route path="guide" element={<StudentGuide />} />
            <Route path="join" element={<StudentJoin />} />
            <Route path="problems" element={<StudentProblems />} />
            <Route path="submit" element={<StudentSubmit />} />
            <Route path="results" element={<StudentResults />} />
            <Route
              path="results/:submissionId"
              element={<StudentResultDetail />}
            />
          </Route>
        </Route>

        {/* 교수: 각 화면이 ProfessorLayout(사이드바·상단바)을 직접 감싼다 */}
        <Route element={<RequireAuth role="PROFESSOR" />}>
          <Route path="/professor" element={<ProfessorHome />} />
          <Route path="/professor/classes" element={<ProfessorClasses />} />
          <Route path="/professor/problems" element={<ProfessorProblems />} />
          <Route path="/professor/problems/new" element={<ProblemEditor />} />
          <Route path="/professor/guide" element={<ProfessorGuide />} />
        </Route>

        <Route element={<RequireAuth role="ADMIN" />}>
          <Route path={ROUTES.admin} element={<AdminHome />} />
        </Route>

        <Route path="/components" element={<ComponentGallery />} />
        {/* 서비스 화면 예시(나중에 정식 화면으로 교체) */}
        <Route path="/showcase" element={<Showcase />} />
        {/* 처음 접속(/)이나 없는 주소는 로그인 화면으로 */}
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    </ToastProvider>
  </BrowserRouter>,
);
