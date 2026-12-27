"use client";

import { useEffect } from "react";
import Sidebar from "@/components/Sidebar";
import Header from "@/components/Header";
import { api, clearSession, getSession } from "@/lib/api";
import { useAppDispatch } from "@/lib/hooks";
import { clearUser, setUser } from "@/lib/slices/authSlice";
import { CurrencyProvider } from "@/lib/currency";

export default function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const dispatch = useAppDispatch();
  useEffect(() => {
    let active = true;
    const cachedUser = getSession().user;
    if (cachedUser) dispatch(setUser(cachedUser));

    api.me().then((user) => {
      if (active) dispatch(setUser(user));
    }).catch(() => {
      if (!active) return;
      clearSession();
      dispatch(clearUser());
    });
    return () => { active = false; };
  }, [dispatch]);

  return (
    <CurrencyProvider>
      <div className="flex h-screen overflow-hidden bg-gray-100">
        <Sidebar />
        <div className="flex-1 flex flex-col overflow-hidden">
          <Header />
          <main className="flex-1 overflow-y-auto p-6">{children}</main>
        </div>
      </div>
    </CurrencyProvider>
  );
}
