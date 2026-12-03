import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, User } from "lucide-react";
import AuthShell, { inputCls } from "../components/AuthShell";
import { useAuth } from "../lib/AuthContext";
import { ApiError } from "../lib/api";

interface LocationState {
  from?: string;
  reason?: "required" | "expired" | "withdrawn";
}

const NOTICE: Record<NonNullable<LocationState["reason"]>, string> = {
  required: "예약하려면 로그인이 필요합니다.",
  expired: "로그인이 만료되었습니다. 다시 로그인해 주세요.",
  withdrawn: "회원 탈퇴가 완료되었습니다. 그동안 이용해 주셔서 감사합니다.",
};

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const state = (useLocation().state ?? {}) as LocationState;
  const from = state.from && state.from !== "/login" ? state.from : "/booking";

  const [id, setId] = useState("");
  const [pw, setPw] = useState("");
  const [showPw, setShowPw] = useState(false);
  const [errors, setErrors] = useState<{ id?: string; pw?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 이미 로그인된 상태면 바로 원래 가려던 곳으로
  if (user) return <Navigate to={from} replace />;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const next: { id?: string; pw?: string } = {};
    if (!id.trim()) next.id = "아이디를 입력해 주세요.";
    if (!pw) next.pw = "비밀번호를 입력해 주세요.";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length > 0) return;

    setBusy(true);
    try {
      await login(id.trim(), pw);
      navigate(from, { replace: true }); // 로그인 후 예약 흐름으로 복귀
    } catch (err) {
      // 아이디 없음/비밀번호 불일치는 서버가 같은 메시지로 응답(계정 존재 여부 노출 방지)
      setFormError(err instanceof ApiError ? err.message : "로그인에 실패했습니다.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell subtitle="로그인하고 레인을 예약하세요">
      {state.reason && (
        <p
          role="status"
          className="mb-4 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-center text-sm text-blue-700"
        >
          {NOTICE[state.reason]}
        </p>
      )}
      <form
        onSubmit={(e) => void handleSubmit(e)}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <div>
          <label htmlFor="id" className="mb-1.5 block text-sm font-medium text-slate-700">
            아이디
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="id"
              value={id}
              onChange={(e) => setId(e.target.value)}
              autoComplete="username"
              autoCapitalize="none"
              placeholder="아이디"
              aria-invalid={!!errors.id}
              className={inputCls(!!errors.id)}
            />
          </div>
          {errors.id && <p className="mt-1.5 text-xs text-red-500">{errors.id}</p>}
        </div>

        <div>
          <label htmlFor="pw" className="mb-1.5 block text-sm font-medium text-slate-700">
            비밀번호
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="pw"
              type={showPw ? "text" : "password"}
              value={pw}
              onChange={(e) => setPw(e.target.value)}
              autoComplete="current-password"
              placeholder="비밀번호"
              aria-invalid={!!errors.pw}
              className={`${inputCls(!!errors.pw)} pr-10`}
            />
            <button
              type="button"
              onClick={() => setShowPw((v) => !v)}
              aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
            >
              {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.pw && <p className="mt-1.5 text-xs text-red-500">{errors.pw}</p>}
        </div>

        {formError && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">
            {formError}
          </p>
        )}

        <button
          type="submit"
          disabled={busy}
          className="w-full rounded-xl bg-blue-600 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300"
        >
          {busy ? "로그인 중…" : "로그인"}
        </button>

        <p className="text-center text-sm text-slate-500">
          아직 계정이 없으신가요?{" "}
          <Link to="/signup" state={{ from }} className="font-semibold text-blue-600 hover:underline">
            회원가입
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
