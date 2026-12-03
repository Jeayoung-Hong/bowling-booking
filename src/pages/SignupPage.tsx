import { useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { Eye, EyeOff, Lock, Phone, User, UserRound } from "lucide-react";
import AuthShell, { inputCls } from "../components/AuthShell";
import { useAuth } from "../lib/AuthContext";
import { ApiError, checkLoginId } from "../lib/api";

// 서버(bowling-server/src/auth.ts)와 같은 규칙. 최종 판단은 항상 서버가 합니다.
const ID_RE = /^[a-z][a-z0-9_]{3,19}$/;
const PW_RE = /^(?=.*[A-Za-z])(?=.*\d)\S{8,64}$/;
const PHONE_RE = /^01[016789]\d{7,8}$/;
const NAME_RE = /^[가-힣A-Za-z][가-힣A-Za-z ]{1,19}$/;

type Field = "name" | "login_id" | "password" | "password2" | "phone";
type Errors = Partial<Record<Field, string>>;

/** 숫자만 남겨 010-1234-5678 형태로 자동 포맷 */
function formatPhone(raw: string): string {
  const d = raw.replace(/\D/g, "").slice(0, 11);
  if (d.length < 4) return d;
  if (d.length < 8) return `${d.slice(0, 3)}-${d.slice(3)}`;
  if (d.length === 10) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  return `${d.slice(0, 3)}-${d.slice(3, 7)}-${d.slice(7)}`;
}

function validate(f: Record<Field, string>): Errors {
  const e: Errors = {};
  const name = f.name.trim().replace(/\s+/g, " ");
  if (!name) e.name = "이름을 입력해 주세요.";
  else if (!NAME_RE.test(name)) e.name = "이름은 한글 또는 영문 2~20자로 입력해 주세요.";

  const id = f.login_id.trim().toLowerCase();
  if (!id) e.login_id = "아이디를 입력해 주세요.";
  else if (!ID_RE.test(id)) e.login_id = "아이디는 영문 소문자로 시작하는 4~20자(영문 소문자·숫자·_)여야 합니다.";

  if (!f.password) e.password = "비밀번호를 입력해 주세요.";
  else if (!PW_RE.test(f.password)) e.password = "비밀번호는 공백 없이 영문+숫자를 포함한 8~64자여야 합니다.";
  else if (f.password === id) e.password = "비밀번호는 아이디와 같을 수 없습니다.";

  if (!f.password2) e.password2 = "비밀번호를 한 번 더 입력해 주세요.";
  else if (f.password !== f.password2) e.password2 = "비밀번호가 일치하지 않습니다.";

  const phone = f.phone.replace(/\D/g, "");
  if (!phone) e.phone = "전화번호를 입력해 주세요.";
  else if (!PHONE_RE.test(phone)) e.phone = "전화번호 형식이 올바르지 않습니다. (예: 010-1234-5678)";
  return e;
}

export default function SignupPage() {
  const { user, signup } = useAuth();
  const navigate = useNavigate();
  const from = ((useLocation().state ?? {}) as { from?: string }).from ?? "/booking";

  const [form, setForm] = useState<Record<Field, string>>({ name: "", login_id: "", password: "", password2: "", phone: "" });
  const [errors, setErrors] = useState<Errors>({});
  const [idOk, setIdOk] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={from} replace />;

  const set = (k: Field, v: string) => {
    setForm((p) => ({ ...p, [k]: v }));
    setErrors((p) => ({ ...p, [k]: undefined }));
    if (k === "login_id") setIdOk(false);
  };

  /** 아이디 입력칸을 벗어나면 형식 + 중복을 미리 확인 (가입 시 서버가 한 번 더 확인) */
  const checkId = async () => {
    const id = form.login_id.trim().toLowerCase();
    if (!id) return;
    if (!ID_RE.test(id)) return setErrors((p) => ({ ...p, login_id: validate(form).login_id }));
    try {
      const { available } = await checkLoginId(id);
      if (available) setIdOk(true);
      else setErrors((p) => ({ ...p, login_id: "이미 사용 중인 아이디입니다." }));
    } catch {
      /* 확인 실패는 무시: 가입 시 서버가 최종 검증 */
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    const v = validate(form);
    setErrors(v);
    if (Object.keys(v).length > 0) return;

    setBusy(true);
    try {
      await signup({
        name: form.name.trim().replace(/\s+/g, " "),
        login_id: form.login_id.trim().toLowerCase(),
        password: form.password,
        phone: form.phone.replace(/\D/g, ""),
      });
      navigate(from, { replace: true }); // 가입 즉시 로그인 → 예약 흐름으로 복귀
    } catch (err) {
      if (err instanceof ApiError && err.code === "DUPLICATE_ID") {
        setErrors({ login_id: err.message });
      } else if (err instanceof ApiError && err.code === "DUPLICATE_PHONE") {
        setErrors({ phone: err.message });
      } else if (err instanceof ApiError && err.code === "VALIDATION") {
        const field = err.data?.field as string | undefined;
        const key: Field | undefined =
          field === "name" || field === "login_id" || field === "password" || field === "phone" ? field : undefined;
        if (key) setErrors({ [key]: err.message });
        else setFormError(err.message);
      } else {
        setFormError(err instanceof Error ? err.message : "회원가입에 실패했습니다.");
      }
    } finally {
      setBusy(false);
    }
  };

  const PwToggle = (
    <button
      type="button"
      onClick={() => setShowPw((s) => !s)}
      aria-label={showPw ? "비밀번호 숨기기" : "비밀번호 보기"}
      className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-slate-400 hover:text-slate-600"
    >
      {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
    </button>
  );

  return (
    <AuthShell subtitle="회원가입 후 바로 예약할 수 있어요">
      <form
        onSubmit={(e) => void submit(e)}
        noValidate
        className="space-y-5 rounded-2xl border border-slate-200 bg-white p-8 shadow-sm"
      >
        <div>
          <label htmlFor="su-name" className="mb-1.5 block text-sm font-medium text-slate-700">
            이름
          </label>
          <div className="relative">
            <UserRound className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="su-name"
              value={form.name}
              onChange={(e) => set("name", e.target.value)}
              autoComplete="name"
              placeholder="홍길동"
              aria-invalid={!!errors.name}
              className={inputCls(!!errors.name)}
            />
          </div>
          {errors.name && <p className="mt-1.5 text-xs text-red-500">{errors.name}</p>}
        </div>

        <div>
          <label htmlFor="su-id" className="mb-1.5 block text-sm font-medium text-slate-700">
            아이디
          </label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="su-id"
              value={form.login_id}
              onChange={(e) => set("login_id", e.target.value)}
              onBlur={() => void checkId()}
              autoComplete="username"
              autoCapitalize="none"
              placeholder="영문 소문자로 시작, 4~20자"
              aria-invalid={!!errors.login_id}
              className={inputCls(!!errors.login_id)}
            />
          </div>
          {errors.login_id && <p className="mt-1.5 text-xs text-red-500">{errors.login_id}</p>}
          {idOk && !errors.login_id && <p className="mt-1.5 text-xs text-emerald-600">사용할 수 있는 아이디입니다.</p>}
        </div>

        <div>
          <label htmlFor="su-pw" className="mb-1.5 block text-sm font-medium text-slate-700">
            비밀번호
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="su-pw"
              type={showPw ? "text" : "password"}
              value={form.password}
              onChange={(e) => set("password", e.target.value)}
              autoComplete="new-password"
              placeholder="영문+숫자 포함 8자 이상"
              aria-invalid={!!errors.password}
              className={`${inputCls(!!errors.password)} pr-10`}
            />
            {PwToggle}
          </div>
          {errors.password && <p className="mt-1.5 text-xs text-red-500">{errors.password}</p>}
        </div>

        <div>
          <label htmlFor="su-pw2" className="mb-1.5 block text-sm font-medium text-slate-700">
            비밀번호 확인
          </label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="su-pw2"
              type={showPw ? "text" : "password"}
              value={form.password2}
              onChange={(e) => set("password2", e.target.value)}
              autoComplete="new-password"
              placeholder="비밀번호를 다시 입력"
              aria-invalid={!!errors.password2}
              className={inputCls(!!errors.password2)}
            />
          </div>
          {errors.password2 && <p className="mt-1.5 text-xs text-red-500">{errors.password2}</p>}
        </div>

        <div>
          <label htmlFor="su-phone" className="mb-1.5 block text-sm font-medium text-slate-700">
            전화번호
          </label>
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              id="su-phone"
              inputMode="numeric"
              value={form.phone}
              onChange={(e) => set("phone", formatPhone(e.target.value))}
              autoComplete="tel"
              placeholder="010-1234-5678"
              aria-invalid={!!errors.phone}
              className={inputCls(!!errors.phone)}
            />
          </div>
          {errors.phone && <p className="mt-1.5 text-xs text-red-500">{errors.phone}</p>}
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
          {busy ? "가입 중…" : "회원가입"}
        </button>

        <p className="text-center text-sm text-slate-500">
          이미 계정이 있으신가요?{" "}
          <Link to="/login" state={{ from }} className="font-semibold text-blue-600 hover:underline">
            로그인
          </Link>
        </p>
      </form>
    </AuthShell>
  );
}
