import { Link, useNavigate } from "react-router-dom";
import { LogOut } from "lucide-react";
import { useAuth } from "../lib/AuthContext";

/** 예약/내 예약 화면 공통 상단바 */
export default function AppHeader({ active }: { active: "booking" | "my" }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login", { replace: true });
  };

  const link = (to: string, label: string, on: boolean) => (
    <Link
      to={to}
      className={`rounded-lg px-2.5 py-1.5 font-medium ${on ? "bg-navy-50 text-navy-900" : "text-slate-600 hover:bg-slate-100"}`}
    >
      {label}
    </Link>
  );

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3.5">
        <Link to="/booking" className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-sm font-bold text-white">
            S
          </div>
          <span className="font-bold tracking-tight">스트라이크 볼링</span>
        </Link>
        <nav className="flex items-center gap-1 text-sm">
          {link("/booking", "예약하기", active === "booking")}
          {link("/my", "내 예약", active === "my")}
          <span className="mx-2 hidden max-w-40 items-center gap-1 truncate text-slate-500 sm:flex">
            {user?.login_id}
          </span>
          <button
            type="button"
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-medium text-slate-600 hover:bg-slate-100"
          >
            <LogOut className="h-4 w-4" />
            <span className="hidden sm:inline">로그아웃</span>
          </button>
        </nav>
      </div>
    </header>
  );
}
