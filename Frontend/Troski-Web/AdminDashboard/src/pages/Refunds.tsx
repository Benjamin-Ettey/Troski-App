
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    Wallet,
    ArrowDownLeft,
    CalendarDays,
    UserRound,
    Receipt,
    CheckCircle2,
    Clock3,
    XCircle,
    CarFront,
    Banknote,
} from "lucide-react";

type RefundStatus = "Completed" | "Processing" | "Failed";

interface Refund {
    id: string;
    transactionId: string;
    passengerName: string;
    passengerPhone: string;
    rideId: string;
    amount: number;
    reason: string;
    paymentMethod: string;
    refundDate: string;
    status: RefundStatus;
}

const initialRefunds: Refund[] = [
    {
        id: "REF-001",
        transactionId: "TXN-782341",
        passengerName: "Kwame Mensah",
        passengerPhone: "+233 24 123 4567",
        rideId: "TRP-1024",
        amount: 85.0,
        reason: "Driver did not arrive at pickup point",
        paymentMethod: "Mobile Money",
        refundDate: "2026-12-21T10:30:00",
        status: "Completed",
    },
    {
        id: "REF-002",
        transactionId: "TXN-782342",
        passengerName: "Akosua Boateng",
        passengerPhone: "+233 55 234 5678",
        rideId: "TRP-1023",
        amount: 120.0,
        reason: "Ride cancelled after payment",
        paymentMethod: "Mobile Money",
        refundDate: "2026-12-21T09:15:00",
        status: "Processing",
    },
    {
        id: "REF-003",
        transactionId: "TXN-782343",
        passengerName: "Abena Ofori",
        passengerPhone: "+233 27 456 7890",
        rideId: "TRP-1022",
        amount: 65.0,
        reason: "Duplicate payment",
        paymentMethod: "Card",
        refundDate: "2026-12-20T15:45:00",
        status: "Completed",
    },
    {
        id: "REF-004",
        transactionId: "TXN-782344",
        passengerName: "Yaw Appiah",
        passengerPhone: "+233 50 567 8901",
        rideId: "TRP-1021",
        amount: 95.0,
        reason: "Incorrect fare charged",
        paymentMethod: "Mobile Money",
        refundDate: "2026-12-20T12:20:00",
        status: "Failed",
    },
    {
        id: "REF-005",
        transactionId: "TXN-782345",
        passengerName: "Daniel Owusu",
        passengerPhone: "+233 20 345 6789",
        rideId: "TRP-1020",
        amount: 150.0,
        reason: "Service issue reported by passenger",
        paymentMethod: "Card",
        refundDate: "2026-12-19T11:10:00",
        status: "Completed",
    },
    {
        id: "REF-006",
        transactionId: "TXN-782346",
        passengerName: "Michael Asare",
        passengerPhone: "+233 54 321 9876",
        rideId: "TRP-1019",
        amount: 70.0,
        reason: "Trip cancelled due to vehicle breakdown",
        paymentMethod: "Mobile Money",
        refundDate: "2026-12-18T14:00:00",
        status: "Processing",
    },
];

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat("en-GH", {
        style: "currency",
        currency: "GHS",
        minimumFractionDigits: 2,
    }).format(amount);

const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-GH", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
    });

const statusStyles: Record<RefundStatus, string> = {
    Completed: "bg-green-100 text-green-700",
    Processing: "bg-yellow-100 text-yellow-700",
    Failed: "bg-red-100 text-red-700",
};

const Refund = () => {
    const [refunds, setRefunds] = useState<Refund[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [statusFilter, setStatusFilter] = useState("All");
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setRefunds(initialRefunds);
            setIsLoading(false);
        }, 500);

        return () => clearTimeout(timer);
    }, []);

    const filteredRefunds = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();

        return refunds.filter((refund) => {
            const matchesSearch =
                !query ||
                refund.id.toLowerCase().includes(query) ||
                refund.transactionId.toLowerCase().includes(query) ||
                refund.passengerName.toLowerCase().includes(query) ||
                refund.passengerPhone.toLowerCase().includes(query) ||
                refund.rideId.toLowerCase().includes(query) ||
                refund.reason.toLowerCase().includes(query);

            const matchesStatus =
                statusFilter === "All" || refund.status === statusFilter;

            return matchesSearch && matchesStatus;
        });
    }, [refunds, searchQuery, statusFilter]);

    const totalRefunded = refunds
        .filter((refund) => refund.status === "Completed")
        .reduce((total, refund) => total + refund.amount, 0);


    const processingCount = refunds.filter(
        (refund) => refund.status === "Processing"
    ).length;

    const failedCount = refunds.filter(
        (refund) => refund.status === "Failed"
    ).length;

    return (
        <div className="space-y-8">
            {/* Page Header */}
            <div>
                <h1 className="text-2xl font-semibold text-black">
                    Refunds
                </h1>
                <p className="mt-1 text-sm text-black/50">
                    Track and monitor refunds processed by Troski.
                </p>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Total Refunds</p>
                        <div className="rounded-lg bg-black/5 p-2">
                            <Receipt size={19} className="text-black" />
                        </div>
                    </div>
                    <p className="mt-3 text-2xl font-semibold text-black">
                        {refunds.length}
                    </p>
                    <p className="mt-1 text-xs text-black/40">
                        All refund transactions
                    </p>
                </div>

                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Total Refunded</p>
                        <div className="rounded-lg bg-green-50 p-2">
                            <Wallet size={19} className="text-green-600" />
                        </div>
                    </div>
                    <p className="mt-3 text-2xl font-semibold text-black">
                        {formatCurrency(totalRefunded)}
                    </p>
                    <p className="mt-1 text-xs text-black/40">
                        Successfully refunded amount
                    </p>
                </div>

                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Processing</p>
                        <div className="rounded-lg bg-yellow-50 p-2">
                            <Clock3 size={19} className="text-yellow-600" />
                        </div>
                    </div>
                    <p className="mt-3 text-2xl font-semibold text-black">
                        {processingCount}
                    </p>
                    <p className="mt-1 text-xs text-black/40">
                        Awaiting completion
                    </p>
                </div>

                <div className="rounded-xl border border-black/10 bg-white p-5">
                    <div className="flex items-center justify-between">
                        <p className="text-sm text-black/50">Failed Refunds</p>
                        <div className="rounded-lg bg-red-50 p-2">
                            <XCircle size={19} className="text-red-600" />
                        </div>
                    </div>
                    <p className="mt-3 text-2xl font-semibold text-black">
                        {failedCount}
                    </p>
                    <p className="mt-1 text-xs text-black/40">
                        Unsuccessful transactions
                    </p>
                </div>
            </div>

            {/* Search and Filters */}
            <div className="flex flex-col items-center gap-4 sm:flex-row">
                <div className="relative w-full flex-1">
                    <Search
                        size={19}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/40"
                    />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search passenger, transaction ID, ride ID..."
                        className="h-13 w-full rounded-xl border border-black/10 bg-white pl-12 pr-4 text-sm text-black outline-none transition placeholder:text-black/40 focus:border-black/30"
                    />
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="h-13 w-full rounded-xl border border-black/10 bg-white px-4 text-sm text-black outline-none transition focus:border-black/30 sm:w-48"
                >
                    <option value="All">All Statuses</option>
                    <option value="Completed">Completed</option>
                    <option value="Processing">Processing</option>
                    <option value="Failed">Failed</option>
                </select>
            </div>

            {/* Refund Transactions */}
            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-black">
                        Refund Transactions
                    </h2>
                    <span className="text-sm text-black/50">
            {filteredRefunds.length} transactions
          </span>
                </div>

                {isLoading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <div
                                key={index}
                                className="flex animate-pulse items-center gap-4 rounded-xl border border-black/10 bg-white px-5 py-5"
                            >
                                <div className="h-11 w-11 rounded-xl bg-gray-200" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-4 w-40 rounded bg-gray-200" />
                                    <div className="h-3 w-56 max-w-full rounded bg-gray-200" />
                                </div>
                                <div className="h-6 w-24 rounded-full bg-gray-200" />
                            </div>
                        ))}
                    </div>
                ) : filteredRefunds.length > 0 ? (
                    <div className="space-y-3">
                        {filteredRefunds.map((refund) => (
                            <div
                                key={refund.id}
                                className="flex flex-col gap-4 rounded-xl border border-black/10 bg-white px-5 py-5 transition hover:border-black/20 lg:flex-row lg:items-center"
                            >
                                {/* Refund Icon */}
                                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-black/5">
                                    <ArrowDownLeft size={21} className="text-black" />
                                </div>

                                {/* Main Information */}
                                <div className="min-w-0 flex-1">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <h3 className="text-sm font-semibold text-black">
                                            {refund.passengerName}
                                        </h3>
                                        <span className="text-xs text-black/40">
                      {refund.id}
                    </span>
                                    </div>

                                    <p className="mt-1 text-sm text-black/50">
                                        {refund.reason}
                                    </p>

                                    <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-black/50">
                    <span className="flex items-center gap-1.5">
                      <UserRound size={14} />
                        {refund.passengerPhone}
                    </span>

                                        <span className="flex items-center gap-1.5">
                      <CarFront size={14} />
                                            {refund.rideId}
                    </span>

                                        <span className="flex items-center gap-1.5">
                      <Banknote size={14} />
                                            {refund.paymentMethod}
                    </span>

                                        <span className="flex items-center gap-1.5">
                      <CalendarDays size={14} />
                                            {formatDate(refund.refundDate)}
                    </span>
                                    </div>

                                    <p className="mt-2 text-xs text-black/40">
                                        Transaction ID: {refund.transactionId}
                                    </p>
                                </div>

                                {/* Amount and Status */}
                                <div className="flex shrink-0 flex-row items-center justify-between gap-4 border-t border-black/5 pt-4 lg:flex-col lg:items-end lg:border-t-0 lg:pt-0">
                                    <div className="text-left lg:text-right">
                                        <p className="text-xs text-black/40">
                                            Refund Amount
                                        </p>
                                        <p className="mt-1 text-lg font-semibold text-black">
                                            {formatCurrency(refund.amount)}
                                        </p>
                                    </div>

                                    <span
                                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${statusStyles[refund.status]}`}
                                    >
                    {refund.status === "Completed" && (
                        <CheckCircle2 size={13} />
                    )}
                                        {refund.status === "Processing" && (
                                            <Clock3 size={13} />
                                        )}
                                        {refund.status === "Failed" && (
                                            <XCircle size={13} />
                                        )}
                                        {refund.status}
                  </span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    <div className="rounded-xl border border-black/10 bg-white px-5 py-14 text-center">
                        <Receipt
                            size={30}
                            className="mx-auto text-black/30"
                        />
                        <h3 className="mt-3 text-sm font-semibold text-black">
                            No refunds found
                        </h3>
                        <p className="mt-1 text-sm text-black/50">
                            Try adjusting your search or status filter.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Refund;
