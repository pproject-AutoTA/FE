import { request } from "./client";
import type { FieldError, ProblemJudgeMode } from "./types";

type StdioTestcase = { input: string; expectedOutput: string; isPublic: boolean };
export const PYTEST_FILE_LIMIT_BYTES = 64 * 1024;
export const PYTEST_MINIMUM_LIMITS = { timeLimitMs: 2000, memoryLimitMb: 128 } as const;

export type RegisterProblemBody = {
  title: string;
  description: string;
  inputFormat: string;
  outputFormat: string;
  timeLimitMs: number;
  memoryLimitMb: number;
  resubmitAllowed: boolean;
} & (
  | {
      judgeMode?: "STDIO";
      testcases: StdioTestcase[];
      publicTestCode?: null;
      hiddenTestCode?: null;
    }
  | {
      judgeMode: "PYTEST";
      testcases?: [];
      publicTestCode?: string | null;
      hiddenTestCode?: string | null;
    }
);

type RegisteredProblem = {
  id: number;
  assignmentId: number;
  title: string;
  testcaseCount: number;
  judgeMode: ProblemJudgeMode;
};

export function registerProfessorProblem(assignmentId: number, body: RegisterProblemBody) {
  return request<RegisteredProblem>(`/professor/assignments/${assignmentId}/problems`, {
    method: "POST",
    body: JSON.stringify(body),
  });
}

export function validateProblemRegistration(value: unknown): FieldError[] {
  const body = (value && typeof value === "object" ? value : {}) as Partial<RegisterProblemBody>;
  const errors: FieldError[] = [];
  const add = (field: string, rejectedValue: unknown, reason: string) =>
    errors.push({ field, rejectedValue: rejectedValue ?? null, reason });

  if (typeof body.title !== "string" || !body.title.trim() || body.title.length > 100) {
    add("title", body.title, "문제 제목은 1~100자로 입력해주세요.");
  }
  for (const [field, label] of [
    ["description", "문제 설명"],
    ["inputFormat", "입력 형식"],
    ["outputFormat", "출력 형식"],
  ] as const) {
    if (typeof body[field] !== "string" || !body[field].trim()) {
      add(field, body[field], `${label}을 입력해주세요.`);
    }
  }
  const pytest = body.judgeMode === "PYTEST";
  for (const [field, label, min, max] of [
    ["timeLimitMs", "시간 제한(ms)", pytest ? PYTEST_MINIMUM_LIMITS.timeLimitMs : 100, 10000],
    ["memoryLimitMb", "메모리 제한(MB)", pytest ? PYTEST_MINIMUM_LIMITS.memoryLimitMb : 32, 512],
  ] as const) {
    const limit = body[field];
    if (typeof limit !== "number" || !Number.isInteger(limit) || limit < min || limit > max) {
      add(field, limit, `${label}을 ${min}~${max} 범위의 정수로 입력해주세요.`);
    }
  }
  if (typeof body.resubmitAllowed !== "boolean") {
    add("resubmitAllowed", body.resubmitAllowed, "재제출 허용 여부를 선택해주세요.");
  }

  const { judgeMode, publicTestCode, hiddenTestCode, testcases } = body;
  if (judgeMode !== undefined && judgeMode !== "STDIO" && judgeMode !== "PYTEST") {
    add("judgeMode", judgeMode, "채점 방식을 선택해주세요.");
    return errors;
  }

  if (judgeMode === "PYTEST") {
    if (testcases !== undefined && (!Array.isArray(testcases) || testcases.length !== 0)) {
      add("testcases", testcases, "pytest 문제는 입출력 테스트케이스를 보낼 수 없어요.");
    }
    const encoder = new TextEncoder();
    for (const [field, label] of [
      ["publicTestCode", "공개 테스트 코드"],
      ["hiddenTestCode", "비공개 테스트 코드"],
    ] as const) {
      const code = body[field];
      if (code == null) continue;
      if (typeof code !== "string") {
        add(field, code, `${label}를 입력해주세요.`);
      } else if (encoder.encode(code).byteLength > PYTEST_FILE_LIMIT_BYTES) {
        add(field, null, `${label}는 UTF-8 기준 64KB 이하여야 해요.`);
      }
    }
    if (!(typeof publicTestCode === "string" && publicTestCode.trim()) &&
        !(typeof hiddenTestCode === "string" && hiddenTestCode.trim())) {
      add("publicTestCode", publicTestCode, "공개 또는 비공개 테스트 코드를 한 개 이상 입력해주세요.");
    }
    return errors;
  }

  if (publicTestCode != null) {
    add("publicTestCode", publicTestCode, "입출력 비교 문제는 pytest 코드를 보낼 수 없어요.");
  }
  if (hiddenTestCode != null) {
    add("hiddenTestCode", hiddenTestCode, "입출력 비교 문제는 pytest 코드를 보낼 수 없어요.");
  }
  if (!Array.isArray(testcases) || testcases.length === 0) {
    add("testcases", body.testcases, "테스트케이스를 한 개 이상 추가해주세요.");
  } else {
    testcases.forEach((testcase, index) => {
      for (const [field, type] of [
        ["input", "string"],
        ["expectedOutput", "string"],
        ["isPublic", "boolean"],
      ] as const) {
        if (typeof testcase?.[field] !== type) {
          add(`testcases[${index}].${field}`, testcase?.[field], "테스트케이스의 필수 항목입니다.");
        }
      }
    });
  }
  return errors;
}
