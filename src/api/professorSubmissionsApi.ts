import { request } from "./client";
import type { ApiVerdict, ProblemJudgeMode, SubmissionApiStatus } from "./types";

export type SubmissionSuspicionLabel = { code: string; detail: string };

export type ProfessorSubmissionSummary = {
  studentId: number;
  studentName: string;
  studentNo: string | null;
  submission: {
    submissionId: number;
    status: SubmissionApiStatus;
    verdict: ApiVerdict | null;
    passedCount: number | null;
    totalCount: number;
    submittedAt: string;
    autoScore: number | null;
    finalScore: number | null;
    suspicionLabels: SubmissionSuspicionLabel[];
    tamperSuspected: boolean | null;
  } | null;
};

export type ProfessorSubmissionDetail = {
  id: number;
  problemId: number;
  studentId: number;
  studentName: string;
  studentNo: string | null;
  status: SubmissionApiStatus;
  verdict: ApiVerdict | null;
  code: string;
  submittedAt: string;
  judgedAt: string | null;
  executionTimeMs: number | null;
  memoryKb: number | null;
  judgeMode?: ProblemJudgeMode;
  testcases: {
    no: number;
    name?: string | null;
    isPublic: boolean;
    verdict: string;
    timeMs: number | null;
    input: string | null;
    expectedOutput: string | null;
    actualOutput: string | null;
  }[];
  autoScore: number | null;
  finalScore: number | null;
  adjustments: {
    beforeScore: number;
    afterScore: number;
    reason: string;
    adjustedAt: string;
  }[];
};

export type ProfessorSubmissionActivity = {
  submissionId: number;
  problemId: number;
  studentId: number;
  activityLogged: boolean;
  activity: {
    openedAt: string;
    activeMs: number;
    insertedChars: number;
    deletedChars: number;
    maxInsertChars: number;
    pasteAttempts: number;
    pastedChars: number;
    finalCodeLength: number;
  } | null;
  suspicionLabels: SubmissionSuspicionLabel[];
  tamperSuspected: boolean | null;
};

type ProfessorAwaySummary = {
  studentId: number;
  awayMs: number;
  openAwayCount: number;
};

export type ProfessorScoreAdjustment = { score: number; reason: string };

export async function adjustProfessorSubmissionScore(
  submissionId: number,
  change: ProfessorScoreAdjustment,
) {
  const result = await request<{ submissionId: number; autoScore: number; finalScore: number }>(
    `/professor/submissions/${submissionId}/score`,
    { method: "PATCH", body: JSON.stringify(change) },
  );
  if (result?.submissionId !== submissionId || !Number.isFinite(result.finalScore) ||
      !Number.isFinite(result.autoScore)) {
    throw new Error("저장된 점수를 확인할 수 없어요. 제출 상세를 다시 확인해 주세요.");
  }
  return result;
}

export async function fetchProfessorSubmissions(problemId: number, signal: AbortSignal) {
  const items = await request<ProfessorSubmissionSummary[]>(
    `/professor/problems/${problemId}/submissions`,
    { signal },
  );
  if (!Array.isArray(items)) throw new Error("제출 검토 목록을 불러오지 못했어요.");
  return items;
}

export async function fetchProfessorSubmissionDetail(submissionId: number, signal: AbortSignal) {
  const submission = await request<ProfessorSubmissionDetail | null>(
    `/professor/submissions/${submissionId}`,
    { signal },
  );
  if (
    submission !== null &&
    (submission?.id !== submissionId ||
      typeof submission.code !== "string" ||
      !Array.isArray(submission.testcases) ||
      !Array.isArray(submission.adjustments))
  ) {
    throw new Error("제출 상세를 불러오지 못했어요.");
  }
  return submission;
}

export async function fetchProfessorSubmissionActivity(submissionId: number, signal: AbortSignal) {
  const activity = await request<ProfessorSubmissionActivity | null>(
    "/professor/submissions/" + submissionId + "/activity",
    { signal },
  );
  if (activity !== null &&
      (activity?.submissionId !== submissionId || !Array.isArray(activity.suspicionLabels))) {
    throw new Error("제출 과정 기록을 불러오지 못했어요.");
  }
  return activity;
}

export async function fetchProfessorAwaySummary(
  problemId: number,
  studentId: number,
  signal: AbortSignal,
) {
  const query = new URLSearchParams({ studentId: String(studentId) });
  const items = await request<ProfessorAwaySummary[]>(
    `/professor/problems/${problemId}/away-events?${query}`,
    { signal },
  );
  const invalidResponse = "선택한 학생의 화면 이탈 기록을 불러오지 못했어요.";
  if (!Array.isArray(items)) throw new Error(invalidResponse);
  if (items.length === 0) return null;

  const summary = items.find((item) => item?.studentId === studentId);
  if (!summary) throw new Error(invalidResponse);
  return summary;
}
