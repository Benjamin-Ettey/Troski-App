
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    SlidersHorizontal,
    MessageSquareWarning,
    Clock3,
    CheckCircle2,
    AlertCircle,
    Eye,
    X,
    UserRound,
    CarFront,
    MapPin,
    Phone,
    Mail,
    Send,
    FileText,
} from "lucide-react";

type ReporterType = "Driver" | "Passenger";

type ReportStatus =
    | "New"
    | "In Progress"
    | "Resolved"
    | "Closed";

type ReportCategory =
    | "Payment"
    | "Trip Issue"
    | "Driver Behaviour"
    | "Passenger Behaviour"
    | "App Problem"
    | "Safety"
    | "Other";

interface Reports {
    id: string;
    reporterName: string;
    reporterType: ReporterType;
    reporterPhone: string;
    reporterEmail: string;
    category: ReportCategory;
    subject: string;
    description: string;
    dateSubmitted: string;
    status: ReportStatus;
    tripId?: string;
    location?: string;
    assignedTo?: string;
    adminNote?: string;
}

const initialReports: Reports[] = [
    {
        id: "RPT-001",
        reporterName: "Kwame Mensah",
        reporterType: "Passenger",
        reporterPhone: "024 123 4567",
        reporterEmail: "kwame@email.com",
        category: "Payment",
        subject: "Payment was deducted twice",
        description:
            "I booked a trip and made payment through mobile money. The payment was deducted twice from my account, but I only received one trip confirmation. Please investigate and help reverse the extra payment.",
        dateSubmitted: "2026-12-21T09:30:00",
        status: "New",
        tripId: "TRP-1024",
        location: "East Legon, Accra",
    },
    {
        id: "RPT-002",
        reporterName: "Daniel Owusu",
        reporterType: "Driver",
        reporterPhone: "020 555 1234",
        reporterEmail: "daniel@email.com",
        category: "App Problem",
        subject: "Unable to receive trip requests",
        description:
            "My driver app shows that I am online, but I am not receiving any trip requests. I have tried restarting the app and checking my internet connection, but the issue is still there.",
        dateSubmitted: "2026-12-21T08:15:00",
        status: "In Progress",
        location: "Madina, Accra",
        assignedTo: "Support Team",
        adminNote: "Technical team is investigating the issue.",
    },
    {
        id: "RPT-003",
        reporterName: "Akosua Boateng",
        reporterType: "Passenger",
        reporterPhone: "055 222 3344",
        reporterEmail: "akosua@email.com",
        category: "Driver Behaviour",
        subject: "Driver was rude during trip",
        description:
            "The driver was speaking rudely to me throughout the journey and was driving aggressively. I would like this incident to be reviewed.",
        dateSubmitted: "2026-12-20T16:45:00",
        status: "New",
        tripId: "TRP-1018",
        location: "Spintex, Accra",
    },
    {
        id: "RPT-004",
        reporterName: "Michael Asare",
        reporterType: "Driver",
        reporterPhone: "024 888 1122",
        reporterEmail: "michael@email.com",
        category: "Passenger Behaviour",
        subject: "Passenger damaged my vehicle",
        description:
            "A passenger damaged the interior of my vehicle during a trip. I am reporting this so the incident can be documented and reviewed.",
        dateSubmitted: "2026-12-19T13:20:00",
        status: "Resolved",
        tripId: "TRP-1009",
        location: "Osu, Accra",
        assignedTo: "Admin Team",
        adminNote: "The incident was reviewed and the driver was contacted.",
    },
    {
        id: "RPT-005",
        reporterName: "Abena Ofori",
        reporterType: "Passenger",
        reporterPhone: "027 444 5566",
        reporterEmail: "abena@email.com",
        category: "Trip Issue",
        subject: "Driver did not arrive at pickup point",
        description:
            "I waited at the pickup location for over 20 minutes, but the driver never arrived. I tried calling several times without receiving an answer.",
        dateSubmitted: "2026-12-18T11:05:00",
        status: "Closed",
        tripId: "TRP-0998",
        location: "University of Ghana, Legon",
        assignedTo: "Support Team",
        adminNote: "Trip reviewed and complaint closed after follow-up.",
    },
    {
        id: "RPT-006",
        reporterName: "Yaw Appiah",
        reporterType: "Driver",
        reporterPhone: "050 333 2211",
        reporterEmail: "yaw@email.com",
        category: "Safety",
        subject: "Unsafe pickup location",
        description:
            "The assigned pickup location was unsafe and difficult to access. I would like the location issue reviewed to prevent similar situations.",
        dateSubmitted: "2026-12-17T18:40:00",
        status: "In Progress",
        tripId: "TRP-0984",
        location: "Circle, Accra",
        assignedTo: "Operations Team",
    },
];

const statusStyles: Record<ReportStatus, string> = {
    New: "bg-blue-50 text-blue-700",
    "In Progress": "bg-amber-50 text-amber-700",
    Resolved: "bg-green-50 text-green-700",
    Closed: "bg-black/5 text-black/50",
};

const categories: ReportCategory[] = [
    "Payment",
    "Trip Issue",
    "Driver Behaviour",
    "Passenger Behaviour",
    "App Problem",
    "Safety",
    "Other",
];

const formatDate = (date: string) =>
    new Date(date).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
    });

const formatTime = (date: string) =>
    new Date(date).toLocaleTimeString("en-GB", {
        hour: "2-digit",
        minute: "2-digit",
    });

const Reports = () => {
    const [reports, setReports] = useState<Reports[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [searchQuery, setSearchQuery] = useState("");
    const [typeFilter, setTypeFilter] = useState("All");
    const [categoryFilter, setCategoryFilter] = useState("All");
    const [statusFilter, setStatusFilter] = useState("All");

    const [selectedReport, setSelectedReport] = useState<Reports | null>(null);
    const [adminNote, setAdminNote] = useState("");

    // Loading effect
    useEffect(() => {
        const timer = setTimeout(() => {
            setReports(initialReports);
            setIsLoading(false);
        }, 800);

        return () => clearTimeout(timer);
    }, []);

    const filteredReports = useMemo(() => {
        return reports.filter((report) => {
            const query = searchQuery.toLowerCase().trim();

            const matchesSearch =
                report.id.toLowerCase().includes(query) ||
                report.reporterName.toLowerCase().includes(query) ||
                report.reporterPhone.toLowerCase().includes(query) ||
                report.subject.toLowerCase().includes(query) ||
                report.description.toLowerCase().includes(query) ||
                (report.tripId?.toLowerCase().includes(query) ?? false);

            const matchesType =
                typeFilter === "All" || report.reporterType === typeFilter;

            const matchesCategory =
                categoryFilter === "All" || report.category === categoryFilter;

            const matchesStatus =
                statusFilter === "All" || report.status === statusFilter;

            return (
                matchesSearch &&
                matchesType &&
                matchesCategory &&
                matchesStatus
            );
        });
    }, [reports, searchQuery, typeFilter, categoryFilter, statusFilter]);

    const newReports = reports.filter((r) => r.status === "New").length;

    const inProgressReports = reports.filter(
        (r) => r.status === "In Progress"
    ).length;

    const resolvedReports = reports.filter(
        (r) => r.status === "Resolved" || r.status === "Closed"
    ).length;

    const updateReport = (
        reportId: string,
        updates: Partial<Reports>
    ) => {
        setReports((current) =>
            current.map((report) =>
                report.id === reportId
                    ? { ...report, ...updates }
                    : report
            )
        );

        setSelectedReport((current) =>
            current?.id === reportId
                ? { ...current, ...updates }
                : current
        );
    };

    const handleStatusChange = (status: ReportStatus) => {
        if (!selectedReport) return;

        updateReport(selectedReport.id, { status });
    };

    const handleSaveNote = () => {
        if (!selectedReport || !adminNote.trim()) return;

        updateReport(selectedReport.id, {
            adminNote: adminNote.trim(),
            assignedTo: selectedReport.assignedTo || "Admin Team",
        });

        setAdminNote("");
    };

    const openReport = (report: Reports) => {
        setSelectedReport(report);
        setAdminNote("");
    };

    return (
        <div className="flex flex-col gap-7">

            {/* Header */}
            <div className="flex flex-col gap-1">
                <h1 className="text-2xl font-semibold text-black">
                    Reports
                </h1>
                <p className="text-sm text-black/50">
                    Review and manage reports submitted by drivers and passengers.
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

                {/* Total Reports */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Total Reports</p>
                        <div className="rounded-lg bg-black/5 p-2">
                            <MessageSquareWarning size={19} className="text-black" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {reports.length}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        All submitted reports
                    </p>
                </div>

                {/* New Reports */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">New Reports</p>
                        <div className="rounded-lg bg-blue-50 p-2">
                            <AlertCircle size={19} className="text-blue-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {newReports}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Awaiting review
                    </p>
                </div>

                {/* In Progress */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">In Progress</p>
                        <div className="rounded-lg bg-amber-50 p-2">
                            <Clock3 size={19} className="text-amber-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {inProgressReports}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Currently being investigated
                    </p>
                </div>

                {/* Resolved / Closed */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Resolved / Closed</p>
                        <div className="rounded-lg bg-green-50 p-2">
                            <CheckCircle2 size={19} className="text-green-600" />
                        </div>
                    </div>

                    {isLoading ? (
                        <div className="mt-4 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-4 text-2xl font-semibold text-black">
                            {resolvedReports}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        Reports handled
                    </p>
                </div>
            </div>

            {/* Reports Section */}
            <div className="overflow-hidden rounded-xl border border-black/10 bg-white">

                {/* Search and Filters Header */}
                <div className="flex flex-col gap-4 border-b border-black/10 p-5">
                    <div>
                        <h2 className="font-semibold text-black">
                            Submitted Reports
                        </h2>
                        <p className="mt-1 text-sm text-black/50">
                            View complaints, investigate issues, and update report status.
                        </p>
                    </div>

                    <div className="flex flex-col gap-3 xl:flex-row xl:items-center">
                        <div className="relative flex-1">
                            <Search
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-black/40"
                            />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search by report ID, name, phone, issue or trip ID..."
                                className="h-12 w-full rounded-lg border border-black/10 bg-white pl-11 pr-4 text-sm text-black outline-none placeholder:text-black/40 focus:border-black/40"
                            />
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-2 text-sm text-black/50">
                                <SlidersHorizontal size={16} />
                                <span>Filters</span>
                            </div>

                            <select
                                value={typeFilter}
                                onChange={(e) => setTypeFilter(e.target.value)}
                                className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                            >
                                <option value="All">All Reporters</option>
                                <option value="Driver">Drivers</option>
                                <option value="Passenger">Passengers</option>
                            </select>

                            <select
                                value={categoryFilter}
                                onChange={(e) => setCategoryFilter(e.target.value)}
                                className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                            >
                                <option value="All">All Categories</option>
                                {categories.map((category) => (
                                    <option key={category} value={category}>
                                        {category}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className="h-11 rounded-lg border border-black/10 bg-white px-3 text-sm text-black outline-none focus:border-black/40"
                            >
                                <option value="All">All Statuses</option>
                                <option value="New">New</option>
                                <option value="In Progress">In Progress</option>
                                <option value="Resolved">Resolved</option>
                                <option value="Closed">Closed</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center justify-between">
                        <p className="text-xs text-black/50">
                            {isLoading
                                ? "Loading reports..."
                                : `Showing ${filteredReports.length} of ${reports.length} reports`}
                        </p>

                        {(searchQuery ||
                            typeFilter !== "All" ||
                            categoryFilter !== "All" ||
                            statusFilter !== "All") && (
                            <button
                                onClick={() => {
                                    setSearchQuery("");
                                    setTypeFilter("All");
                                    setCategoryFilter("All");
                                    setStatusFilter("All");
                                }}
                                className="text-xs font-medium text-black underline underline-offset-4"
                            >
                                Clear filters
                            </button>
                        )}
                    </div>
                </div>

                {/* Reports Table */}
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[900px] text-left">
                        <thead className="border-b border-black/10 bg-black/[0.02]">
                        <tr className="text-xs font-medium text-black/50">
                            <th className="px-5 py-4">Report</th>
                            <th className="px-5 py-4">Submitted By</th>
                            <th className="px-5 py-4">Category</th>
                            <th className="px-5 py-4">Date Submitted</th>
                            <th className="px-5 py-4">Status</th>
                            <th className="px-5 py-4 text-right">Action</th>
                        </tr>
                        </thead>

                        <tbody className="divide-y divide-black/10">
                        {isLoading ? (
                            Array.from({ length: 5 }).map((_, index) => (
                                <tr key={index} className="animate-pulse">
                                    <td className="px-5 py-5">
                                        <div className="h-4 w-48 rounded bg-gray-200" />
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
                                        <div className="h-6 w-24 rounded-md bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-3 w-24 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-14 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-6 w-20 rounded-full bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5 text-right">
                                        <div className="ml-auto h-9 w-28 rounded-lg bg-gray-200" />
                                    </td>
                                </tr>
                            ))
                        ) : filteredReports.length > 0 ? (
                            filteredReports.map((report) => (
                                <tr
                                    key={report.id}
                                    className="transition hover:bg-black/[0.02]"
                                >
                                    <td className="px-5 py-4">
                                        <p className="text-sm font-medium text-black">
                                            {report.subject}
                                        </p>
                                        <p className="mt-1 text-xs text-black/40">
                                            {report.id}
                                            {report.tripId && ` · ${report.tripId}`}
                                        </p>
                                    </td>

                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-2">
                                            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-black/5">
                                                {report.reporterType === "Driver" ? (
                                                    <CarFront size={15} className="text-black/60" />
                                                ) : (
                                                    <UserRound size={15} className="text-black/60" />
                                                )}
                                            </div>
                                            <div>
                                                <p className="text-sm font-medium text-black">
                                                    {report.reporterName}
                                                </p>
                                                <p className="mt-0.5 text-xs text-black/40">
                                                    {report.reporterType}
                                                </p>
                                            </div>
                                        </div>
                                    </td>

                                    <td className="px-5 py-4">
                                            <span className="rounded-md bg-black/5 px-2.5 py-1.5 text-xs text-black/70">
                                                {report.category}
                                            </span>
                                    </td>

                                    <td className="px-5 py-4">
                                        <p className="text-sm text-black">
                                            {formatDate(report.dateSubmitted)}
                                        </p>
                                        <p className="mt-1 text-xs text-black/40">
                                            {formatTime(report.dateSubmitted)}
                                        </p>
                                    </td>

                                    <td className="px-5 py-4">
                                            <span
                                                className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[report.status]}`}
                                            >
                                                {report.status}
                                            </span>
                                    </td>

                                    <td className="px-5 py-4 text-right">
                                        <button
                                            onClick={() => openReport(report)}
                                            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-black/10 px-3 text-xs font-medium text-black transition hover:border-black/30 hover:bg-black/5"
                                        >
                                            <Eye size={15} />
                                            View Report
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={6} className="px-5 py-16 text-center">
                                    <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-black/5">
                                        <FileText size={22} className="text-black/40" />
                                    </div>
                                    <p className="mt-4 text-sm font-medium text-black">
                                        No reports found
                                    </p>
                                    <p className="mt-1 text-xs text-black/50">
                                        Try changing your search or filters.
                                    </p>
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Reports Details Modal */}
            {selectedReport && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setSelectedReport(null)}
                >
                    <div
                        className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* Modal Header */}
                        <div className="flex items-start justify-between border-b border-black/10 px-6 py-5">
                            <div>
                                <p className="text-xs font-medium text-black/40">
                                    {selectedReport.id}
                                </p>
                                <h2 className="mt-1 text-lg font-semibold text-black">
                                    Report Details
                                </h2>
                                <p className="mt-1 text-sm text-black/50">
                                    Review the submitted complaint and manage its progress.
                                </p>
                            </div>

                            <button
                                onClick={() => setSelectedReport(null)}
                                className="rounded-lg p-2 text-black/50 transition hover:bg-black/5 hover:text-black"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        {/* Modal Content */}
                        <div className="overflow-y-auto p-6">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <span
                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[selectedReport.status]}`}
                                >
                                    {selectedReport.status}
                                </span>

                                <span className="text-xs text-black/40">
                                    Submitted {formatDate(selectedReport.dateSubmitted)} at{" "}
                                    {formatTime(selectedReport.dateSubmitted)}
                                </span>
                            </div>

                            {/* Report Information */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Report Information
                                </h3>

                                <div className="mt-3 rounded-xl border border-black/10 p-4">
                                    <p className="text-xs text-black/50">Subject</p>
                                    <p className="mt-1 text-sm font-medium text-black">
                                        {selectedReport.subject}
                                    </p>

                                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                                        <div>
                                            <p className="text-xs text-black/50">Category</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedReport.category}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Related Trip</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedReport.tripId || "Not provided"}
                                            </p>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Location</p>
                                            <div className="mt-1 flex items-center gap-1.5 text-sm text-black">
                                                <MapPin size={14} className="text-black/40" />
                                                {selectedReport.location || "Not provided"}
                                            </div>
                                        </div>

                                        <div>
                                            <p className="text-xs text-black/50">Assigned To</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedReport.assignedTo || "Not assigned"}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-5 border-t border-black/10 pt-4">
                                        <p className="text-xs text-black/50">
                                            Full Description
                                        </p>
                                        <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-black/80">
                                            {selectedReport.description}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Reporter Information */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Reporter Information
                                </h3>

                                <div className="mt-3 rounded-xl border border-black/10 p-4">
                                    <div className="flex items-center gap-3">
                                        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-black/5">
                                            {selectedReport.reporterType === "Driver" ? (
                                                <CarFront size={20} className="text-black/60" />
                                            ) : (
                                                <UserRound size={20} className="text-black/60" />
                                            )}
                                        </div>

                                        <div>
                                            <p className="text-sm font-semibold text-black">
                                                {selectedReport.reporterName}
                                            </p>
                                            <p className="mt-0.5 text-xs text-black/50">
                                                {selectedReport.reporterType}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="flex items-center gap-2 text-sm text-black/70">
                                            <Phone size={15} className="text-black/40" />
                                            {selectedReport.reporterPhone}
                                        </div>

                                        <div className="flex items-center gap-2 text-sm text-black/70">
                                            <Mail size={15} className="text-black/40" />
                                            <span className="break-all">
                                                {selectedReport.reporterEmail}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            {/* Admin Notes */}
                            <div className="mt-6">
                                <h3 className="text-sm font-semibold text-black">
                                    Internal Admin Notes
                                </h3>
                                <p className="mt-1 text-xs text-black/50">
                                    Add investigation updates or notes for other administrators.
                                </p>

                                {selectedReport.adminNote && (
                                    <div className="mt-3 rounded-lg bg-black/[0.03] p-3">
                                        <p className="text-xs text-black/40">
                                            Existing note
                                        </p>
                                        <p className="mt-1 text-sm text-black/80">
                                            {selectedReport.adminNote}
                                        </p>
                                    </div>
                                )}

                                <textarea
                                    value={adminNote}
                                    onChange={(e) => setAdminNote(e.target.value)}
                                    rows={3}
                                    placeholder="Write an internal note..."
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

                            {/* Status Management */}
                            <div className="mt-6 border-t border-black/10 pt-5">
                                <h3 className="text-sm font-semibold text-black">
                                    Manage Report
                                </h3>
                                <p className="mt-1 text-xs text-black/50">
                                    Update the status as the complaint moves through the review process.
                                </p>

                                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
                                    {(
                                        [
                                            "New",
                                            "In Progress",
                                            "Resolved",
                                            "Closed",
                                        ] as ReportStatus[]
                                    ).map((status) => (
                                        <button
                                            key={status}
                                            onClick={() => handleStatusChange(status)}
                                            className={`rounded-lg border px-3 py-2.5 text-xs font-medium transition ${
                                                selectedReport.status === status
                                                    ? "border-black bg-black text-white"
                                                    : "border-black/10 text-black/60 hover:border-black/30 hover:bg-black/5"
                                            }`}
                                        >
                                            {status}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="flex justify-end border-t border-black/10 px-6 py-4">
                            <button
                                onClick={() => setSelectedReport(null)}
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

export default Reports;
