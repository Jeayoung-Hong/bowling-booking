// 공유 서버(bowling-server) 호출 계층 — 화면은 이 파일의 함수만 사용합니다.
const API_BASE = (import.meta.env.VITE_API_BASE as string | undefined) ?? "http://localhost:4000";

// ───────── 토큰 저장 ─────────
const TOKEN_KEY = "bowling.token";

export const getToken = (): string | null => {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
};
export const setToken = (t: string | null) => {
  try {
    if (t) localStorage.setItem(TOKEN_KEY, t);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* 저장소 사용 불가(시크릿 모드 등): 새로고침 시 로그아웃될 뿐 동작에는 지장 없음 */
  }
};

export class ApiError extends Error {
  constructor(
    message: string,
    public status: number,
    public code?: string,
    public data?: Record<string, unknown>,
  ) {
    super(message);
  }
}

async function request<T>(path: string, init?: { method: string; body?: unknown }): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (init?.body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method: init?.method ?? "GET",
      // 헤더가 없으면(공개 GET) preflight 도 생기지 않습니다.
      ...(Object.keys(headers).length ? { headers } : {}),
      ...(init?.body !== undefined ? { body: JSON.stringify(init.body) } : {}),
    });
  } catch {
    throw new ApiError("서버에 연결할 수 없습니다. bowling-server가 실행 중인지 확인해 주세요.", 0);
  }
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    const { message, code, ...rest } = (body ?? {}) as { message?: string; code?: string } & Record<string, unknown>;
    throw new ApiError(message ?? `요청에 실패했습니다. (${res.status})`, res.status, code, rest);
  }
  return body as T;
}

// ───────── 회원/인증 ─────────
export interface Member {
  member_id: number;
  name: string;
  login_id: string;
  phone: string;
  join_date: string;
  member_grade: "BRONZE" | "SILVER" | "GOLD" | "VIP";
  no_show_count: number;
}
export interface AuthResult {
  token: string;
  member: Member;
}

/** GET /api/auth/check-id?login_id= */
export const checkLoginId = (loginId: string) =>
  request<{ available: boolean; message?: string }>(`/api/auth/check-id?login_id=${encodeURIComponent(loginId)}`);

/** POST /api/auth/signup */
export const signup = (input: { name: string; login_id: string; password: string; phone: string }) =>
  request<AuthResult>("/api/auth/signup", { method: "POST", body: input });

/** POST /api/auth/login */
export const loginApi = (input: { login_id: string; password: string }) =>
  request<AuthResult>("/api/auth/login", { method: "POST", body: input });

/** GET /api/auth/me — 토큰이 유효한지 확인 */
export const fetchMe = () => request<{ member: Member }>("/api/auth/me");

/** POST /api/auth/withdraw — 진행 중 예약이 있으면 409 ACTIVE_RESERVATIONS */
export const withdrawApi = (password: string) =>
  request<{ ok: true }>("/api/auth/withdraw", { method: "POST", body: { password } });

// ───────── 내 예약 ─────────
export interface MyReservation {
  reservation_id: number;
  reservation_date: string;
  start_time: string;
  end_time: string;
  person_count: number;
  reservation_status: "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  lanes: number[];
  active: boolean;
  phase: "WAITING" | "IN_USE" | "STALE" | "ENDED";
  can_cancel: boolean;
  /** 자동 노쇼·레인 이동/취소 등 상태가 바뀐 사유 */
  status_note: string | null;
}

/** GET /api/me/reservations */
export const fetchMyReservations = () => request<{ reservations: MyReservation[] }>("/api/me/reservations");

/** POST /api/me/reservations/:id/cancel */
export const cancelMyReservation = (id: number) =>
  request<unknown>(`/api/me/reservations/${id}/cancel`, { method: "POST", body: {} });

// ───────── 가용성 조회 ─────────
export interface DayAvailability {
  date: string;
  blockedLanes: number[]; // 점검/고장 레인 번호
  bookings: { lane_number: number; start_time: string; end_time: string }[];
  /** 특정 시간대만 막힌 레인(선택 잠금) */
  blocks: { lane_number: number; start_time: string; end_time: string }[];
}

/** GET /api/availability?date=YYYY-MM-DD */
export const fetchAvailability = (date: string) => request<DayAvailability>(`/api/availability?date=${date}`);

// ───────── 예약 생성 ─────────
export interface CreateReservationInput {
  reservation_date: string;
  start_time: string;
  end_time: string;
  person_count: number;
  lane_numbers: number[];
}

/** POST /api/reservations — 로그인 필요(예약자는 토큰의 회원) */
export const createReservation = (input: CreateReservationInput) =>
  request<{ reservation_id: number }>("/api/reservations", { method: "POST", body: input });
