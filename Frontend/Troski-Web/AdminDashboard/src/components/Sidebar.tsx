
import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import {
    ClipboardList,
    LayoutDashboard,
    ScrollText,
    X,
    MessageSquareText,
    MessageSquareWarning,
    UserRoundSearch,
    CarFront,
    Users,
    Wallet,
    MoreHorizontal,
    LogOut,
} from "lucide-react";

import SidebarLogo from "../assets/logo.svg";
import useAuth from "../hooks/useAuth";

const navItems = [
    { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
    { to: "/applications", label: "Applications", icon: ClipboardList, end: false },
    { to: "/drivers", label: "Drivers", icon: Users, end: false },
    { to: "/passengers", label: "Passengers", icon: Users, end: false },
    { to: "/audit-logs", label: "Audit logs", icon: ScrollText, end: false },
    { to: "/message-logs", label: "Message Logs", icon: MessageSquareText, end: false },
    { to: "/passenger-history", label: "Passenger History", icon: UserRoundSearch, end: false },
    { to: "/driver-history", label: "Driver History", icon: CarFront, end: false },
    { to: "/refunds", label: "Refunds", icon: Wallet, end: false },
    { to: "/reports", label: "Reports", icon: MessageSquareWarning, end: false },
];

interface SidebarProps {
    isOpen: boolean;
    isCollapsed: boolean;
    onClose: () => void;
}

const Sidebar = ({ isOpen, isCollapsed, onClose }: SidebarProps) => {
    const [isProfileMenuOpen, setIsProfileMenuOpen] = useState(false);
    const profileMenuRef = useRef<HTMLDivElement>(null);

    const { session, logout } = useAuth();

    const adminName = session?.admin.name ?? "Troski Admin";
    const initial = adminName.charAt(0).toUpperCase();

    const handleLogout = () => {
        setIsProfileMenuOpen(false);
        logout();
    };

    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (
                profileMenuRef.current &&
                !profileMenuRef.current.contains(event.target as Node)
            ) {
                setIsProfileMenuOpen(false);
            }
        };

        document.addEventListener("mousedown", handleClickOutside);

        return () => {
            document.removeEventListener("mousedown", handleClickOutside);
        };
    }, []);

    return (
        <>
            {/* MOBILE OVERLAY */}
            <div
                onClick={onClose}
                className={`fixed inset-0 z-30 bg-black/40 transition-opacity duration-300 lg:hidden ${
                    isOpen
                        ? "opacity-100"
                        : "pointer-events-none opacity-0"
                }`}
            />

            <aside
                className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-black/10 bg-[#FFFEF9] text-black transition-[width,transform,visibility] duration-300 ease-out lg:visible lg:translate-x-0 ${
                    isCollapsed ? "lg:w-[72px]" : ""
                } ${
                    isOpen
                        ? "visible translate-x-0"
                        : "invisible -translate-x-full"
                }`}
            >
                {/* HEADER */}
                <div
                    className={`flex h-16 items-center justify-between px-5 ${
                        isCollapsed ? "lg:justify-center lg:px-0" : ""
                    }`}
                >
                    <div className="flex items-center gap-3">
                        <img
                            src={SidebarLogo}
                            alt="Troski"
                            className={`h-8 w-auto brightness-0 ${
                                isCollapsed ? "lg:hidden" : ""
                            }`}
                        />

                        <span
                            className={`rounded-md bg-black/10 px-2 py-0.5 text-xs font-medium text-black ${
                                isCollapsed ? "lg:hidden" : ""
                            }`}
                        >
                            Admin
                        </span>

                        {/* COLLAPSED LOGO */}
                        <img
                            src="/favicon.svg"
                            alt="Troski"
                            className={`hidden size-6 brightness-0 ${
                                isCollapsed ? "lg:block" : ""
                            }`}
                        />
                    </div>

                    <button
                        onClick={onClose}
                        aria-label="Close menu"
                        className="cursor-pointer rounded-lg p-2 text-black/70 transition hover:bg-black/10 hover:text-black lg:hidden"
                    >
                        <X size={20} />
                    </button>
                </div>

                {/* NAVIGATION */}
                <nav className="mt-4 flex flex-1 flex-col gap-1 overflow-y-auto px-3">
                    {navItems.map(({ to, label, icon: Icon, end }) => (
                        <div key={to} className="group relative">
                            <NavLink
                                to={to}
                                end={end}
                                className={({ isActive }) =>
                                    `relative flex items-center gap-3 overflow-hidden rounded-lg px-3 py-2.5 text-sm font-medium transition-colors ${
                                        isActive
                                            ? "bg-black/5 text-black"
                                            : "text-black/50 hover:bg-black/5 hover:text-black"
                                    }`
                                }
                            >
                                <span className="flex w-6 shrink-0 justify-center">
                                    <Icon size={18} strokeWidth={1.75} />
                                </span>

                                <span
                                    className={`whitespace-nowrap transition-opacity duration-200 ${
                                        isCollapsed ? "lg:opacity-0" : ""
                                    }`}
                                >
                                    {label}
                                </span>
                            </NavLink>

                            {/* COLLAPSED SIDEBAR TOOLTIP */}
                            <span
                                className={`pointer-events-none absolute left-full top-1/2 z-50 ml-3 hidden -translate-y-1/2 whitespace-nowrap rounded-md bg-black px-2.5 py-1.5 text-xs font-medium text-white opacity-0 shadow-lg transition-opacity duration-150 ${
                                    isCollapsed
                                        ? "lg:block lg:group-hover:opacity-100 lg:group-focus-within:opacity-100"
                                        : ""
                                }`}
                            >
                                {label}
                            </span>
                        </div>
                    ))}
                </nav>

                {/* BOTTOM ADMIN PROFILE */}
                <div ref={profileMenuRef} className="relative mt-auto  p-3">
                    <div
                        className={`flex items-center gap-3 rounded-lg px-2 py-3 ${
                            isCollapsed ? "lg:justify-center lg:px-0" : ""
                        }`}
                    >
                        {/* ADMIN PROFILE INITIAL */}
                        <div className="flex size-9 shrink-0 items-center justify-center rounded-full bg-brand text-sm font-bold text-black">
                            {initial}
                        </div>

                        {/* ADMIN NAME */}
                        <div
                            className={`min-w-0 flex-1 ${
                                isCollapsed ? "lg:hidden" : ""
                            }`}
                        >
                            <p className="truncate text-sm font-semibold text-black">
                                {adminName}
                            </p>
                            <p className="text-xs text-black/50">
                                Administrator
                            </p>
                        </div>

                        {/* THREE DOTS */}
                        <button
                            type="button"
                            onClick={() =>
                                setIsProfileMenuOpen((previous) => !previous)
                            }
                            aria-label="Account options"
                            aria-expanded={isProfileMenuOpen}
                            className="shrink-0 cursor-pointer rounded-lg p-2 text-black/50 transition hover:bg-black/5 hover:text-black"
                        >
                            <MoreHorizontal size={20} />
                        </button>
                    </div>

                    {/* LOGOUT POPUP */}
                    {isProfileMenuOpen && (
                        <div
                            className={`absolute bottom-full right-3 z-[60] mb-2 w-48 overflow-hidden rounded-xl shadow-xl ${
                                isCollapsed ? "lg:right-2" : ""
                            }`}
                        >
                            <button
                                type="button"
                                onClick={handleLogout}
                                className="flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium bg-red-500 text-white transition hover:bg-red-600"
                            >
                                <LogOut size={17} />
                                Logout
                            </button>
                        </div>
                    )}
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
