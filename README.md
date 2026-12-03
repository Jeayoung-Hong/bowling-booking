# 스트라이크 볼링 예약 (프론트엔드)

React + TypeScript + Tailwind CSS v4 + lucide-react + react-router-dom (Vite)

## 실행
```bash
npm install
npm run dev     # http://localhost:5173  (/login → /booking)
npm run build   # 타입 체크 + 프로덕션 빌드
```

## 구조
- `src/lib/booking.ts` : 비즈니스 규칙(라인당 4명, 1인 30분, 운영시간)·계산·포맷
- `src/lib/mock.ts`    : 이미 예약된 라인 Mock 데이터 (API 연동 시 이 함수만 교체)
- `src/lib/auth.ts`    : 목업 로그인(sessionStorage)
- `src/pages/`         : LoginPage, BookingPage(상태 관리)
- `src/components/`    : StepIndicator, PeopleStep, DateStep, TimeStep, LaneStep, SummaryPanel, CompleteModal

## 로그인 / 회원가입 / 내 예약

- `/login`, `/signup`: 서버(bowling-server) 계정으로 로그인·가입. 예약 화면은 로그인 후에만 접근하며, 로그인 뒤 원래 화면으로 돌아옵니다.
- `/my`: 내 예약 조회·취소, 회원 탈퇴(진행 중 예약이 있으면 차단).
- 예약 선택 내용은 sessionStorage 에 임시 저장되어, 로그인 만료 후 재로그인해도 복원됩니다.
