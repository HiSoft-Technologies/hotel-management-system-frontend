"use client";

import { LogOut } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { api, clearSession } from "@/lib/api";
import { useAppDispatch } from "@/lib/hooks";
import { clearUser } from "@/lib/slices/authSlice";

const pageTitles: Record<string, string> = {
  "/dashboard": "Dashboard",
  "/dashboard/rooms": "Room Status",
  "/dashboard/check-in": "New Reservation",
  "/dashboard/check-out": "Check Out",
  "/dashboard/users": "User Management",
  "/dashboard/conference": "Conference Hall Bookings",
  "/dashboard/gym": "Gym Subscriptions",
  "/dashboard/spa": "Spa Appointments",
  "/dashboard/restaurant": "Restaurant",
  "/dashboard/bar": "Bar",
  "/dashboard/swimming": "Swimming Pool",
};

export default function Header() {
  const pathname = usePathname();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const title = pageTitles[pathname] || pathname;

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Token may already be invalid; clear local session regardless.
    }
    clearSession();
    dispatch(clearUser());
    router.push("/login");
  };

  return (
    <header className="flex items-center justify-between px-6 py-3 bg-white border-b border-gray-200">
      <h2 className="text-xl font-semibold text-gray-800">{title}</h2>
      <div className="flex items-center gap-4">
        <button
          onClick={handleLogout}
          className="p-2 rounded-lg text-gray-400 hover:bg-gray-100 transition-colors"
          aria-label="Logout"
        >
          <LogOut size={20} />
        </button>
      </div>
    </header>
  );
}
