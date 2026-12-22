
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    Users,
    Car,
    CheckCircle2,
    X,
} from "lucide-react";

import {
    getApplications,
    type DriverApplication,
} from "../data/applications";

// Shimmer skeleton matching your existing driver card
const DriverSkeleton = () => (
    <div className="flex animate-pulse flex-col gap-4 rounded-xl border border-ink/10 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        {/* DRIVER PROFILE */}
        <div className="flex min-w-0 items-center gap-4">
            <div className="h-12 w-12 shrink-0 rounded-full bg-gray-200" />

            <div className="space-y-2">
                <div className="h-3.5 w-32 rounded bg-gray-200" />
                <div className="h-3 w-24 rounded bg-gray-100" />
            </div>
        </div>

        {/* VEHICLE REGISTRATION */}
        <div className="flex items-center gap-3 sm:min-w-[180px]">
            <div className="h-9 w-9 shrink-0 rounded-lg bg-gray-100" />

            <div className="space-y-2">
                <div className="h-3 w-20 rounded bg-gray-100" />
                <div className="h-3.5 w-28 rounded bg-gray-200" />
            </div>
        </div>

        {/* APPROVED STATUS */}
        <div className="flex items-center sm:justify-end">
            <div className="h-8 w-24 rounded-lg bg-gray-200" />
        </div>
    </div>
);

const Drivers = () => {
    const [applications, setApplications] = useState<DriverApplication[]>([]);
    const [isLoading, setIsLoading] = useState(true);

    const [search, setSearch] = useState("");

    // Initial loading
    useEffect(() => {
        const loadingTimer = window.setTimeout(() => {
            setApplications(getApplications());
            setIsLoading(false);
        }, 500);

        return () => window.clearTimeout(loadingTimer);
    }, []);

    // Refresh driver records when returning to the page
    useEffect(() => {
        const refreshDrivers = () => {
            setApplications(getApplications());
        };

        window.addEventListener("focus", refreshDrivers);
        window.addEventListener("storage", refreshDrivers);

        return () => {
            window.removeEventListener("focus", refreshDrivers);
            window.removeEventListener("storage", refreshDrivers);
        };
    }, []);

    // Only approved applications appear on this page
    const approvedDrivers = useMemo(() => {
        return applications.filter(
            (application) => application.status === "Approved"
        );
    }, [applications]);

    // Search approved drivers
    const filteredDrivers = useMemo(() => {
        const searchValue = search.trim().toLowerCase();

        if (!searchValue) return approvedDrivers;

        return approvedDrivers.filter((driver) => {
            return (
                driver.driverfullname.toLowerCase().includes(searchValue) ||
                driver.drivernumber.toLowerCase().includes(searchValue) ||
                driver.vehiclenumberplate.toLowerCase().includes(searchValue)
            );
        });
    }, [approvedDrivers, search]);

    return (
        <div className="space-y-7 pb-10">

            {/* PAGE HEADER */}
            <div>
                <h1 className="text-2xl font-bold text-ink">
                    Approved Drivers
                </h1>

                <p className="mt-1 text-sm text-black/50">
                    View and manage all verified drivers on Troski.
                </p>
            </div>

            {/* CENTERED SEARCH BAR */}
            <div className="mx-auto w-full max-w-2xl">
                <div className="relative">
                    <Search
                        size={19}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/50"
                    />

                    <input
                        type="text"
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search drivers by name, phone number or number plate..."
                        className="h-13 w-full rounded-xl border border-ink/10 bg-white pl-12 pr-11 text-sm text-ink outline-none transition placeholder:text-black/50 focus:border-ink/40 focus:ring-2 focus:ring-ink/5"
                    />

                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch("")}
                            aria-label="Clear search"
                            className="absolute right-4 top-1/2 -translate-y-1/2 text-black/50 transition hover:text-ink"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>
            </div>

            {/* DRIVER COUNT */}
            <div className="flex items-center justify-between">
                <p className="text-sm text-black/50">
                    Showing{" "}
                    <span className="font-semibold text-ink">
                        {isLoading ? "..." : filteredDrivers.length}
                    </span>{" "}
                    {filteredDrivers.length === 1 ? "driver" : "drivers"}
                </p>
            </div>

            {/* DRIVER LIST */}
            <div className="space-y-3">

                {isLoading ? (
                    <>
                        <DriverSkeleton />
                        <DriverSkeleton />
                        <DriverSkeleton />
                    </>
                ) : filteredDrivers.length > 0 ? (
                    filteredDrivers.map((driver) => (
                        <div
                            key={driver.id}
                            className="flex flex-col gap-4 rounded-xl border border-ink/10 bg-white px-5 py-4 transition hover:border-ink/20 sm:flex-row sm:items-center sm:justify-between"
                        >
                            {/* DRIVER PROFILE */}
                            <div className="flex min-w-0 items-center gap-4">
                                <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100">
                                    {driver.driverimage ? (
                                        <img
                                            src={driver.driverimage}
                                            alt={driver.driverfullname}
                                            className="h-full w-full object-cover"
                                        />
                                    ) : (
                                        <Users size={22} className="text-black/50" />
                                    )}
                                </div>

                                <div className="min-w-0">
                                    <h3 className="truncate text-sm font-semibold text-black">
                                        {driver.driverfullname}
                                    </h3>

                                    <p className="mt-1 text-sm text-black/50">
                                        {driver.drivernumber}
                                    </p>
                                </div>
                            </div>

                            {/* VEHICLE REGISTRATION */}
                            <div className="flex items-center gap-3 sm:min-w-[180px]">
                                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-black/50">
                                    <Car size={18} />
                                </div>

                                <div>
                                    <p className="text-xs text-black/50">
                                        Number Plate
                                    </p>

                                    <p className="mt-1 text-sm font-medium text-ink">
                                        {driver.vehiclenumberplate || "Not provided"}
                                    </p>
                                </div>
                            </div>

                            {/* APPROVED STATUS */}
                            <div className="flex items-center sm:justify-end">
                                <span className="inline-flex items-center gap-2 rounded-lg bg-green-500 px-3 py-2 text-xs font-semibold text-white">
                                    <CheckCircle2 size={15} />
                                    Approved
                                </span>
                            </div>
                        </div>
                    ))
                ) : (
                    /* EMPTY STATE */
                    <div className="rounded-xl border border-ink/10 bg-white px-6 py-16 text-center">
                        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-50">
                            <Users size={27} className="text-black/50" />
                        </div>

                        <h3 className="font-semibold text-ink">
                            {search ? "No matching drivers found" : "No approved drivers yet"}
                        </h3>

                        <p className="mx-auto mt-2 max-w-sm text-sm text-black/50">
                            {search
                                ? "Try searching with a different name, phone number or vehicle registration."
                                : "Drivers will appear here once their applications have been approved."}
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Drivers;
