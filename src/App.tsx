import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import BookingPage from "./pages/BookingPage";
import MyPage from "./pages/MyPage";
import { useAuth } from "./lib/AuthContext";

/** 로그인이 필요한 화면. 미로그인이면 로그인으로 보내되, 끝나면 원래 화면으로 돌아오도록 from 을 넘깁니다. */
function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <p className="py-24 text-center text-sm text-slate-400">확인 중…</p>;
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname, reason: "required" }} />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route
        path="/booking"
        element={
          <RequireAuth>
            <BookingPage />
          </RequireAuth>
        }
      />
      <Route
        path="/my"
        element={
          <RequireAuth>
            <MyPage />
          </RequireAuth>
        }
      />
      <Route path="*" element={<Navigate to="/booking" replace />} />
    </Routes>
  );
}
