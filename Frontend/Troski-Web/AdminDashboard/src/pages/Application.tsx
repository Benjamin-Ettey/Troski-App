import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
    Search,
    SlidersHorizontal,
    CalendarDays,
    Car,
    ArrowRight,
    Users,
    X,
} from "lucide-react";

import {
    getApplications,
    type DriverApplication,
    type ApplicationStatus,
} from "../data/applications";

const statusStyles: Record<ApplicationStatus, string> = {
    Pending: "bg-yellow-50 text-yellow-700",
    "Under Review": "bg-blue-50 text-blue-700",
    Approved: "bg-green-50 text-green-700",
    Rejected: "bg-red-50 text-red-700",
};

// Skeleton loading card
const ApplicationSkeleton = () => (
    <div className="animate-pulse rounded-xl border border-black/10 bg-white p-5">
        {/* Top section */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
            <div className="flex items-center gap-4">
                <div className="h-14 w-14 shrink-0 rounded-full bg-gray-200" />

                <div className="space-y-2">
                    <div className="h-4 w-36 rounded bg-gray-200" />
                    <div className="h-3 w-28 rounded bg-gray-100" />
                    <div className="h-3 w-24 rounded bg-gray-100" />
                </div>
            </div>

            <div className="h-7 w-24 rounded-lg bg-gray-200" />
        </div>

        {/* Details */}
        <div className="mt-5 grid gap-4 border-t border-black/10 pt-5 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((item) => (
                <div key={item} className="space-y-2">
                    <div className="h-3 w-24 rounded bg-gray-100" />
                    <div className="h-4 w-32 rounded bg-gray-200" />
                </div>
            ))}
        </div>

        {/* Button */}
        <div className="mt-5 flex justify-end border-t border-black/10 pt-4">
            <div className="h-11 w-36 rounded-lg bg-gray-200" />
        </div>
    </div>
);

const Application = () => {
    const navigate = useNavigate();

    const [applications, setApplications] = useState<DriverApplication[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");

    // Initial loading
    useEffect(() => {
        const loadApplications = () => {
            setApplications(getApplications());
            setIsLoading(false);
        };

        // Small delay to demonstrate the skeleton while loading.
        const loadingTimer = window.setTimeout(loadApplications, 500);

        return () => window.clearTimeout(loadingTimer);
    }, []);

    // Refresh records when returning to the page
    useEffect(() => {
        const refreshApplications = () => {
            setApplications(getApplications());
        };

        window.addEventListener("focus", refreshApplications);
        window.addEventListener("storage", refreshApplications);

        return () => {
            window.removeEventListener("focus", refreshApplications);
            window.removeEventListener("storage", refreshApplications);
        };
    }, []);

    const filteredApplications = useMemo(() => {
        return applications.filter((application) => {
            const searchValue = search.toLowerCase();

            const matchesSearch =
                application.driverfullname.toLowerCase().includes(searchValue) ||
                application.drivernumber.includes(searchValue) ||
                application.vehiclenumberplate.toLowerCase().includes(searchValue);

            const matchesStatus =
                statusFilter === "All" || application.status === statusFilter;

            return matchesSearch && matchesStatus;
        });
    }, [applications, search, statusFilter]);

    const formatDate = (date: string) => {
        if (!date) return "Not provided";

        return new Date(date).toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "short",
            year: "numeric",
        });
    };

    return (
        <div className="space-y-6 pb-10">

            {/* HEADER */}
            <div>
                <h1 className="text-2xl font-bold text-black">
                    Driver Applications
                </h1>

                <p className="mt-1 text-sm text-black/50">
                    Review and manage driver verification applications.
                </p>
            </div>

            {/* SEARCH AND FILTERS */}
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
                <div className="relative flex-1">
                    <Search
                        size={18}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/50"
                    />

                    <input
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search by driver name, phone or vehicle number..."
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

                <div className="relative md:w-56">
                    <SlidersHorizontal
                        size={17}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/50"
                    />

                    <select
                        value={statusFilter}
                        onChange={(event) => setStatusFilter(event.target.value)}
                        className="h-12 w-full appearance-none rounded-lg border border-black/10 bg-white pl-11 pr-4 text-sm outline-none focus:border-black/40"
                    >
                        <option value="All">All Applications</option>
                        <option value="Pending">Pending</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Approved">Approved</option>
                        <option value="Rejected">Rejected</option>
                    </select>
                </div>
            </div>

            {/* APPLICATION COUNT */}
            <div className="flex items-center justify-between">
                <p className="text-sm text-black/50">
                    Showing{" "}
                    <span className="font-semibold text-black">
                        {isLoading ? "..." : filteredApplications.length}
                    </span>{" "}
                    {filteredApplications.length === 1 ? "application" : "applications"}
                </p>
            </div>

            {/* APPLICATION LIST */}
            <div className="space-y-4">

                {isLoading ? (
                    // SHIMMER LOADING STATE
                    <>
                        <ApplicationSkeleton />
                        <ApplicationSkeleton />
                        <ApplicationSkeleton />
                    </>
                ) : filteredApplications.length > 0 ? (
                    // APPLICATION CARDS
                    filteredApplications.map((application) => (
                        <div
                            key={application.id}
                            className="rounded-xl border border-black/10 bg-white p-5 transition hover:border-black/20"
                        >
                            {/* TOP SECTION */}
                            <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                                <div className="flex min-w-0 items-center gap-4">
                                    <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100">
                                        {application.driverimage ? (
                                            <img
                                                src={application.driverimage}
                                                alt={application.driverfullname}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <Users size={25} className="text-black/50" />
                                        )}
                                    </div>

                                    <div className="min-w-0">
                                        <h3 className="truncate font-semibold text-black">
                                            {application.driverfullname}
                                        </h3>

                                        <p className="mt-1 text-sm text-black/50">
                                            {application.drivernumber}
                                        </p>

                                        <p className="mt-1 text-xs text-black/50">
                                            Application ID: {application.id}
                                        </p>
                                    </div>
                                </div>

                                <span
                                    className={`w-fit rounded-lg px-3 py-2 text-xs font-semibold ${statusStyles[application.status]}`}
                                >
                                    {application.status}
                                </span>
                            </div>

                            {/* DETAILS */}
                            <div className="mt-5 grid gap-4 border-t border-black/10 pt-5 sm:grid-cols-2 lg:grid-cols-3">
                                <div>
                                    <p className="mb-1 text-xs text-black/50">
                                        Date Submitted
                                    </p>

                                    <p className="flex items-center gap-2 text-sm font-medium text-black">
                                        <CalendarDays size={15} className="text-black/50" />
                                        {formatDate(application.dateSubmitted)}
                                    </p>
                                </div>

                                <div>
                                    <p className="mb-1 text-xs text-black/50">
                                        Vehicle Type
                                    </p>

                                    <p className="flex items-center gap-2 text-sm font-medium text-black">
                                        <Car size={15} className="text-black/50" />
                                        Car
                                    </p>
                                </div>

                                <div>
                                    <p className="mb-1 text-xs text-black/50">
                                        Vehicle Registration
                                    </p>

                                    <p className="text-sm font-medium text-black">
                                        {application.vehiclenumberplate || "Not provided"}
                                    </p>
                                </div>
                            </div>

                            {/* REVIEW BUTTON */}
                            <div className="mt-5 flex justify-end border-t border-black/10 pt-4">
                                <button
                                    onClick={() =>
                                        navigate(`/applications/${application.id}`)
                                    }
                                    className="flex items-center gap-2 rounded-lg bg-black px-5 py-2 text-sm font-semibold text-white transition hover:bg-black/90"
                                >
                                    Review Driver
                                    <ArrowRight size={16} />
                                </button>
                            </div>
                        </div>
                    ))
                ) : (
                    // EMPTY STATE
                    <div className="rounded-xl border border-black/10 bg-white px-6 py-16 text-center">
                        <Users size={35} className="mx-auto mb-3 text-black/50" />

                        <h3 className="font-semibold text-black">
                            No applications found
                        </h3>

                        <p className="mt-1 text-sm text-black/50">
                            Try changing your search or application status filter.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Application;