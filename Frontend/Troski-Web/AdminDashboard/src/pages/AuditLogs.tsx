
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    SlidersHorizontal,
    Download,
    X,
    ClipboardList,
    UserCheck,
    UserX,
    ShieldCheck,
    Pencil,
    LogIn,
    LogOut,
    Ban,
    Eye,
    CalendarDays,
    Clock,
    ChevronDown,
} from "lucide-react";

type ActivityType =
    | "Driver Approved"
    | "Driver Rejected"
    | "Approval Revoked"
    | "Driver Suspended"
    | "Driver Reactivated"
    | "Profile Updated"
    | "Admin Login"
    | "Admin Logout"
    | "Application Reviewed";

type AuditLog = {
    id: string;
    action: ActivityType;
    description: string;
    performedBy: string;
    role: string;
    target: string;
    targetId: string;
    date: string;
    status: "Success" | "Failed";
    details: string;
};

const auditLogs: AuditLog[] = [
    {
        id: "LOG-001",
        action: "Driver Approved",
        description: "Approved driver verification application.",
        performedBy: "Benjamin Ettey",
        role: "Super Admin",
        target: "Kwame Mensah",
        targetId: "APP-001",
        date: "2026-12-22T10:35:00",
        status: "Success",
        details:
            "The driver application was reviewed and approved. The driver is now eligible to operate on the platform.",
    },
    {
        id: "LOG-002",
        action: "Driver Rejected",
        description: "Rejected driver verification application.",
        performedBy: "Admin User",
        role: "Administrator",
        target: "Michael Asare",
        targetId: "APP-003",
        date: "2026-12-22T09:20:00",
        status: "Success",
        details:
            "The application was rejected following a review of the submitted verification documents.",
    },
    {
        id: "LOG-003",
        action: "Profile Updated",
        description: "Updated driver account information.",
        performedBy: "Benjamin Ettey",
        role: "Super Admin",
        target: "Daniel Owusu",
        targetId: "DRV-002",
        date: "2026-12-21T15:45:00",
        status: "Success",
        details:
            "The driver's account information was updated by an administrator.",
    },
    {
        id: "LOG-004",
        action: "Admin Login",
        description: "Administrator signed into the dashboard.",
        performedBy: "Benjamin Ettey",
        role: "Super Admin",
        target: "Admin Dashboard",
        targetId: "AUTH-001",
        date: "2026-12-21T08:15:00",
        status: "Success",
        details: "Administrator successfully signed into the Troski dashboard.",
    },
    {
        id: "LOG-005",
        action: "Approval Revoked",
        description: "Revoked an existing driver approval.",
        performedBy: "Admin User",
        role: "Administrator",
        target: "John Mensah",
        targetId: "DRV-005",
        date: "2026-12-20T14:10:00",
        status: "Success",
        details:
            "The driver's approved status was revoked by an administrator.",
    },
    {
        id: "LOG-006",
        action: "Driver Suspended",
        description: "Suspended a driver account.",
        performedBy: "Benjamin Ettey",
        role: "Super Admin",
        target: "Peter Owusu",
        targetId: "DRV-008",
        date: "2026-12-19T11:30:00",
        status: "Success",
        details:
            "The driver account was suspended. The account should not be permitted to operate until reinstated.",
    },
    {
        id: "LOG-007",
        action: "Application Reviewed",
        description: "Opened and reviewed a driver application.",
        performedBy: "Admin User",
        role: "Administrator",
        target: "Kwame Mensah",
        targetId: "APP-001",
        date: "2026-12-18T13:25:00",
        status: "Success",
        details:
            "The administrator opened the application and reviewed the submitted driver information.",
    },
    {
        id: "LOG-008",
        action: "Admin Logout",
        description: "Administrator signed out of the dashboard.",
        performedBy: "Benjamin Ettey",
        role: "Super Admin",
        target: "Admin Dashboard",
        targetId: "AUTH-002",
        date: "2026-12-18T17:00:00",
        status: "Success",
        details: "Administrator successfully signed out of the dashboard.",
    },
];

const actionIcons: Record<ActivityType, React.ReactNode> = {
    "Driver Approved": <UserCheck size={17} />,
    "Driver Rejected": <UserX size={17} />,
    "Approval Revoked": <ShieldCheck size={17} />,
    "Driver Suspended": <Ban size={17} />,
    "Driver Reactivated": <UserCheck size={17} />,
    "Profile Updated": <Pencil size={17} />,
    "Admin Login": <LogIn size={17} />,
    "Admin Logout": <LogOut size={17} />,
    "Application Reviewed": <Eye size={17} />,
};

const actionColors: Record<ActivityType, string> = {
    "Driver Approved": " text-green-700",
    "Driver Rejected": " text-red-700",
    "Approval Revoked": " text-orange-700",
    "Driver Suspended": " text-red-700",
    "Driver Reactivated": " text-green-700",
    "Profile Updated": " text-blue-700",
    "Admin Login": " text-purple-700",
    "Admin Logout": " text-gray-700",
    "Application Reviewed": " text-blue-700",
};

// AUDIT LOG SKELETON
const AuditLogSkeleton = () => (
    <tr className="border-b border-black/5">
        <td className="px-5 py-4">
            <div className="flex items-center gap-3">
                <div className="h-10 w-10 animate-pulse rounded-lg bg-gray-200" />
                <div className="flex-1 space-y-2">
                    <div className="h-3 w-32 animate-pulse rounded bg-gray-200" />
                    <div className="h-2.5 w-20 animate-pulse rounded bg-gray-200" />
                </div>
            </div>
        </td>

        <td className="px-5 py-4">
            <div className="space-y-2">
                <div className="h-3 w-28 animate-pulse rounded bg-gray-200" />
                <div className="h-2.5 w-20 animate-pulse rounded bg-gray-200" />
            </div>
        </td>

        <td className="px-5 py-4">
            <div className="space-y-2">
                <div className="h-3 w-24 animate-pulse rounded bg-gray-200" />
                <div className="h-2.5 w-16 animate-pulse rounded bg-gray-200" />
            </div>
        </td>

        <td className="px-5 py-4">
            <div className="space-y-2">
                <div className="h-3 w-24 animate-pulse rounded bg-gray-200" />
                <div className="h-2.5 w-16 animate-pulse rounded bg-gray-200" />
            </div>
        </td>

        <td className="px-5 py-4">
            <div className="h-6 w-16 animate-pulse rounded-md bg-gray-200" />
        </td>

        <td className="px-5 py-4">
            <div className="ml-auto h-9 w-24 animate-pulse rounded-lg bg-gray-200" />
        </td>
    </tr>
);

const AuditLogs = () => {
    const [isLoading, setIsLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [actionFilter, setActionFilter] = useState("All");
    const [outcomeFilter, setOutcomeFilter] = useState("All");
    const [selectedLog, setSelectedLog] = useState<AuditLog | null>(null);

    // SIMULATED LOADING
    useEffect(() => {
        const timer = setTimeout(() => {
            setIsLoading(false);
        }, 800);

        return () => clearTimeout(timer);
    }, []);

    const filteredLogs = useMemo(() => {
        return auditLogs.filter((log) => {
            const searchValue = search.toLowerCase();

            const matchesSearch =
                log.performedBy.toLowerCase().includes(searchValue) ||
                log.action.toLowerCase().includes(searchValue) ||
                log.target.toLowerCase().includes(searchValue) ||
                log.targetId.toLowerCase().includes(searchValue) ||
                log.description.toLowerCase().includes(searchValue);

            const matchesAction =
                actionFilter === "All" || log.action === actionFilter;

            const matchesOutcome =
                outcomeFilter === "All" || log.status === outcomeFilter;

            return matchesSearch && matchesAction && matchesOutcome;
        });
    }, [search, actionFilter, outcomeFilter]);

    const formatDate = (date: string) => {
        return new Date(date).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    const formatTime = (date: string) => {
        return new Date(date).toLocaleTimeString("en-GB", {
            hour: "2-digit",
            minute: "2-digit",
            hour12: true,
        });
    };

    const exportLogs = () => {
        const headers = [
            "Log ID",
            "Activity",
            "Description",
            "Administrator",
            "Role",
            "Target",
            "Target ID",
            "Date",
            "Outcome",
        ];

        const rows = filteredLogs.map((log) => [
            log.id,
            log.action,
            log.description,
            log.performedBy,
            log.role,
            log.target,
            log.targetId,
            log.date,
            log.status,
        ]);

        const csvContent = [
            headers,
            ...rows,
        ]
            .map((row) =>
                row
                    .map((value) => `"${String(value).replace(/"/g, '""')}"`)
                    .join(",")
            )
            .join("\n");

        const blob = new Blob([csvContent], {
            type: "text/csv;charset=utf-8;",
        });

        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");

        link.href = url;
        link.download = "troski-audit-logs.csv";
        link.click();

        URL.revokeObjectURL(url);
    };

    return (
        <div className="space-y-6 pb-10">

            {/* PAGE HEADER */}
            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                <div>
                    <h1 className="text-2xl font-bold text-black">
                        Audit Logs
                    </h1>

                    <p className="mt-1 text-sm text-black/50">
                        Track and monitor activities performed across the Troski platform.
                    </p>
                </div>

                <button
                    onClick={exportLogs}
                    className="flex items-center justify-center gap-2 rounded-lg bg-black px-5 py-2 text-sm font-semibold text-white transition hover:bg-black/90"
                >
                    <Download size={17} />
                    Export Logs
                </button>
            </div>

            {/* SUMMARY */}
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">

                {/* TOTAL ACTIVITIES */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Total Activities</p>
                        <ClipboardList size={32} className="text-black/50" />
                    </div>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-14 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <h2 className="mt-3 text-2xl font-bold text-black">
                            {auditLogs.length}
                        </h2>
                    )}

                    <p className="mt-1 text-xs text-black/50">
                        Recorded activities
                    </p>
                </div>

                {/* SUCCESSFUL ACTIVITIES */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Successful Activities</p>
                        <ShieldCheck size={32} className="text-green-600" />
                    </div>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-14 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <h2 className="mt-3 text-2xl font-bold text-black">
                            {auditLogs.filter((log) => log.status === "Success").length}
                        </h2>
                    )}

                    <p className="mt-1 text-xs text-black/50">
                        Successfully completed
                    </p>
                </div>

                {/* FAILED ACTIVITIES */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Failed Activities</p>
                        <X size={32} className="text-red-500" />
                    </div>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-14 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <h2 className="mt-3 text-2xl font-bold text-black">
                            {auditLogs.filter((log) => log.status === "Failed").length}
                        </h2>
                    )}

                    <p className="mt-1 text-xs text-black/50">
                        Activities that failed
                    </p>
                </div>
            </div>

            {/* SEARCH AND FILTERS */}
            <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
                <div className="relative flex-1">
                    <Search
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/50"
                    />

                    <input
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search administrator, activity, driver or ID..."
                        className="h-12 w-full rounded-lg border border-black/10 bg-white pl-11 pr-10 text-sm outline-none transition focus:border-black/40"
                    />

                    {search && (
                        <button
                            onClick={() => setSearch("")}
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-black/50 hover:text-black"
                            aria-label="Clear search"
                        >
                            <X size={17} />
                        </button>
                    )}
                </div>

                <div className="relative lg:w-56">
                    <SlidersHorizontal
                        size={17}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/50"
                    />

                    <select
                        value={actionFilter}
                        onChange={(event) => setActionFilter(event.target.value)}
                        className="h-12 w-full appearance-none rounded-lg border border-black/10 bg-white pl-11 pr-9 text-sm outline-none focus:border-black/40"
                    >
                        <option value="All">All Activities</option>
                        <option value="Driver Approved">Driver Approved</option>
                        <option value="Driver Rejected">Driver Rejected</option>
                        <option value="Approval Revoked">Approval Revoked</option>
                        <option value="Driver Suspended">Driver Suspended</option>
                        <option value="Driver Reactivated">Driver Reactivated</option>
                        <option value="Profile Updated">Profile Updated</option>
                        <option value="Admin Login">Admin Login</option>
                        <option value="Admin Logout">Admin Logout</option>
                        <option value="Application Reviewed">Application Reviewed</option>
                    </select>

                    <ChevronDown
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-black/50"
                    />
                </div>

                <div className="relative lg:w-44">
                    <select
                        value={outcomeFilter}
                        onChange={(event) => setOutcomeFilter(event.target.value)}
                        className="h-12 w-full appearance-none rounded-lg border border-black/10 bg-white px-4 pr-9 text-sm outline-none focus:border-black/40"
                    >
                        <option value="All">All Outcomes</option>
                        <option value="Success">Success</option>
                        <option value="Failed">Failed</option>
                    </select>

                    <ChevronDown
                        size={15}
                        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-black/50"
                    />
                </div>
            </div>

            {/* LOG COUNT */}
            <div className="flex items-center justify-between">
                <p className="text-sm text-black/50">
                    Showing{" "}
                    <span className="font-semibold text-black">
                        {isLoading ? "..." : filteredLogs.length}
                    </span>{" "}
                    {isLoading
                        ? "activities"
                        : filteredLogs.length === 1
                            ? "activity"
                            : "activities"}
                </p>
            </div>

            {/* AUDIT LOG TABLE */}
            <div className="overflow-hidden rounded-xl border border-black/10 bg-white">
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[950px] text-left">
                        <thead>
                        <tr className="border-b border-black/10 bg-gray-50">
                            <th className="px-5 py-4 text-xs font-semibold text-black/50">
                                ACTIVITY
                            </th>

                            <th className="px-5 py-4 text-xs font-semibold text-black/50">
                                ADMINISTRATOR
                            </th>

                            <th className="px-5 py-4 text-xs font-semibold text-black/50">
                                TARGET
                            </th>

                            <th className="px-5 py-4 text-xs font-semibold text-black/50">
                                DATE & TIME
                            </th>

                            <th className="px-5 py-4 text-xs font-semibold text-black/50">
                                OUTCOME
                            </th>

                            <th className="px-5 py-4 text-right text-xs font-semibold text-black/50">
                                DETAILS
                            </th>
                        </tr>
                        </thead>

                        <tbody>
                        {isLoading ? (
                            Array.from({ length: 5 }).map((_, index) => (
                                <AuditLogSkeleton key={index} />
                            ))
                        ) : filteredLogs.length > 0 ? (
                            filteredLogs.map((log) => (
                                <tr
                                    key={log.id}
                                    className="border-b border-black/5 transition last:border-0 hover:bg-gray-50"
                                >
                                    {/* ACTIVITY */}
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-3">
                                            <div
                                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${actionColors[log.action]}`}
                                            >
                                                {actionIcons[log.action]}
                                            </div>

                                            <div>
                                                <p className="text-sm font-semibold text-black">
                                                    {log.action}
                                                </p>

                                                <p className="mt-1 text-xs text-black/50">
                                                    {log.id}
                                                </p>
                                            </div>
                                        </div>
                                    </td>

                                    {/* ADMINISTRATOR */}
                                    <td className="px-5 py-4">
                                        <p className="text-sm font-medium text-black">
                                            {log.performedBy}
                                        </p>

                                        <p className="mt-1 text-xs text-black/50">
                                            {log.role}
                                        </p>
                                    </td>

                                    {/* TARGET */}
                                    <td className="px-5 py-4">
                                        <p className="text-sm font-medium text-black">
                                            {log.target}
                                        </p>

                                        <p className="mt-1 text-xs text-black/50">
                                            {log.targetId}
                                        </p>
                                    </td>

                                    {/* DATE & TIME */}
                                    <td className="px-5 py-4">
                                        <p className="flex items-center gap-2 text-sm text-black">
                                            <CalendarDays size={14} className="text-black/50" />
                                            {formatDate(log.date)}
                                        </p>

                                        <p className="mt-1 flex items-center gap-2 text-xs text-black/50">
                                            <Clock size={13} />
                                            {formatTime(log.date)}
                                        </p>
                                    </td>

                                    {/* OUTCOME */}
                                    <td className="px-5 py-4">
                                            <span
                                                className={`rounded-md px-3 py-1.5 text-xs font-semibold ${
                                                    log.status === "Success"
                                                        ? "bg-green-50 text-green-700"
                                                        : "bg-red-50 text-red-700"
                                                }`}
                                            >
                                                {log.status}
                                            </span>
                                    </td>

                                    {/* DETAILS */}
                                    <td className="px-5 py-4 text-right">
                                        <button
                                            onClick={() => setSelectedLog(log)}
                                            className="rounded-lg border border-black/10 px-3 py-2 text-xs font-semibold text-black transition hover:bg-gray-100"
                                        >
                                            View Details
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={6} className="px-6 py-16 text-center">
                                    <ClipboardList
                                        size={35}
                                        className="mx-auto mb-3 text-black/50"
                                    />

                                    <h3 className="font-semibold text-black">
                                        No activities found
                                    </h3>

                                    <p className="mt-1 text-sm text-black/50">
                                        Try changing your search or filters.
                                    </p>
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ACTIVITY DETAILS MODAL */}
            {selectedLog && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedLog(null)}
                >
                    <div
                        className="w-full max-w-lg rounded-xl bg-white p-6 shadow-2xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="flex items-start justify-between gap-4">
                            <div>
                                <h2 className="text-xl font-bold text-black">
                                    Activity Details
                                </h2>

                                <p className="mt-1 text-sm text-black/50">
                                    {selectedLog.id}
                                </p>
                            </div>

                            <button
                                onClick={() => setSelectedLog(null)}
                                className="rounded-lg p-2 text-black/50 transition hover:bg-gray-100 hover:text-black"
                                aria-label="Close details"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="mt-6 space-y-5">
                            <div>
                                <p className="text-xs font-medium text-black/50">
                                    ACTIVITY
                                </p>

                                <div className="mt-2 flex items-center gap-3">
                                    <div
                                        className={`flex h-10 w-10 items-center justify-center rounded-lg ${actionColors[selectedLog.action]}`}
                                    >
                                        {actionIcons[selectedLog.action]}
                                    </div>

                                    <p className="font-semibold text-black">
                                        {selectedLog.action}
                                    </p>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <p className="text-xs text-black/50">
                                        Administrator
                                    </p>

                                    <p className="mt-1 text-sm font-medium text-black">
                                        {selectedLog.performedBy}
                                    </p>

                                    <p className="mt-1 text-xs text-black/50">
                                        {selectedLog.role}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-black/50">
                                        Outcome
                                    </p>

                                    <span
                                        className={`mt-2 inline-flex rounded-md px-3 py-1.5 text-xs font-semibold ${
                                            selectedLog.status === "Success"
                                                ? "bg-green-50 text-green-700"
                                                : "bg-red-50 text-red-700"
                                        }`}
                                    >
                                        {selectedLog.status}
                                    </span>
                                </div>

                                <div>
                                    <p className="text-xs text-black/50">
                                        Target
                                    </p>

                                    <p className="mt-1 text-sm font-medium text-black">
                                        {selectedLog.target}
                                    </p>

                                    <p className="mt-1 text-xs text-black/50">
                                        {selectedLog.targetId}
                                    </p>
                                </div>

                                <div>
                                    <p className="text-xs text-black/50">
                                        Date & Time
                                    </p>

                                    <p className="mt-1 text-sm font-medium text-black">
                                        {formatDate(selectedLog.date)}
                                    </p>

                                    <p className="mt-1 text-xs text-black/50">
                                        {formatTime(selectedLog.date)}
                                    </p>
                                </div>
                            </div>

                            <div className="border-t border-black/10 pt-4">
                                <p className="text-xs font-medium text-black/50">
                                    DESCRIPTION
                                </p>

                                <p className="mt-2 text-sm leading-6 text-black">
                                    {selectedLog.description}
                                </p>
                            </div>

                            <div className="rounded-lg bg-gray-50 p-4">
                                <p className="text-xs font-medium text-black/50">
                                    ACTIVITY DETAILS
                                </p>

                                <p className="mt-2 text-sm leading-6 text-black/70">
                                    {selectedLog.details}
                                </p>
                            </div>
                        </div>

                        <button
                            onClick={() => setSelectedLog(null)}
                            className="mt-6 w-full rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white transition hover:bg-black/90"
                        >
                            Close
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AuditLogs;
