
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    CalendarDays,
    Clock3,
    Eye,
    X,
    CarFront,
    UserRound,
    Receipt,
} from "lucide-react";

export type RideStatus = "Completed" | "Cancelled" | "Ongoing";

export interface RideRecord {
    id: string;
    personName: string;
    personPhone: string;
    otherPartyName: string;
    otherPartyPhone: string;
    vehicle: string;
    plateNumber: string;
    pickup: string;
    destination: string;
    date: string;
    time: string;
    fare: number;
    paymentMethod: string;
    status: RideStatus;
}

interface RideHistoryProps {
    title: string;
    description: string;
    personLabel: "Passenger" | "Driver";
    otherPartyLabel: "Driver" | "Passenger";
    records: RideRecord[];
}

const statusStyles: Record<RideStatus, string> = {
    Completed: "bg-green-50 text-green-700",
    Cancelled: "bg-red-50 text-red-700",
    Ongoing: "bg-blue-50 text-blue-700",
};

const RideHistory = ({
                         title,
                         description,
                         personLabel,
                         otherPartyLabel,
                         records,
                     }: RideHistoryProps) => {
    const [search, setSearch] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [selectedRide, setSelectedRide] = useState<RideRecord | null>(null);
    const [isLoading, setIsLoading] = useState(true);

    // Loading shimmer effect
    useEffect(() => {
        const timer = setTimeout(() => {
            setIsLoading(false);
        }, 800);

        return () => clearTimeout(timer);
    }, []);

    const filteredRecords = useMemo(() => {
        return records.filter((ride) => {
            const query = search.toLowerCase();

            const matchesSearch = [
                ride.id,
                ride.personName,
                ride.personPhone,
                ride.otherPartyName,
                ride.otherPartyPhone,
                ride.pickup,
                ride.destination,
                ride.plateNumber,
            ].some((value) => value.toLowerCase().includes(query));

            const matchesStatus =
                statusFilter === "All" || ride.status === statusFilter;

            return matchesSearch && matchesStatus;
        });
    }, [records, search, statusFilter]);

    const completed = records.filter(
        (ride) => ride.status === "Completed"
    ).length;

    const cancelled = records.filter(
        (ride) => ride.status === "Cancelled"
    ).length;

    const ongoing = records.filter(
        (ride) => ride.status === "Ongoing"
    ).length;

    const formatFare = (amount: number) =>
        new Intl.NumberFormat("en-GH", {
            style: "currency",
            currency: "GHS",
            minimumFractionDigits: 2,
        }).format(amount);

    return (
        <div className="flex flex-col gap-7">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-semibold text-black">{title}</h1>
                <p className="mt-1 text-sm text-black/50">{description}</p>
            </div>

            {/* Summary */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {/* Total Rides */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <p className="text-sm text-black/50">Total Rides</p>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-3 text-2xl font-semibold text-black">
                            {records.length}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-black/40">
                        All recorded rides
                    </p>
                </div>

                {/* Completed Rides */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <p className="text-sm text-black/50">Completed Rides</p>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-3 text-2xl font-semibold text-black">
                            {completed}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-green-600">
                        Successfully completed
                    </p>
                </div>

                {/* Ongoing Rides */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <p className="text-sm text-black/50">Ongoing Rides</p>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-3 text-2xl font-semibold text-black">
                            {ongoing}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-blue-600">
                        Currently in progress
                    </p>
                </div>

                {/* Cancelled Rides */}
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <p className="text-sm text-black/50">Cancelled Rides</p>

                    {isLoading ? (
                        <div className="mt-3 h-8 w-16 animate-pulse rounded-md bg-gray-200" />
                    ) : (
                        <p className="mt-3 text-2xl font-semibold text-black">
                            {cancelled}
                        </p>
                    )}

                    <p className="mt-1 text-xs text-red-600">
                        Cancelled bookings
                    </p>
                </div>
            </div>

            {/* History Table */}
            <div className="overflow-hidden rounded-xl border border-black/10 bg-white">
                <div className="flex flex-col gap-4 border-b border-black/10 p-5">
                    <div>
                        <h2 className="font-semibold text-black">Ride Records</h2>
                        <p className="mt-1 text-sm text-black/50">
                            View and track all rides associated with each {personLabel.toLowerCase()}.
                        </p>
                    </div>

                    <div className="flex flex-col gap-3 sm:flex-row">
                        <div className="relative flex-1">
                            <Search
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-black/40"
                            />
                            <input
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                placeholder={`Search by ride ID, ${personLabel.toLowerCase()}, location or phone...`}
                                className="h-12 w-full rounded-lg border border-black/10 bg-white pl-11 pr-4 text-sm text-black outline-none placeholder:text-black/40 focus:border-black/40"
                            />
                        </div>

                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="h-12 rounded-lg border border-black/10 bg-white px-4 text-sm text-black outline-none focus:border-black/40"
                        >
                            <option value="All">All Ride Statuses</option>
                            <option value="Completed">Completed</option>
                            <option value="Ongoing">Ongoing</option>
                            <option value="Cancelled">Cancelled</option>
                        </select>
                    </div>

                    <p className="text-xs text-black/50">
                        {isLoading
                            ? "Loading ride records..."
                            : `Showing ${filteredRecords.length} of ${records.length} rides`}
                    </p>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full min-w-[1050px] text-left">
                        <thead className="border-b border-black/10 bg-black/[0.02]">
                        <tr className="text-xs font-medium text-black/50">
                            <th className="px-5 py-4">Ride ID</th>
                            <th className="px-5 py-4">{personLabel}</th>
                            <th className="px-5 py-4">{otherPartyLabel}</th>
                            <th className="px-5 py-4">Route</th>
                            <th className="px-5 py-4">Date</th>
                            <th className="px-5 py-4">Fare</th>
                            <th className="px-5 py-4">Status</th>
                            <th className="px-5 py-4 text-right">Action</th>
                        </tr>
                        </thead>

                        <tbody className="divide-y divide-black/10">
                        {isLoading ? (
                            Array.from({ length: 5 }).map((_, index) => (
                                <tr key={index} className="animate-pulse">
                                    <td className="px-5 py-5">
                                        <div className="h-4 w-20 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-4 w-28 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-20 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-4 w-28 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-20 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-4 w-36 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-32 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-4 w-24 rounded bg-gray-200" />
                                        <div className="mt-2 h-3 w-14 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-4 w-20 rounded bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="h-6 w-20 rounded-full bg-gray-200" />
                                    </td>

                                    <td className="px-5 py-5">
                                        <div className="ml-auto h-9 w-28 rounded-lg bg-gray-200" />
                                    </td>
                                </tr>
                            ))
                        ) : filteredRecords.map((ride) => (
                            <tr
                                key={ride.id}
                                className="transition hover:bg-black/[0.02]"
                            >
                                <td className="px-5 py-4">
                                    <p className="text-sm font-medium text-black">
                                        {ride.id}
                                    </p>
                                </td>

                                <td className="px-5 py-4">
                                    <p className="text-sm font-medium text-black">
                                        {ride.personName}
                                    </p>
                                    <p className="mt-1 text-xs text-black/40">
                                        {ride.personPhone}
                                    </p>
                                </td>

                                <td className="px-5 py-4">
                                    <p className="text-sm text-black">
                                        {ride.otherPartyName}
                                    </p>
                                    <p className="mt-1 text-xs text-black/40">
                                        {ride.otherPartyPhone}
                                    </p>
                                </td>

                                <td className="max-w-[220px] px-5 py-4">
                                    <p className="truncate text-sm text-black">
                                        {ride.pickup}
                                    </p>
                                    <p className="mt-1 truncate text-xs text-black/40">
                                        To: {ride.destination}
                                    </p>
                                </td>

                                <td className="px-5 py-4">
                                    <p className="text-sm text-black">{ride.date}</p>
                                    <p className="mt-1 text-xs text-black/40">{ride.time}</p>
                                </td>

                                <td className="px-5 py-4">
                                    <p className="text-sm font-medium text-black">
                                        {formatFare(ride.fare)}
                                    </p>
                                </td>

                                <td className="px-5 py-4">
                                        <span
                                            className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[ride.status]}`}
                                        >
                                            {ride.status}
                                        </span>
                                </td>

                                <td className="px-5 py-4 text-right">
                                    <button
                                        onClick={() => setSelectedRide(ride)}
                                        className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg border border-black/10 px-3 text-xs font-medium text-black transition hover:border-black/30 hover:bg-black/5"
                                    >
                                        <Eye size={15} />
                                        View Details
                                    </button>
                                </td>
                            </tr>
                        ))}

                        {!isLoading && filteredRecords.length === 0 && (
                            <tr>
                                <td colSpan={8} className="px-5 py-16 text-center">
                                    <Receipt
                                        size={25}
                                        className="mx-auto text-black/30"
                                    />
                                    <p className="mt-3 text-sm font-medium text-black">
                                        No ride records found
                                    </p>
                                    <p className="mt-1 text-xs text-black/50">
                                        Try adjusting your search or status filter.
                                    </p>
                                </td>
                            </tr>
                        )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Ride Details Modal */}
            {selectedRide && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => setSelectedRide(null)}
                >
                    <div
                        className="flex max-h-[90vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl bg-white shadow-xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-start justify-between border-b border-black/10 px-6 py-5">
                            <div>
                                <p className="text-xs text-black/40">
                                    {selectedRide.id}
                                </p>
                                <h2 className="mt-1 text-lg font-semibold text-black">
                                    Ride Details
                                </h2>
                            </div>

                            <button
                                onClick={() => setSelectedRide(null)}
                                className="rounded-lg p-2 text-black/50 hover:bg-black/5"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="overflow-y-auto p-6">
                            <div className="flex items-center justify-between">
                                <span
                                    className={`rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[selectedRide.status]}`}
                                >
                                    {selectedRide.status}
                                </span>
                                <span className="text-sm font-semibold text-black">
                                    {formatFare(selectedRide.fare)}
                                </span>
                            </div>

                            <div className="mt-6 rounded-xl border border-black/10 p-4">
                                <h3 className="text-sm font-semibold text-black">
                                    Journey Information
                                </h3>

                                <div className="mt-4 flex gap-3">
                                    <div className="flex flex-col items-center pt-1">
                                        <span className="h-2.5 w-2.5 rounded-full border-2 border-green-600" />
                                        <span className="my-1 h-10 border-l border-dashed border-black/20" />
                                        <span className="h-2.5 w-2.5 rounded-full bg-red-500" />
                                    </div>

                                    <div className="flex-1">
                                        <div>
                                            <p className="text-xs text-black/40">Pickup Location</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedRide.pickup}
                                            </p>
                                        </div>
                                        <div className="mt-7">
                                            <p className="text-xs text-black/40">Destination</p>
                                            <p className="mt-1 text-sm text-black">
                                                {selectedRide.destination}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 grid grid-cols-2 gap-4">
                                <div className="rounded-xl border border-black/10 p-4">
                                    <CalendarDays size={17} className="text-black/40" />
                                    <p className="mt-3 text-xs text-black/40">Ride Date</p>
                                    <p className="mt-1 text-sm font-medium text-black">
                                        {selectedRide.date}
                                    </p>
                                </div>

                                <div className="rounded-xl border border-black/10 p-4">
                                    <Clock3 size={17} className="text-black/40" />
                                    <p className="mt-3 text-xs text-black/40">Ride Time</p>
                                    <p className="mt-1 text-sm font-medium text-black">
                                        {selectedRide.time}
                                    </p>
                                </div>
                            </div>

                            <div className="mt-5 rounded-xl border border-black/10 p-4">
                                <h3 className="text-sm font-semibold text-black">
                                    {personLabel} Information
                                </h3>
                                <div className="mt-3 flex items-center gap-3">
                                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/5">
                                        <UserRound size={19} className="text-black/60" />
                                    </div>
                                    <div>
                                        <p className="text-sm font-medium text-black">
                                            {selectedRide.personName}
                                        </p>
                                        <p className="mt-1 text-xs text-black/50">
                                            {selectedRide.personPhone}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-4 border-t border-black/10 pt-4">
                                    <h3 className="text-sm font-semibold text-black">
                                        {otherPartyLabel} Information
                                    </h3>
                                    <div className="mt-3 flex items-center gap-3">
                                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-black/5">
                                            {otherPartyLabel === "Driver" ? (
                                                <CarFront size={19} className="text-black/60" />
                                            ) : (
                                                <UserRound size={19} className="text-black/60" />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-sm font-medium text-black">
                                                {selectedRide.otherPartyName}
                                            </p>
                                            <p className="mt-1 text-xs text-black/50">
                                                {selectedRide.otherPartyPhone}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="mt-5 rounded-xl border border-black/10 p-4">
                                <h3 className="text-sm font-semibold text-black">
                                    Vehicle & Payment
                                </h3>

                                <div className="mt-3 grid grid-cols-2 gap-4">
                                    <div>
                                        <p className="text-xs text-black/40">Vehicle</p>
                                        <p className="mt-1 text-sm text-black">
                                            {selectedRide.vehicle}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-black/40">Number Plate</p>
                                        <p className="mt-1 text-sm text-black">
                                            {selectedRide.plateNumber}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-black/40">Payment Method</p>
                                        <p className="mt-1 text-sm text-black">
                                            {selectedRide.paymentMethod}
                                        </p>
                                    </div>
                                    <div>
                                        <p className="text-xs text-black/40">Fare</p>
                                        <p className="mt-1 text-sm font-semibold text-black">
                                            {formatFare(selectedRide.fare)}
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end border-t border-black/10 px-6 py-4">
                            <button
                                onClick={() => setSelectedRide(null)}
                                className="h-10 rounded-lg border border-black/10 px-5 text-sm font-medium text-black hover:bg-black/5"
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

export default RideHistory;
