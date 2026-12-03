import { SLOT_MINUTES, TIME_SLOTS, type TimeRange } from "./booking";
import type { DayAvailability } from "./api";

const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

/** 선택한 시간대(블록 index 구간)에 사용할 수 없는 레인 번호: 전체 잠금(점검/고장) + 시간이 겹치는 선택 잠금 + 시간이 겹치는 기존 예약 */
export function reservedLanesForRange(av: DayAvailability | null, range: TimeRange): number[] {
  if (!av) return [];
  const start = TIME_SLOTS[range.start].minutes;
  const end = TIME_SLOTS[range.end].minutes + SLOT_MINUTES;
  const set = new Set<number>(av.blockedLanes);
  for (const b of [...av.bookings, ...(av.blocks ?? [])]) {
    if (toMin(b.start_time) < end && start < toMin(b.end_time)) set.add(b.lane_number);
  }
  return [...set].sort((a, b) => a - b);
}
