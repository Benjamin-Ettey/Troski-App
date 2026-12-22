
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    MessageSquareText,
    AlertTriangle,
    ShieldAlert,
    CheckCircle2,
    Clock3,
    Eye,
    X,
    UserRound,
    CarFront,
    MapPin,
    Send,
    ShieldCheck,
    Flag,
} from "lucide-react";

type SenderType = "Driver" | "Passenger";

type Severity = "Low" | "Medium" | "High" | "Critical";

type ReviewStatus =
    | "Pending Review"
    | "Under Review"
    | "Action Taken"
    | "Dismissed";

type FlagCategory =
    | "Rude Language"
    | "Abusive Language"
    | "Threat"
    | "Harassment"
    | "Discrimination"
    | "Other";

interface ChatMessage {
    sender: string;
    senderType: SenderType;
    message: string;
    time: string;
    flagged?: boolean;
}

interface MessageLog {
    id: string;
    rideId: string;
    senderName: string;
    senderPhone: string;
    senderType: SenderType;
    receiverName: string;
    receiverType: SenderType;
    category: FlagCategory;
    severity: Severity;
    flaggedMessage: string;
    flaggedWords: string[];
    date: string;
    time: string;
    location: string;
    status: ReviewStatus;
    conversation: ChatMessage[];
    adminNote?: string;
    reviewedBy?: string;
}

const initialLogs: MessageLog[] = [
    {
        id: "MSG-001",
        rideId: "TRP-1024",
        senderName: "Kwame Mensah",
        senderPhone: "024 123 4567",
        senderType: "Passenger",
        receiverName: "Daniel Owusu",
        receiverType: "Driver",
        category: "Rude Language",
        severity: "Medium",
        flaggedMessage: "You are stupid and completely useless.",
        flaggedWords: ["stupid", "useless"],
        date: "22 Dec 2026",
        time: "09:35 AM",
        location: "East Legon, Accra",
        status: "Pending Review",
        conversation: [
            {
                sender: "Kwame Mensah",
                senderType: "Passenger",
                message: "I have been waiting at the pickup point.",
                time: "09:30 AM",
            },
            {
                sender: "Daniel Owusu",
                senderType: "Driver",
                message: "I am close to your location. Please give me a moment.",
                time: "09:32 AM",
            },
            {
                sender: "Kwame Mensah",
                senderType: "Passenger",
                message: "You are stupid and completely useless.",
                time: "09:35 AM",
                flagged: true,
            },
        ],
    },
    {
        id: "MSG-002",
        rideId: "TRP-1023",
        senderName: "Michael Asare",
        senderPhone: "024 888 1122",
        senderType: "Driver",
        receiverName: "Akosua Boateng",
        receiverType: "Passenger",
        category: "Abusive Language",
        severity: "High",
        flaggedMessage: "I will deal with you when I get there.",
        flaggedWords: ["deal with you"],
        date: "21 Dec 2026",
        time: "02:20 PM",
        location: "Madina, Accra",
        status: "Under Review",
        reviewedBy: "Admin Team",
        conversation: [
            {
                sender: "Akosua Boateng",
                senderType: "Passenger",
                message: "Please, I am at the main entrance.",
                time: "02:15 PM",
            },
            {
                sender: "Michael Asare",
                senderType: "Driver",
                message: "I cannot find the entrance.",
                time: "02:18 PM",
            },
            {
                sender: "Michael Asare",
                senderType: "Driver",
                message: "I will deal with you when I get there.",
                time: "02:20 PM",
                flagged: true,
            },
        ],
    },
    {
        id: "MSG-003",
        rideId: "TRP-1022",
        senderName: "Abena Ofori",
        senderPhone: "027 444 5566",
        senderType: "Passenger",
        receiverName: "Yaw Appiah",
        receiverType: "Driver",
        category: "Harassment",
        severity: "Critical",
        flaggedMessage: "A threatening message was detected.",
        flaggedWords: ["threatening language"],
        date: "20 Dec 2026",
        time: "06:15 PM",
        location: "Osu, Accra",
        status: "Pending Review",
        conversation: [
            {
                sender: "Abena Ofori",
                senderType: "Passenger",
                message: "Please take me to the destination I selected.",
                time: "06:10 PM",
            },
            {
                sender: "Yaw Appiah",
                senderType: "Driver",
                message: "I cannot change the route without confirmation.",
                time: "06:12 PM",
            },
            {
                sender: "Abena Ofori",
                senderType: "Passenger",
                message: "A threatening message was detected.",
                time: "06:15 PM",
                flagged: true,
            },
        ],
    },
    {
        id: "MSG-004",
        rideId: "TRP-1018",
        senderName: "Daniel Owusu",
        senderPhone: "020 555 1234",
        senderType: "Driver",
        receiverName: "Kwame Mensah",
        receiverType: "Passenger",
        category: "Rude Language",
        severity: "Low",
        flaggedMessage: "Watch your language.",
        flaggedWords: ["Watch your language"],
        date: "19 Dec 2026",
        time: "11:40 AM",
        location: "Spintex, Accra",
        status: "Dismissed",
        reviewedBy: "Admin Team",
        adminNote: "Reviewed in context. No policy violation found.",
        conversation: [
            {
                sender: "Kwame Mensah",
                senderType: "Passenger",
                message: "I do not understand why the route changed.",
                time: "11:38 AM",
            },
            {
                sender: "Daniel Owusu",
                senderType: "Driver",
                message: "Watch your language.",
                time: "11:40 AM",
                flagged: true,
            },
        ],
    },
    {
        id: "MSG-005",
        rideId: "TRP-1009",
        senderName: "Michael Asare",
        senderPhone: "024 888 1122",
        senderType: "Driver",
        receiverName: "Abena Ofori",
        receiverType: "Passenger",
        category: "Discrimination",
        severity: "High",
        flaggedMessage: "A potentially discriminatory message was detected.",
        flaggedWords: ["discriminatory language"],
        date: "18 Dec 2026",
        time: "04:10 PM",
        location: "Osu, Accra",
        status: "Action Taken",
        reviewedBy: "Admin Team",
        adminNote: "Warning issued following review.",
        conversation: [
            {
                sender: "Abena Ofori",
                senderType: "Passenger",
                message: "Please can you help with my luggage?",
                time: "04:08 PM",
            },
            {
                sender: "Michael Asare",
                senderType: "Driver",
                message: "A potentially discriminatory message was detected.",
                time: "04:10 PM",
                flagged: true,
            },
        ],
    },
];

const severityStyles: Record<Severity, string> = {
    Low: "bg-blue-50 text-blue-700",
    Medium: "bg-amber-50 text-amber-700",
    High: "bg-orange-50 text-orange-700",
    Critical: "bg-red-50 text-red-700",
};

const statusStyles: Record<ReviewStatus, string> = {
    "Pending Review": "bg-amber-50 text-amber-700",
    "Under Review": "bg-blue-50 text-blue-700",
    "Action Taken": "bg-green-50 text-green-700",
    Dismissed: "bg-black/5 text-black/50",
};

const MessageLogs = () => {
    const [logs, setLogs] = useState<MessageLog[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [search, setSearch] = useState("");
    const [senderFilter, setSenderFilter] = useState("All");
    const [severityFilter, setSeverityFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [selectedLog, setSelectedLog] = useState<MessageLog | null>(null);
    const [adminNote, setAdminNote] = useState("");

    // Loading shimmer effect
    useEffect(() => {
        const timer = setTimeout(() => {
            setLogs(initialLogs);
            setIsLoading(false);
        }, 800);

        return () => clearTimeout(timer);
    }, []);

    const filteredLogs = useMemo(() => {
        return logs.filter((log) => {
            const query = search.toLowerCase();

            const matchesSearch = [
                log.id,
                log.rideId,
                log.senderName,
                log.senderPhone,
                log.receiverName,
                log.flaggedMessage,
                log.category,
                ...log.flaggedWords,
            ].some((value) => value.toLowerCase().includes(query));

            const matchesSender =
                senderFilter === "All" || log.senderType === senderFilter;

            const matchesSeverity =
                severityFilter === "All" || log.severity === severityFilter;

            const matchesStatus =
                statusFilter === "All" || log.status === statusFilter;

            const matchesCategory =
                categoryFilter === "All" || log.category === categoryFilter;

            return (
                matchesSearch &&
                matchesSender &&
                matchesSeverity &&
                matchesStatus &&
                matchesCategory
            );
        });
    }, [
        logs,
        search,
        senderFilter,
        severityFilter,
        statusFilter,
        categoryFilter,
    ]);

    const pendingCount = logs.filter(
        (log) => log.status === "Pending Review"
    ).length;

    const underReviewCount = logs.filter(
        (log) => log.status === "Under Review"
    ).length;

    const criticalCount = logs.filter(
        (log) => log.severity === "Critical"
    ).length;

    const updateLog = (
        id: string,
        updates: Partial<MessageLog>
    ) => {
        setLogs((current) =>
            current.map((log) =>
                log.id === id ? { ...log, ...updates } : log
            )
        );

        setSelectedLog((current) =>
            current?.id === id ? { ...current, ...updates } : current
        );
    };

    const handleStatusChange = (status: ReviewStatus) => {
        if (!selectedLog) return;

        updateLog(selectedLog.id, {
            status,
            reviewedBy: "Current Admin",
        });
    };

    const handleSaveNote = () => {
        if (!selectedLog || !adminNote.trim()) return;

        updateLog(selectedLog.id, {
            adminNote: adminNote.trim(),
            reviewedBy: "Current Admin",
        });

        setAdminNote("");
    };

    const openLog = (log: MessageLog) => {
        setSelectedLog(log);
        setAdminNote("");
    };

    const clearFilters = () => {
        setSearch("");
        setSenderFilter("All");
        setSeverityFilter("All");
        setStatusFilter("All");
        setCategoryFilter("All");
    };

    return (
        <div className="flex flex-col gap-7">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-semibold text-black">
                    Message Logs
                </h1>
                <p className="mt-1 text-sm text-black/50">
                    Monitor conversations and review messages flagged for inappropriate language.
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Total Flagged */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Total Flagged</p>
                        <div className="rounded-lg bg-black/5 p-2">
                            <MessageSquareText size={19} className="text-black" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {logs.length}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Flagged messages recorded
                    </p>
                </div>

                {/* Pending Review */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Pending Review</p>
                        <div className="rounded-lg bg-amber-50 p-2">
                            <Clock3 size={19} className="text-amber-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {pendingCount}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Awaiting admin review
                    </p>
                </div>

                {/* Under Review */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Under Review</p>
                        <div className="rounded-lg bg-blue-50 p-2">
                            <ShieldAlert size={19} className="text-blue-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {underReviewCount}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Currently being investigated
                    </p>
                </div>

                {/* Critical Reports */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Critical Reports</p>
                        <div className="rounded-lg bg-red-50 p-2">
                            <AlertTriangle size={19} className="text-red-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {criticalCount}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Require priority attention
                    </p>
                </div>
            </div>

            {/* Moderation Table */}
            <div className="overflow-hidden rounded-xl border border-black/10 bg-white">
                <div className="flex flex-col gap-4 border-b border-black/10 p-5">
                    <div>
                        <h2 className="font-semibold text-black">
                            Flagged Messages
                        </h2>
                        <p className="mt-1 text-sm text-black/50">
                            Review potentially inappropriate messages exchanged between drivers and passengers.
                        </p>
                    </div>

                    {/* Search */}
                    <div className="relative">
                        <Search
                            size={18}
                            className="absolute left-4 top-1/2 -translate-y-1/2 text-black/40"
                        />
                        <input
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search by message ID, name, phone, ride ID or flagged word..."
                            className="h-12 w-full rounded-lg border border-black/10 bg-white pl-11 pr-4 text-sm text-black outline-none placeholder:text-black/40 focus:border-black/40"
                        />
                    </div>

                    {/* Filters */}
                    <div className="flex flex-wrap items-center gap-3">
                        <select
                            value={senderFilter}
                            onChange={(e) => setSenderFilter(e.target.value)}
                            className="h-10 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                        >
                            <option value="All">All Senders</option>
                            <option value="Driver">Drivers</option>
                            <option value="Passenger">Passengers</option>
                        </select>

                        <select
                            value={categoryFilter}
                            onChange={(e) => setCategoryFilter(e.target.value)}
                            className="h-10 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                        >
                            <option value="All">All Categories</option>
                            <option value="Rude Language">Rude Language</option>
                            <option value="Abusive Language">Abusive Language</option>
                            <option value="Threat">Threat</option>
                            <option value="Harassment">Harassment</option>
                            <option value="Discrimination">Discrimination</option>
                            <option value="Other">Other</option>
                        </select>

                        <select
                            value={severityFilter}
                            onChange={(e) => setSeverityFilter(e.target.value)}
                            className="h-10 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                        >
                            <option value="All">All Severity Levels</option>
                            <option value="Low">Low</option>
                            <option value="Medium">Medium</option>
                            <option value="High">High</option>
                            <option value="Critical">Critical</option>
                        </select>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-10 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                        >
                            <option value="All">All Review Statuses</option>
                            <option value="Pending Review">Pending Review</option>
                            <option value="Under Review">Under Review</option>
                            <option value="Action Taken">Action Taken</option>
                            <option value="Dismissed">Dismissed</option>
                        </select>

                        {(search ||
                            senderFilter !== "All" ||
                            categoryFilter !== "All" ||
                            severityFilter !== "All" ||
                            statusFilter !== "All") && (
                            <button
                                onClick={clearFilters}
                                className="text-xs font-medium text-black underline underline-offset-4"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>

                    <p className="text-xs text-black/50">
                        {isLoading
                            ? "Loading flagged messages..."
                            : `Showing ${filteredLogs.length} of ${logs.length} flagged messages`}
                    </p>
                </div>

                {/* Table */}
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-left">
                        <thead className="border-b border-black/10 bg-black/[0.02]">
                        <tr className="text-xs font-medium text-black/50">
                            <th className="px-5 py-4">Message / ID</th>
                            <th className="px-5 py-4">Sender</th>
                            <th className="px-5 py-4">Category</th>
                            <th className="px-5 py-4">Severity</th>
                            <th className="px-5 py-4">Date</th>
                            <th className="px-5 py-4">Review Status</th>
                            <th className="px-5 py-4 text-right">Action</th>
                        </tr>
                        </thead>

                        <tbody className="divide-y divide-black/10">
                        {isLoading ? (
                            Array.from({ length: 5 }).map((_, index) => (
                                <tr key={index} className="animate-pulse">
                                    <td className="px-5 py-5">
                                        <div className="h-4 w-44 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-24 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="flex items-center gap-2">
                                            <div className="h-8 w-8 rounded-full bg-gray-200" />
                                            <div className="space-y-2">
                                                <div className="h-3 w-28 rounded bg-gray-200" />
                                                <div className="h-3 w-16 rounded bg-gray-200" />
                                            </div>
                                        </div>
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-6 w-28 rounded-md bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-6 w-16 rounded-full bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-3 w-24 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-16 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-6 w-24 rounded-full bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="ml-auto h-9 w-24 rounded-lg bg-gray-200" />
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <>
                                {filteredLogs.map((log) => (
                                    <tr
                                        key={log.id}
                                        className="transition hover:bg-black/[0.02]"
                                    >
                                        <td className="max-w-[260px] px-5 py-4">
                                            <p className="truncate text-sm font-medium text-black">
                                                {log.flaggedMessage}
                                            </p>
                                            <p className="mt-1 text-xs text-black/40">
                                                {log.id} · {log.rideId}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-2">
                                                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5">
                                                    {log.senderType === "Driver" ? (
                                                        <CarFront size={15} className="text-black/60" />
                                                    ) : (
                                                        <UserRound size={15} className="text-black/60" />
                                                    )}
                                                </div>
                                                <div>
                                                    <p className="text-sm font-medium text-black">
                                                        {log.senderName}
                                                    </p>
                                                    <p className="mt-0.5 text-xs text-black/40">
                                                        {log.senderType}
                                                    </p>
                                                </div>
                                            </div>
                                        </td>

                                        <td className="px-5 py-4">
                                                <span className="rounded-md bg-black/5 px-2.5 py-1.5 text-xs text-black/70">
                                                    {log.category}
                                                </span>
                                        </td>

                                        <td className="px-5 py-4">
                                                <span
                                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${severityStyles[log.severity]}`}
                                                >
                                                    {log.severity}
                                                </span>
                                        </td>

                                        <td className="px-5 py-4">
                                            <p className="text-sm text-black">{log.date}</p>
                                            <p className="mt-1 text-xs text-black/40">{log.time}</p>
                                        </td>

                                        <td className="px-5 py-4">
                                                <span
                                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[log.status]}`}
                                                >
                                                    {log.status}
                                                </span>
                                        </td>

                                        <td className="px-5 py-4 text-right">
                                            <button
                                                onClick={() => openLog(log)}
                                                className="inline-flex h-9 items-center gap-2 rounded-lg border border-black/10 px-3 text-xs font-medium text-black transition hover:border-black/30 hover:bg-black/5"
                                            >
                                                <Eye size={15} />
                                                Review
                                            </button>
                                        </td>
                                    </tr>
                                ))}

                                {filteredLogs.length === 0 && (
                                    <tr>
                                        <td colSpan={7} className="px-5 py-16 text-center">
                                            <MessageSquareText
                                                size={25}
                                                className="mx-auto text-black/30"
                                            />
                                            <p className="mt-3 text-sm font-medium text-black">
                                                No flagged messages found
                                            </p>
                                            <p className="mt-1 text-xs text-black/50">
                                                Try adjusting your search or filters.
                                            </p>
                                        </td>
                                    </tr>
                                )}
                            </>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Message Review Modal */}
            {selectedLog && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setSelectedLog(null)}
                >
                    <div
                        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-start justify-between border-b border-black/10 px-6 py-5">
                            <div>
                                <p className="text-xs font-medium text-black/40">
                                    {selectedLog.id} · {selectedLog.rideId}
                                </p>
                                <h2 className="mt-1 text-lg font-semibold text-black">
                                    Message Review
                                </h2>
                                <p className="mt-1 text-sm text-black/50">
                                    Review the flagged message and its conversation context.
                                </p>
                            </div>

                            <button
                                onClick={() => setSelectedLog(null)}
                                className="rounded-lg p-2 text-black/50 transition hover:bg-black/5 hover:text-black"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Content */}
                        <div className="overflow-y-auto p-6">
                            {/* Status and Severity */}
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span
                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[selectedLog.status]}`}
                                >
                                    {selectedLog.status}
                                </span>

                                <span
                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${severityStyles[selectedLog.severity]}`}
                                >
                                    {selectedLog.severity} Severity
                                </span>
                            </div>

                            {/* Flagged Message */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Flagged Message
                                </h3>

                                <div className="mt-3 rounded-xl border border-red-100 bg-red-50/50 p-4">
                                    <div className="flex items-center gap-2 text-xs font-medium text-red-700">
                                        <Flag size={14} />
                                        {selectedLog.category}
                                    </div>

                                    <p className="mt-3 text-sm leading-6 text-black">
                                        {selectedLog.flaggedMessage}
                                    </p>

                                    <div className="mt-4 flex flex-wrap items-center gap-2">
                                        <span className="text-xs text-black/50">
                                            Flagged terms:
                                        </span>
                                        {selectedLog.flaggedWords.map((word) => (
                                            <span
                                                key={word}
                                                className="rounded-md bg-red-100 px-2 py-1 text-xs font-medium text-red-700"
                                            >
                                                {word}
                                            </span>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {/* Sender Information */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Reported Message Information
                                </h3>

                                <div className="mt-3 rounded-xl border border-black/10 p-4">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/5">
                                            {selectedLog.senderType === "Driver" ? (
                                                <CarFront size={19} className="text-black/60" />
                                            ) : (
                                                <UserRound size={19} className="text-black/60" />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-sm font-semibold text-black">
                                                {selectedLog.senderName}
                                            </p>
                                            <p className="mt-1 text-xs text-black/50">
                                                {selectedLog.senderType} · {selectedLog.senderPhone}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-4 grid grid-cols-2 gap-4 border-t border-black/10 pt-4">
                                        <div>
                                            <p className="text-xs text-black/50">Recipient</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedLog.receiverName}
                                            </p>
                                            <p className="mt-1 text-xs text-black/40">
                                                {selectedLog.receiverType}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Ride ID</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedLog.rideId}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Date & Time</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedLog.date}, {selectedLog.time}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Location</p>
                                            <div className="mt-1 flex items-center gap-1 text-sm text-black">
                                                <MapPin size={14} className="text-black/40" />
                                                {selectedLog.location}
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Conversation */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Conversation Context
                                </h3>
                                <p className="mt-1 text-xs text-black/50">
                                    Messages exchanged around the flagged incident.
                                </p>

                                <div className="mt-3 space-y-3 rounded-xl border border-black/10 bg-black/[0.02] p-4">
                                    {selectedLog.conversation.map((message, index) => {
                                        const isSender = message.sender === selectedLog.senderName;

                                        return (
                                            <div
                                                key={`${selectedLog.id}-${index}`}
                                                className={`flex ${isSender ? "justify-end" : "justify-start"}`}
                                            >
                                                <div
                                                    className={`max-w-[85%] rounded-xl p-3 ${
                                                        message.flagged
                                                            ? "border border-red-200 bg-red-50"
                                                            : isSender
                                                                ? "bg-black text-white"
                                                                : "border border-black/10 bg-white text-black"
                                                    }`}
                                                >
                                                    <div className="mb-2 flex items-center justify-between gap-4">
                                                        <span
                                                            className={`text-[11px] font-medium ${
                                                                message.flagged || !isSender
                                                                    ? "text-black/50"
                                                                    : "text-white/60"
                                                            }`}
                                                        >
                                                            {message.sender} · {message.senderType}
                                                        </span>
                                                        <span
                                                            className={`text-[10px] ${
                                                                message.flagged || !isSender
                                                                    ? "text-black/40"
                                                                    : "text-white/50"
                                                            }`}
                                                        >
                                                            {message.time}
                                                        </span>
                                                    </div>

                                                    <p
                                                        className={`text-sm leading-5 ${
                                                            message.flagged
                                                                ? "text-red-800"
                                                                : isSender
                                                                    ? "text-white"
                                                                    : "text-black"
                                                        }`}
                                                    >
                                                        {message.message}
                                                    </p>

                                                    {message.flagged && (
                                                        <div className="mt-2 flex items-center gap-1 text-[10px] font-medium text-red-700">
                                                            <AlertTriangle size={12} />
                                                            Flagged message
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Admin Notes */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Internal Admin Notes
                                </h3>
                                <p className="mt-1 text-xs text-black/50">
                                    Record findings or explain the action taken. These notes should only be visible to authorised administrators.
                                </p>

                                {selectedLog.adminNote && (
                                    <div className="mt-3 rounded-lg bg-black/[0.03] p-3">
                                        <p className="text-xs text-black/40">
                                            Previous note · {selectedLog.reviewedBy || "Admin"}
                                        </p>
                                        <p className="mt-1 text-sm text-black/80">
                                            {selectedLog.adminNote}
                                        </p>
                                    </div>
                                )}

                                <textarea
                                    value={adminNote}
                                    onChange={(e) => setAdminNote(e.target.value)}
                                    rows={3}
                                    placeholder="Write your investigation notes..."
                                    className="mt-3 w-full resize-none rounded-lg border border-black/10 p-3 text-sm text-black outline-none placeholder:text-black/40 focus:border-black/40"
                                />

                                <button
                                    onClick={handleSaveNote}
                                    disabled={!adminNote.trim()}
                                    className="mt-2 inline-flex h-9 items-center gap-2 rounded-lg bg-black px-4 text-xs font-medium text-white transition hover:bg-black/80 disabled:cursor-not-allowed disabled:opacity-40"
                                >
                                    <Send size={14} />
                                    Save Note
                                </button>
                            </div>

                            {/* Admin Actions */}
                            <div className="mt-6 border-t border-black/10 pt-5">
                                <h3 className="text-sm font-semibold text-black">
                                    Moderation Actions
                                </h3>
                                <p className="mt-1 text-xs text-black/50">
                                    Update the review status based on your investigation.
                                </p>

                                <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    <button
                                        onClick={() => handleStatusChange("Under Review")}
                                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-blue-200 text-sm font-medium text-blue-700 transition hover:bg-blue-50"
                                    >
                                        <Eye size={15} />
                                        Under Review
                                    </button>

                                    <button
                                        onClick={() => handleStatusChange("Action Taken")}
                                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-green-200 text-sm font-medium text-green-700 transition hover:bg-green-50"
                                    >
                                        <ShieldCheck size={15} />
                                        Action Taken
                                    </button>

                                    <button
                                        onClick={() => handleStatusChange("Dismissed")}
                                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-black/10 text-sm font-medium text-black/60 transition hover:bg-black/5"
                                    >
                                        <CheckCircle2 size={15} />
                                        Dismiss Flag
                                    </button>

                                    <button
                                        onClick={() => handleStatusChange("Pending Review")}
                                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-amber-200 text-sm font-medium text-amber-700 transition hover:bg-amber-50"
                                    >
                                        <Clock3 size={15} />
                                        Return to Pending
                                    </button>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="flex justify-end border-t border-black/10 px-6 py-4">
                            <button
                                onClick={() => setSelectedLog(null)}
                                className="h-10 rounded-lg border border-black/10 px-5 text-sm font-medium text-black transition hover:bg-black/5"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default MessageLogs;
