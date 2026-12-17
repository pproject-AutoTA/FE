import { request } from "./client";
import type { ApiVerdict, ProblemJudgeMode, SubmissionApiStatus } from "./types";

export type AssignmentPolicies = {
  fullscreenRequired: boolean;
  pasteBlocked: boolean;
  activityLogged: boolean;
};

export type CreateAssignmentBody = { title: string; dueAt: string } & {
  [Key in keyof AssignmentPolicies]?: AssignmentPolicies[Key] | null;
};

export function isValidAssignmentTitle(title: string) {
  return title.length >= 1 && title.length <= 100;
}

export function parseAssignmentDueAt(value: string) {
  const hasOffset = /(?:Z|[+-]\d{2}:?\d{2})$/i.test(value);
  return Date.parse(hasOffset ? value : `${value}+09:00`);
}

export type CreatedAssignment = AssignmentPolicies & {
  id: number;
  courseId: number;
  title: string;
  dueAt: string;
  problemCount: number;
};

export function createProfessorAssignment(courseId: number, body: CreateAssignmentBody) {
  return request<CreatedAssignment>(`/professor/courses/${courseId}/assignments`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export type CourseAssignment = AssignmentPolicies & {
  id: number;
  title: string;
  dueAt: string;
  scoreReleaseAt?: string | null;
  scoreReleased?: boolean;
  studentCount: number | null;
  problems: {
    id: number;
    title: string;
    resubmitAllowed: boolean;
    judgeMode?: ProblemJudgeMode;
    testcaseCount: number;
    submittedStudentCount: number | null;
    mySubmission: {
      submissionId: number;
      status: SubmissionApiStatus;
      verdict: ApiVerdict | null;
      passedCount: number | null;
      totalCount: number;
      submittedAt: string;
    } | null;
  }[];
};

export type AssignmentScoreRelease = { assignmentId: number; scoreReleaseAt: string };

export async function releaseProfessorAssignmentScores(
  assignmentId: number,
  releaseAt: string | null,
) {
  const result = await request<AssignmentScoreRelease>(
    `/professor/assignments/${assignmentId}/release`,
    { method: "POST", body: JSON.stringify({ releaseAt }) },
  );
  if (
    result?.assignmentId !== assignmentId ||
    typeof result.scoreReleaseAt !== "string" ||
    !Number.isFinite(parseAssignmentDueAt(result.scoreReleaseAt))
  ) {
    throw new Error("점수 공개 결과를 확인할 수 없어요. 과제 목록을 다시 불러와 주세요.");
  }
  return result;
}

export async function fetchCourseAssignments(courseId: number, signal: AbortSignal) {
  const assignments = await request<CourseAssignment[]>(`/courses/${courseId}/assignments`, {
    signal,
  });
  if (!Array.isArray(assignments)) {
    throw new Error("과제 목록을 불러오지 못했어요.");
  }
  return assignments;
}
