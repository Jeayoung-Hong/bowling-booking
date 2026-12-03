import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import AppHeader from "../components/AppHeader";
import { useAuth } from "../lib/AuthContext";
import { ApiError, cancelMyReservation, fetchMyReservations, type MyReservation } from "../lib/api";

/** 서버가 탈퇴 차단 시 내려주는 문구와 동일 (서버 응답이 있으면 그것을 우선 표시) */
const WITHDRAW_BLOCKED_MESSAGE = "종료되지 않은 예약이 있어 탈퇴할 수 없습니다. 기존 예약을 완료하거나 취소한 후 다시 시도해 주세요.";

const WEEK = ["일", "월", "화", "수", "목", "금", "토"];
const fmtDate = (d: string) => {
  const [y, m, day] = d.split("-").map(Number);
  return `${y}.${m}.${day} (${WEEK[new Date(y, m - 1, day).getDay()]})`;
};

const BADGE: Record<string, { label: string; cls: string }> = {
  WAITING: { label: "예약 확정", cls: "bg-blue-50 text-blue-700" },
  IN_USE: { label: "이용 중", cls: "bg-emerald-50 text-emerald-700" },
  STALE: { label: "처리 대기", cls: "bg-amber-50 text-amber-700" },
  COMPLETED: { label: "이용 완료", cls: "bg-slate-100 text-slate-600" },
  CANCELLED: { label: "취소됨", cls: "bg-slate-100 text-slate-500" },
  NO_SHOW: { label: "노쇼", cls: "bg-red-50 text-red-600" },
};
const badgeOf = (r: MyReservation) => BADGE[r.active ? r.phase : r.reservation_status] ?? BADGE.COMPLETED;

function Row({ r, onCancel }: { r: MyReservation; onCancel?: (r: MyReservation) => void }) {
  const b = badgeOf(r);
  return (
    <li className="flex flex-wrap items-center justify-between gap-3 py-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold">{fmtDate(r.reservation_date)}</span>
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${b.cls}`}>{b.label}</span>
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {r.start_time}~{r.end_time} · {r.person_count}명 · 레인 {r.lanes.join(", ")}번
        </p>
        {r.status_note && <p className="mt-1 text-xs text-slate-500">ℹ {r.status_note}</p>}
        {r.active && !r.can_cancel && (
          <p className="mt-1 text-xs text-slate-400">
            {r.phase === "STALE"
              ? "종료 시간이 지났지만 매장 처리가 끝나지 않았어요. 매장에 문의해 주세요."
              : "이용이 시작된 예약은 매장에 문의해 주세요."}
          </p>
        )}
      </div>
      {onCancel && r.can_cancel && (
        <button
          type="button"
          onClick={() => onCancel(r)}
          className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-slate-50"
        >
          예약 취소
        </button>
      )}
    </li>
  );
}

function Modal({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 px-4"
      onClick={onClose}
      role="presentation"
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {children}
      </div>
    </div>
  );
}

export default function MyPage() {
  const { user, withdraw, refreshUser } = useAuth();
  const navigate = useNavigate();

  const [list, setList] = useState<MyReservation[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<MyReservation | null>(null);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [cancelError, setCancelError] = useState<string | null>(null);

  const [wdOpen, setWdOpen] = useState(false);
  const [wdPw, setWdPw] = useState("");
  const [wdBusy, setWdBusy] = useState(false);
  const [wdError, setWdError] = useState<string | null>(null);
  const [blocking, setBlocking] = useState<MyReservation[]>([]);

  const load = useCallback(async () => {
    try {
      const { reservations } = await fetchMyReservations();
      setList(reservations);
      setError(null);
    } catch (e) {
      if (e instanceof ApiError && e.status === 401) {
        navigate("/login", { replace: true, state: { from: "/my", reason: "expired" } });
        return;
      }
      setError(e instanceof Error ? e.message : "예약 내역을 불러오지 못했어요.");
    }
  }, [navigate]);

  useEffect(() => {
    void load();
    void refreshUser();
  }, [load, refreshUser]);

  const active = list?.filter((r) => r.active) ?? [];
  const history = (list?.filter((r) => !r.active) ?? []).slice().reverse();

  const doCancel = async () => {
    if (!cancelTarget) return;
    setCancelBusy(true);
    setCancelError(null);
    try {
      await cancelMyReservation(cancelTarget.reservation_id);
      setCancelTarget(null);
    } catch (e) {
      // 그 사이 매장에서 이용을 시작했다면 409 → 안내 후 목록 갱신
      setCancelError(e instanceof Error ? e.message : "취소하지 못했어요.");
    } finally {
      setCancelBusy(false);
      void load();
    }
  };

  const openWithdraw = () => {
    setWdPw("");
    setWdError(null);
    setBlocking([]);
    setWdOpen(true);
  };

  const doWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    if (!wdPw) return setWdError("비밀번호를 입력해 주세요.");
    setWdBusy(true);
    setWdError(null);
    setBlocking([]);
    try {
      await withdraw(wdPw);
      navigate("/login", { replace: true, state: { reason: "withdrawn" } });
    } catch (err) {
      if (err instanceof ApiError && err.code === "ACTIVE_RESERVATIONS") {
        setWdError(err.message || WITHDRAW_BLOCKED_MESSAGE);
        setBlocking((err.data?.reservations as MyReservation[] | undefined) ?? active);
        void load();
      } else if (err instanceof ApiError && err.status === 401) {
        navigate("/login", { replace: true, state: { from: "/my", reason: "expired" } });
      } else {
        setWdError(err instanceof Error ? err.message : "탈퇴 처리에 실패했습니다.");
      }
    } finally {
      setWdBusy(false);
    }
  };

  return (
    <div className="min-h-screen">
      <AppHeader active="my" />
      <main className="mx-auto max-w-3xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">내 예약</h1>

        {error && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{error}</span>
            <button type="button" onClick={() => void load()} className="shrink-0 font-semibold underline">
              다시 시도
            </button>
          </div>
        )}

        {user && (
          <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <h2 className="font-semibold">내 정보</h2>
            <dl className="mt-3 grid grid-cols-[6rem_1fr] gap-x-4 gap-y-2.5 text-sm">
              <dt className="text-slate-400">이름</dt>
              <dd>{user.name}</dd>
              <dt className="text-slate-400">아이디</dt>
              <dd>{user.login_id}</dd>
              <dt className="text-slate-400">비밀번호</dt>
              <dd>
                ●●●●●●●●{" "}
                <span className="text-xs text-slate-400">(암호화되어 저장되므로 확인할 수 없어요)</span>
              </dd>
              <dt className="text-slate-400">전화번호</dt>
              <dd>{user.phone}</dd>
              <dt className="text-slate-400">가입일</dt>
              <dd>{fmtDate(user.join_date)}</dd>
              <dt className="text-slate-400">노쇼 횟수</dt>
              <dd>{user.no_show_count}회</dd>
            </dl>
          </section>
        )}

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold">진행 중인 예약</h2>
          {!list ? (
            <p className="py-8 text-center text-sm text-slate-400">불러오는 중…</p>
          ) : active.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">진행 중인 예약이 없어요.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {active.map((r) => (
                <Row key={r.reservation_id} r={r} onCancel={setCancelTarget} />
              ))}
            </ul>
          )}
          {cancelError && !cancelTarget && <p className="mt-3 text-sm text-red-500">{cancelError}</p>}
        </section>

        <section className="mb-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <h2 className="font-semibold">지난 예약</h2>
          {list && history.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">지난 예약이 없어요.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((r) => (
                <Row key={r.reservation_id} r={r} />
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-2xl border border-red-100 bg-white p-6">
          <h2 className="font-semibold text-red-600">회원 탈퇴</h2>
          <p className="mt-1 text-sm text-slate-500">
            진행 중인 예약이 하나라도 있으면 탈퇴할 수 없어요. 예약을 이용 완료하거나 취소한 뒤 진행해 주세요.
          </p>
          <button
            type="button"
            onClick={openWithdraw}
            className="mt-4 rounded-xl border border-red-200 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-50"
          >
            회원 탈퇴
          </button>
        </section>
      </main>

      {cancelTarget && (
        <Modal onClose={() => !cancelBusy && setCancelTarget(null)}>
          <h3 className="text-lg font-bold">예약을 취소할까요?</h3>
          <p className="mt-2 text-sm text-slate-500">
            {fmtDate(cancelTarget.reservation_date)} {cancelTarget.start_time}~{cancelTarget.end_time} · 레인{" "}
            {cancelTarget.lanes.join(", ")}번
          </p>
          {cancelError && <p className="mt-3 text-sm text-red-500">{cancelError}</p>}
          <div className="mt-6 flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCancelTarget(null)}
              disabled={cancelBusy}
              className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
            >
              닫기
            </button>
            <button
              type="button"
              onClick={() => void doCancel()}
              disabled={cancelBusy}
              className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
            >
              {cancelBusy ? "취소 중…" : "예약 취소"}
            </button>
          </div>
        </Modal>
      )}

      {wdOpen && (
        <Modal onClose={() => !wdBusy && setWdOpen(false)}>
          <form onSubmit={(e) => void doWithdraw(e)}>
            <h3 className="text-lg font-bold">회원 탈퇴</h3>
            <p className="mt-2 text-sm text-slate-500">
              본인 확인을 위해 비밀번호를 입력해 주세요. 탈퇴하면 계정 정보가 삭제되며 되돌릴 수 없어요.
            </p>
            <input
              type="password"
              value={wdPw}
              onChange={(e) => setWdPw(e.target.value)}
              autoComplete="current-password"
              placeholder="비밀번호"
              autoFocus
              className="mt-4 w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
            />
            {wdError && (
              <div role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-600">
                <p>{wdError}</p>
                {blocking.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs text-red-500">
                    {blocking.map((r) => (
                      <li key={r.reservation_id}>
                        · {fmtDate(r.reservation_date)} {r.start_time}~{r.end_time} (레인 {r.lanes.join(", ")}번) —{" "}
                        {badgeOf(r).label}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setWdOpen(false)}
                disabled={wdBusy}
                className="rounded-xl px-4 py-2 text-sm font-medium text-slate-600 hover:bg-slate-100"
              >
                닫기
              </button>
              <button
                type="submit"
                disabled={wdBusy}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:bg-slate-300"
              >
                {wdBusy ? "처리 중…" : "탈퇴하기"}
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
