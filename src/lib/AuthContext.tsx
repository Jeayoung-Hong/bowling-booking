import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  ApiError,
  fetchMe,
  getToken,
  loginApi,
  setToken,
  signup as signupApi,
  withdrawApi,
  type Member,
} from "./api";

interface AuthState {
  /** 로그인한 회원 (없으면 null) */
  user: Member | null;
  /** 앱 시작 시 저장된 토큰을 서버에서 확인하는 중 */
  loading: boolean;
  login: (loginId: string, password: string) => Promise<void>;
  signup: (input: { name: string; login_id: string; password: string; phone: string }) => Promise<void>;
  /** 서버의 최신 내 정보(노쇼 횟수 등)로 갱신 */
  refreshUser: () => Promise<void>;
  logout: () => void;
  /** 성공 시 자동 로그아웃. 진행 중 예약이 있으면 ApiError(409, ACTIVE_RESERVATIONS) */
  withdraw: (password: string) => Promise<void>;
}

const Ctx = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Member | null>(null);
  const [loading, setLoading] = useState(() => !!getToken());

  // 새로고침 시: 저장된 토큰이 아직 유효한지(만료/탈퇴 여부 포함) 서버에서 확인
  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    fetchMe()
      .then(({ member }) => !cancelled && setUser(member))
      .catch((e: unknown) => {
        // 401 → 토큰이 무효. 서버 연결 실패는 토큰을 지우지 않고 비로그인 상태로만 둠
        if (e instanceof ApiError && e.status === 401) setToken(null);
        if (!cancelled) setUser(null);
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const logout = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  // useMemo 안에 두면 user 가 바뀔 때마다 새 함수가 되어 useEffect 가 무한 반복되므로 따로 고정
  const refreshUser = useCallback(async () => {
    try {
      setUser((await fetchMe()).member);
    } catch {
      /* 401 은 예약/내 예약 화면의 각 요청에서 처리 */
    }
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      loading,
      logout,
      login: async (loginId, password) => {
        const r = await loginApi({ login_id: loginId, password });
        setToken(r.token);
        setUser(r.member);
      },
      refreshUser,
      signup: async (input) => {
        const r = await signupApi(input);
        setToken(r.token); // 가입 직후 자동 로그인
        setUser(r.member);
      },
      withdraw: async (password) => {
        await withdrawApi(password);
        logout();
      },
    }),
    [user, loading, logout, refreshUser],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): AuthState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useAuth 는 AuthProvider 안에서만 사용할 수 있습니다.");
  return v;
}
