import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronLeft, ChevronRight } from "lucide-react";
import StepIndicator from "../components/StepIndicator";
import PeopleStep from "../components/PeopleStep";
import DateStep from "../components/DateStep";
import TimeStep from "../components/TimeStep";
import LaneStep from "../components/LaneStep";
import SummaryPanel from "../components/SummaryPanel";
import CompleteModal from "../components/CompleteModal";
import AlertModal from "../components/AlertModal";
import AppHeader from "../components/AppHeader";
import { useAuth } from "../lib/AuthContext";
import {
  BOOKING_WINDOW_DAYS,
  MAX_PEOPLE,
  MIN_PEOPLE,
  addDays,
  buildLaneDetails,
  formatDuration,
  laneQuotas,
  maxBlocks as calcMaxBlocks,
  maxLaneCount,
  minLanes,
  rangeInfo,
  toDateKey,
  type Reservation,
  type TimeRange,
} from "../lib/booking";
import { ApiError, createReservation, fetchAvailability, type DayAvailability } from "../lib/api";
import { reservedLanesForRange } from "../lib/availability";

const EXCEED_MESSAGE = "최대 예약 가능 횟수를 초과하였습니다";

// ── 예약 진행 상태 임시 저장 ──
// 로그인 만료로 로그인 화면에 다녀와도 선택한 내용이 사라지지 않도록 sessionStorage 에 보관합니다.
const DRAFT_KEY = "bowling.draft";
interface Draft {
  step: number;
  people: number;
  laneCount: number;
  dateKey: string | null;
  range: TimeRange | null;
  lanes: number[];
}
const DEFAULT_DRAFT: Draft = { step: 1, people: 2, laneCount: 1, dateKey: null, range: null, lanes: [] };

function loadDraft(todayKey: string, maxKey: string): Draft {
  try {
    const raw = sessionStorage.getItem(DRAFT_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const d = JSON.parse(raw) as Draft;
    const peopleOk = Number.isInteger(d.people) && d.people >= MIN_PEOPLE && d.people <= MAX_PEOPLE;
    const lanesOk =
      Number.isInteger(d.laneCount) && d.laneCount >= minLanes(d.people) && d.laneCount <= maxLaneCount(d.people);
    if (!peopleOk || !lanesOk) return DEFAULT_DRAFT;
    // 저장해 둔 날짜가 그 사이 지났거나 예약 가능 기간을 벗어났으면 날짜 이후 선택은 버림
    const dateOk = !!d.dateKey && d.dateKey >= todayKey && d.dateKey <= maxKey;
    if (!dateOk) return { ...DEFAULT_DRAFT, step: 1, people: d.people, laneCount: d.laneCount };
    const rangeOk =
      !!d.range && d.range.start <= d.range.end && d.range.end - d.range.start + 1 <= calcMaxBlocks(d.people, d.laneCount);
    return {
      step: Math.min(4, Math.max(1, d.step || 1)),
      people: d.people,
      laneCount: d.laneCount,
      dateKey: d.dateKey,
      range: rangeOk ? d.range : null,
      lanes: rangeOk && Array.isArray(d.lanes) ? d.lanes.slice(0, d.laneCount) : [],
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}
const saveDraft = (d: Draft | null) => {
  try {
    if (d) sessionStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    else sessionStorage.removeItem(DRAFT_KEY);
  } catch {
    /* 저장 불가 환경에서는 복원만 못 할 뿐 */
  }
};

export default function BookingPage() {
  const navigate = useNavigate();
  const { logout } = useAuth();

  // 시스템 현재 시각 기준 (마운트 시점 고정). 예약 가능 기간: 오늘 ~ 7일 뒤
  const [now] = useState(() => new Date());
  const todayKey = toDateKey(now);
  const maxDate = useMemo(() => addDays(now, BOOKING_WINDOW_DAYS), [now]);

  const [draft0] = useState(() => loadDraft(todayKey, toDateKey(maxDate)));
  const [step, setStep] = useState(draft0.step);
  const [people, setPeople] = useState(draft0.people);
  const [laneCount, setLaneCount] = useState(draft0.laneCount);
  const [dateKey, setDateKey] = useState<string | null>(draft0.dateKey);
  const [range, setRange] = useState<TimeRange | null>(draft0.range);
  const [lanes, setLanes] = useState<number[]>(draft0.lanes);
  const [completed, setCompleted] = useState<Reservation | null>(null);
  const [alert, setAlert] = useState<{ message: string; detail?: string } | null>(null);

  // 서버 연동 상태: 선택한 날짜의 기존 예약/차단 레인, 예약자 정보, 전송 중 여부
  const [availability, setAvailability] = useState<DayAvailability | null>(null);
  const [serverError, setServerError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [submitting, setSubmitting] = useState(false);

  // 선택 내용이 바뀔 때마다 임시 저장 (완료 모달이 떠 있는 동안에는 저장하지 않음)
  useEffect(() => {
    if (!completed) saveDraft({ step, people, laneCount, dateKey, range, lanes });
  }, [completed, step, people, laneCount, dateKey, range, lanes]);

  // 날짜를 고르거나 단계가 바뀔 때마다 서버에서 최신 가용 현황을 다시 가져옴
  useEffect(() => {
    if (!dateKey) return;
    let cancelled = false;
    fetchAvailability(dateKey)
      .then((a) => {
        if (cancelled) return;
        setAvailability(a);
        setServerError(null);
      })
      .catch((e: unknown) => {
        if (!cancelled) setServerError(e instanceof Error ? e.message : "서버에 연결할 수 없습니다.");
      });
    return () => {
      cancelled = true;
    };
  }, [dateKey, step, reloadKey]);

  // ── 파생 값 ──
  const minL = minLanes(people);
  const quotas = laneQuotas(people, laneCount);
  const maxBlocks = calcMaxBlocks(people, laneCount);

  const reservedLanes = useMemo(() => (range ? reservedLanesForRange(availability, range) : []), [availability, range]);

  const laneDetails = useMemo(
    () => buildLaneDetails(people, laneCount, lanes, range),
    [people, laneCount, lanes, range],
  );

  const nowMinutes = dateKey === todayKey ? now.getHours() * 60 + now.getMinutes() : null;

  const valid: Record<number, boolean> = {
    1: people >= MIN_PEOPLE && people <= MAX_PEOPLE && laneCount >= minL && laneCount <= maxLaneCount(people),
    2: !!dateKey,
    3: !!range,
    4: lanes.length === laneCount,
  };
  const canGoTo = (target: number) => Array.from({ length: target - 1 }, (_, i) => i + 1).every((s) => valid[s]);
  const canReserve = [1, 2, 3, 4].every((s) => valid[s]) && !submitting;

  // ── 핸들러 ──
  /** 라인 수/인원 변경 후 새 최대 블록 수에 맞게 시간대를 잘라냄 */
  const trimRange = (limit: number) =>
    setRange((r) => (r && r.end - r.start + 1 > limit ? { start: r.start, end: r.start + limit - 1 } : r));

  const changePeople = (n: number) => {
    const newMin = minLanes(n);
    const newMax = maxLaneCount(n);
    // 라인 수가 기존 최소값이었다면 새 최소값을 따라가고, 아니면 허용 범위로 보정
    const newLaneCount = laneCount === minL ? newMin : Math.min(newMax, Math.max(newMin, laneCount));
    setPeople(n);
    setLaneCount(newLaneCount);
    trimRange(calcMaxBlocks(n, newLaneCount));
    setLanes((prev) => prev.slice(0, newLaneCount));
  };

  const changeLaneCount = (l: number) => {
    setLaneCount(l);
    trimRange(calcMaxBlocks(people, l));
    setLanes((prev) => prev.slice(0, l));
  };

  const selectDate = (key: string) => {
    if (key === dateKey) return;
    setDateKey(key);
    setAvailability(null); // 이전 날짜 데이터가 잠깐 보이지 않도록 비움
    setRange(null);
    setLanes([]);
  };

  const applyRange = (next: TimeRange | null) => {
    setRange(next);
    // 새 시간대에 예약 불가가 된 라인은 선택 해제
    const reserved = next ? reservedLanesForRange(availability, next) : [];
    setLanes((prev) => prev.filter((l) => !reserved.includes(l)));
  };

  const handleSlotClick = (i: number) => {
    if (!range) return applyRange({ start: i, end: i });
    const { start, end } = range;

    // 이미 선택된 구간 안을 누르면 → 그 블록까지로 축소 (단일 블록이면 선택 해제)
    if (i >= start && i <= end) {
      if (start === end) return applyRange(null);
      return applyRange({ start, end: i });
    }

    // 구간 밖을 누르면 → 연속 구간으로 확장. 최대 블록 수를 넘으면 기존 선택을 유지하고 안내창 표시
    const next = { start: Math.min(start, i), end: Math.max(end, i) };
    if (next.end - next.start + 1 > maxBlocks) {
      setAlert({
        message: EXCEED_MESSAGE,
        detail: `현재 설정에서는 최대 ${maxBlocks}블록(${formatDuration(maxBlocks * 30)})까지 선택할 수 있어요.`,
      });
      return;
    }
    applyRange(next);
  };

  const toggleLane = (n: number) => {
    if (lanes.includes(n)) return setLanes((prev) => prev.filter((l) => l !== n));
    if (lanes.length >= laneCount) {
      setAlert({
        message: EXCEED_MESSAGE,
        detail: `선택할 수 있는 라인은 ${laneCount}개입니다. 다른 라인을 고르려면 기존 선택을 먼저 해제해 주세요.`,
      });
      return;
    }
    setLanes((prev) => [...prev, n]);
  };

  /** 서버에 예약 저장. 실패(레인 중복 등)하면 안내창을 띄우고 최신 가용 현황으로 선택 라인을 정리 */
  const reserve = async () => {
    if (!canReserve || !dateKey || !range) return;
    const info = rangeInfo(range);
    setSubmitting(true);
    try {
      const { reservation_id } = await createReservation({
        reservation_date: dateKey,
        start_time: info.startLabel,
        end_time: info.endLabel,
        person_count: people,
        lane_numbers: [...lanes].sort((a, b) => a - b),
      });
      saveDraft(null); // 예약이 끝났으니 임시 저장 삭제
      setCompleted({
        reservationId: reservation_id,
        people,
        laneCount,
        dateKey,
        startLabel: info.startLabel,
        endLabel: info.endLabel,
        minutes: info.minutes,
        lanes: laneDetails,
      });
    } catch (e) {
      // 제출 시점에 로그인이 만료/무효가 된 경우: 선택 내용은 임시 저장돼 있으니 로그인 후 그대로 복귀
      if (e instanceof ApiError && e.status === 401) {
        logout();
        navigate("/login", { replace: true, state: { from: "/booking", reason: "expired" } });
        return;
      }
      const conflict = e instanceof ApiError && e.status === 409;
      setAlert({
        message: conflict ? "선택한 레인을 예약할 수 없어요" : "예약하지 못했어요",
        detail: e instanceof Error ? e.message : undefined,
      });
      try {
        const fresh = await fetchAvailability(dateKey);
        setAvailability(fresh);
        const taken = reservedLanesForRange(fresh, range);
        setLanes((prev) => prev.filter((l) => !taken.includes(l)));
      } catch {
        /* 서버 연결 불가: 위 안내창의 메시지로 충분 */
      }
    } finally {
      setSubmitting(false);
    }
  };

  const resetAll = () => {
    setCompleted(null);
    setStep(1);
    setPeople(2);
    setLaneCount(1);
    setDateKey(null);
    setRange(null);
    setLanes([]);
  };

  const isLast = step === 4;

  return (
    <div className="min-h-screen">
      <AppHeader active="booking" />

      <main className="mx-auto max-w-6xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold tracking-tight">볼링 예약</h1>

        {serverError && (
          <div className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            <span>{serverError}</span>
            <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="shrink-0 font-semibold underline">
              다시 시도
            </button>
          </div>
        )}

        <div className="mb-6 rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
          <StepIndicator
            current={step}
            canGoTo={canGoTo}
            isDone={(s) => valid[s] && s < step}
            onGo={(s) => canGoTo(s) && setStep(s)}
          />
        </div>

        <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            {step === 1 && (
              <PeopleStep
                people={people}
                laneCount={laneCount}
                onPeopleChange={changePeople}
                onLaneCountChange={changeLaneCount}
              />
            )}
            {step === 2 && <DateStep today={now} maxDate={maxDate} value={dateKey} onSelect={selectDate} />}
            {step === 3 && dateKey && (
              <TimeStep
                dateKey={dateKey}
                people={people}
                laneCount={laneCount}
                quotas={quotas}
                maxBlocks={maxBlocks}
                range={range}
                nowMinutes={nowMinutes}
                onSlotClick={handleSlotClick}
                onReset={() => applyRange(null)}
              />
            )}
            {step === 4 && range && !availability && (
              <p className="py-16 text-center text-sm text-slate-400">
                {serverError ? "가용 레인 정보를 불러오지 못했어요." : "가용 레인 정보를 불러오는 중…"}
              </p>
            )}
            {step === 4 && range && availability && (
              <LaneStep
                laneCount={laneCount}
                selected={lanes}
                reserved={reservedLanes}
                details={laneDetails}
                onToggle={toggleLane}
              />
            )}

            <div className="mt-8 flex items-center justify-between border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={() => setStep((s) => Math.max(1, s - 1))}
                disabled={step === 1}
                className="flex items-center gap-1 rounded-xl px-4 py-2.5 text-sm font-medium text-slate-600 hover:bg-slate-100 disabled:invisible"
              >
                <ChevronLeft className="h-4 w-4" />
                이전
              </button>

              {isLast ? (
                <button
                  type="button"
                  onClick={() => void reserve()}
                  disabled={!canReserve}
                  className="rounded-xl bg-blue-600 px-6 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400 disabled:shadow-none"
                >
                  {submitting ? "예약 중…" : "예약하기"}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setStep((s) => Math.min(4, s + 1))}
                  disabled={!valid[step]}
                  className="flex items-center gap-1 rounded-xl bg-navy-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-navy-800 disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                >
                  다음
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>
          </section>

          <SummaryPanel
            people={people}
            laneCount={laneCount}
            minLaneCount={minL}
            dateKey={dateKey}
            range={range}
            lanes={laneDetails}
            canReserve={canReserve}
            onReserve={() => void reserve()}
          />
        </div>
      </main>

      {completed && <CompleteModal reservation={completed} onClose={resetAll} />}
      {alert && <AlertModal message={alert.message} detail={alert.detail} onClose={() => setAlert(null)} />}
    </div>
  );
}
