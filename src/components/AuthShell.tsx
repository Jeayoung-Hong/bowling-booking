import type { ReactNode } from "react";

/** 로그인/회원가입 공통 레이아웃 */
export default function AuthShell({ subtitle, children }: { subtitle: string; children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-gradient-to-b from-navy-50 to-white px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-900 text-xl font-bold text-white shadow-lg shadow-navy-900/20">
            S
          </div>
          <h1 className="text-2xl font-bold tracking-tight">스트라이크 볼링</h1>
          <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
        </div>
        {children}
      </div>
    </main>
  );
}

export const inputCls = (invalid: boolean) =>
  `w-full rounded-xl border bg-white py-2.5 pl-9 pr-3 text-sm placeholder:text-slate-400 focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100 ${
    invalid ? "border-red-400" : "border-slate-200"
  }`;
