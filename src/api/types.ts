export type Role = "STUDENT" | "PROFESSOR" | "ADMIN";

export interface FieldError {
  field: string;
  rejectedValue: unknown;
  reason: string;
}

export interface ApiSuccess<T> {
  success: true;
  code: string;
  message: string;
  data: T;
}

export interface ApiFailure {
  success: false;
  code: string;
  message: string;
  data: null;
  timestamp: string;
  path: string;
  errors: FieldError[] | null;
}

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  role: Role;
  studentNo: string | null;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface LoginData {
  accessToken: string;
  expiresIn: number;
  user: AuthUser;
}

/* ===== 수업 참여 (COURSE-02) ===== */
export interface JoinData {
  courseId: number;
  name: string;
  semester: string;
  professorName: string;
  joinedAt: string;
}

/* ===== 문제 · 제출 (PROB-04, RES-01, RES-02, SUB-01) ===== */
export type SubmissionApiStatus = "PENDING" | "RUNNING" | "DONE" | "FAILED";
/** SKIPPED: 실행하지 않은 케이스 (API 명세 v1.8에 없던 값, 이때 timeMs는 null) */
export type ApiVerdict = "AC" | "WA" | "TLE" | "MLE" | "RE" | "SKIPPED";
export type ProblemJudgeMode = "STDIO" | "PYTEST";


/** 문제 상세: 비공개 케이스는 개수(totalTestcaseCount)만 온다 */
export interface ProblemDetailData {
  id: number;
  assignmentId: number;
  courseId: number;
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  resubmitAllowed: boolean;
  dueAt: string;
  fullscreenRequired?: boolean;
  pasteBlocked?: boolean;
  activityLogged?: boolean;
  testcases: { no: number; input: string; expectedOutput: string }[];
  totalTestcaseCount: number;
  /** 채점 방식. 서버 pytest 배포 전에는 내려오지 않을 수 있고, 없으면 STDIO로 본다 */
  judgeMode?: ProblemJudgeMode;
  /** PYTEST 문제의 공개 테스트 파일 내용. STDIO면 null이거나 없다 */
  publicTestCode?: string | null;
}

/** 내 제출 목록의 한 항목 (최신순) */
export interface SubmissionSummary {
  id: number;
  status: SubmissionApiStatus;
  verdict: ApiVerdict | null;
  passedCount: number | null;
  totalCount: number;
  submittedAt: string;
  /** 성적 대상(마지막 제출) 여부 */
  isLatest: boolean;
  /** 100점 만점. 점수가 공개되기 전이거나 채점이 끝나지 않았으면 null (서버 RES-05 배포 전에는 없을 수 있다) */
  score?: number | null;
}

export interface TestcaseResult {
  no: number;
  isPublic: boolean;
  verdict: ApiVerdict;
  timeMs: number | null;
  /** PYTEST 방식의 테스트 함수 이름. STDIO면 없다 */
  name?: string | null;
  /** PYTEST 방식이면 input·expectedOutput은 null이다 */
  input: string | null;
  expectedOutput: string | null;
  /** STDIO는 실제 출력, PYTEST는 실패 메시지(통과하면 빈 문자열) */
  actualOutput: string | null;
}

/** 제출 상세. 채점 완료 전에는 verdict·시간·메모리가 null, testcases는 빈 배열 */
export interface SubmissionDetailData {
  id: number;
  problemId: number;
  status: SubmissionApiStatus;
  verdict: ApiVerdict | null;
  code: string;
  submittedAt: string;
  judgedAt: string | null;
  executionTimeMs: number | null;
  memoryKb: number | null;
  testcases: TestcaseResult[];
  /** 채점 방식. 서버 pytest 배포 전에는 없을 수 있다 */
  judgeMode?: ProblemJudgeMode;
  /** 마감 전에만 값이 있다 (마감 후에는 testcases에 포함되어 null) */
  hiddenPassed: number | null;
  hiddenTotal: number | null;
  flagged: boolean;
  /** 100점 만점. 공개 전이거나 채점이 끝나지 않았으면 null (서버 RES-05 배포 전에는 없을 수 있다) */
  score?: number | null;
  /** 과제의 점수가 지금 학생에게 공개돼 있는지 (서버 RES-05 배포 전에는 없을 수 있다) */
  scoreReleased?: boolean;
}

/** 과정 기록(PROC-04). 과정 기록 수집을 켠 과제의 제출에 함께 보낸다. 서버가 여덟 값을 모두 요구한다 */
export interface SubmitActivity {
  /** 문제 화면을 연 시각 (ISO-8601) */
  openedAt: string;
  /** 입력이 있었던 시간 합 (ms) */
  activeMs: number;
  /** 타이핑으로 넣은 글자 수 */
  insertedChars: number;
  deletedChars: number;
  /** 한 번의 입력으로 들어온 최대 글자 수 */
  maxInsertChars: number;
  /** 붙여넣기·끌어다 놓기 시도 횟수 (막힌 것 포함) */
  pasteAttempts: number;
  /** 붙여넣기로 실제 들어간 글자 수 */
  pastedChars: number;
  /** 제출하는 코드의 글자 수 */
  finalCodeLength: number;
}

export interface SubmitData {
  id: number;
  problemId: number;
  status: SubmissionApiStatus;
  submittedAt: string;
}

/* ===== 내 수업 · 과제 목록 (COURSE-03, PROB-03) ===== */
/** 내 수업 목록의 한 항목. joinCode는 교수만 값이 있고 학생은 null */
export interface CourseSummary {
  id: number;
  name: string;
  semester: string;
  professorName: string;
  joinCode: string | null;
  studentCount: number;
  assignmentCount: number;
}

/** 문제 목록에 붙는 내 마지막 제출 1건 (학생만, 제출이 없으면 null) */
export interface MySubmissionBrief {
  submissionId: number;
  status: SubmissionApiStatus;
  verdict: ApiVerdict | null;
  passedCount: number | null;
  totalCount: number;
  submittedAt: string;
  /** 100점 만점. 점수가 공개되기 전이거나 채점이 끝나지 않았으면 null (서버 RES-05 배포 전에는 없을 수 있다) */
  score?: number | null;
}

export interface AssignmentProblem {
  id: number;
  title: string;
  resubmitAllowed: boolean;
  /** 공개 + 비공개 케이스 합계 (PYTEST는 테스트 함수 개수) */
  testcaseCount: number;
  /** 채점 방식. 서버 pytest 배포 전에는 없을 수 있다 */
  judgeMode?: ProblemJudgeMode;
  /** 교수만 값, 학생은 null */
  submittedStudentCount: number | null;
  mySubmission: MySubmissionBrief | null;
}

/** 수업의 과제 한 건과 그 안의 문제들 */
export interface AssignmentItem {
  id: number;
  title: string;
  dueAt: string;
  /** 전체화면 필수. 서버(#52) 배포 전에는 내려오지 않을 수 있다 */
  fullscreenRequired?: boolean;
  /** 붙여넣기 차단. 서버(#52) 배포 전에는 내려오지 않을 수 있다 */
  pasteBlocked?: boolean;
  /** 과정 기록 수집(이탈 기록 저장). 서버(#52) 배포 전에는 내려오지 않을 수 있다 */
  activityLogged?: boolean;
  /** 지금 학생에게 점수가 공개돼 있는지. 서버 RES-05 배포 전에는 내려오지 않을 수 있다 */
  scoreReleased?: boolean;
  /** 점수 공개 시각(한국 시간). 공개를 정한 적이 없으면 null */
  scoreReleaseAt?: string | null;
  /** 교수만 값, 학생은 null */
  studentCount: number | null;
  problems: AssignmentProblem[];
}

/* ===== 코드 실행 (SUB-08) ===== */
/** 코드 실행 접수 응답. id로 결과를 조회한다. 공개 테스트케이스가 없는 문제만 바로 DONE이다 */
export interface RunData {
  id: number;
  problemId: number;
  status: SubmissionApiStatus;
  requestedAt: string;
}

/** 코드 실행의 케이스별 결과 (공개 케이스만). SKIPPED면 timeMs·actualOutput이 null이다 */
export interface RunTestcase {
  no: number;
  verdict: ApiVerdict;
  timeMs: number | null;
  input: string;
  expectedOutput: string;
  /** 실제 표준 출력. 1KB까지만 온다 */
  actualOutput: string | null;
  /** 표준 에러의 마지막 4KB (Python traceback). 에러 출력이 없으면 null */
  errorMessage: string | null;
}

/**
 * 코드 실행 결과. status가 PENDING·RUNNING이면 2초 간격으로 다시 조회한다.
 * testcases는 끝나기 전이거나 FAILED면 빈 배열이다. FAILED는 실행 시스템의 실패이고 학생 코드의 에러가 아니다.
 */
export interface RunDetailData {
  id: number;
  problemId: number;
  status: SubmissionApiStatus;
  requestedAt: string;
  finishedAt: string | null;
  testcases: RunTestcase[];
}
