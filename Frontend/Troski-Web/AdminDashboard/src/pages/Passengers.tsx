
import { useEffect, useMemo, useState } from "react";
import {
    Search,
    Users,
    Mail,
    Phone,
    UserRound,
} from "lucide-react";

interface Passenger {
    id: string;
    fullName: string;
    email: string;
    phone: string;
    profileImage?: string;
}

const initialPassengers: Passenger[] = [
    {
        id: "PAX-001",
        fullName: "Kwame Mensah",
        email: "kwamemensah@gmail.com",
        phone: "+233 24 123 4567",
    },
    {
        id: "PAX-002",
        fullName: "Akosua Boateng",
        email: "akosuaboateng@gmail.com",
        phone: "+233 55 234 5678",
    },
    {
        id: "PAX-003",
        fullName: "Daniel Owusu",
        email: "danielowusu@gmail.com",
        phone: "+233 20 345 6789",
    },
    {
        id: "PAX-004",
        fullName: "Abena Ofori",
        email: "abenaofori@gmail.com",
        phone: "+233 27 456 7890",
    },
    {
        id: "PAX-005",
        fullName: "Yaw Appiah",
        email: "yawappiah@gmail.com",
        phone: "+233 50 567 8901",
    },
];

const Passenger = () => {
    const [passengers, setPassengers] = useState<Passenger[]>([]);
    const [searchQuery, setSearchQuery] = useState("");
    const [isLoading, setIsLoading] = useState(true);

    useEffect(() => {
        const timer = setTimeout(() => {
            setPassengers(initialPassengers);
            setIsLoading(false);
        }, 500);

        return () => clearTimeout(timer);
    }, []);

    const filteredPassengers = useMemo(() => {
        const query = searchQuery.toLowerCase().trim();

        if (!query) return passengers;

        return passengers.filter(
            (passenger) =>
                passenger.fullName.toLowerCase().includes(query) ||
                passenger.email.toLowerCase().includes(query) ||
                passenger.phone.toLowerCase().includes(query) ||
                passenger.id.toLowerCase().includes(query)
        );
    }, [passengers, searchQuery]);

    return (
        <div className="space-y-8">
            {/* Header */}
            <div>
                <h1 className="text-2xl font-semibold text-black">
                    Passengers
                </h1>
                <p className="mt-1 text-sm text-black/50">
                    View and manage all registered passengers.
                </p>
            </div>

            {/* Total Passengers */}
            <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl ">
                    <Users size={21} className="text-black" />
                </div>

                <div>
                    <p className="text-sm text-black/50">
                        Total Passengers
                    </p>
                    <p className="text-2xl font-semibold text-black">
                        {passengers.length.toLocaleString()}
                    </p>
                </div>
            </div>

            {/* Search Bar */}
            <div className="flex justify-center">
                <div className="relative w-full max-w-2xl">
                    <Search
                        size={19}
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-black/40"
                    />

                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search by passenger name, email or phone number..."
                        className="h-13 w-full rounded-xl border border-black/10 bg-white pl-12 pr-4 text-sm text-black outline-none transition placeholder:text-black/40 focus:border-black/30"
                    />
                </div>
            </div>

            {/* Passenger List */}
            <div className="space-y-3">
                <div className="flex items-center justify-between">
                    <h2 className="text-base font-semibold text-black">
                        All Passengers
                    </h2>

                    <span className="text-sm text-black/50">
            {filteredPassengers.length} passengers
          </span>
                </div>

                {/* Loading Skeleton */}
                {isLoading ? (
                    <div className="space-y-3">
                        {Array.from({ length: 4 }).map((_, index) => (
                            <div
                                key={index}
                                className="flex animate-pulse items-center gap-4 rounded-xl border border-black/10 bg-white px-5 py-4"
                            >
                                <div className="h-11 w-11 shrink-0 rounded-full bg-gray-200" />

                                <div className="flex-1 space-y-2">
                                    <div className="h-4 w-40 rounded bg-gray-200" />
                                    <div className="h-3 w-56 max-w-full rounded bg-gray-200" />
                                    <div className="h-3 w-32 rounded bg-gray-200" />
                                </div>

                                <div className="h-7 w-20 rounded-full bg-gray-200" />
                            </div>
                        ))}
                    </div>
                ) : filteredPassengers.length > 0 ? (
                    <div className="space-y-3">
                        {filteredPassengers.map((passenger) => (
                            <div
                                key={passenger.id}
                                className="flex flex-col gap-4 rounded-xl border border-black/10 bg-white px-5 py-4 transition hover:border-black/20 sm:flex-row sm:items-center"
                            >
                                {/* Passenger Details */}
                                <div className="flex min-w-0 flex-1 items-center gap-4">
                                    {/* Profile Image */}
                                    <div className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-black/5">
                                        {passenger.profileImage ? (
                                            <img
                                                src={passenger.profileImage}
                                                alt={passenger.fullName}
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <UserRound
                                                size={21}
                                                className="text-black/60"
                                            />
                                        )}
                                    </div>

                                    {/* Passenger Information */}
                                    <div className="min-w-0 flex-1">
                                        <h3 className="truncate text-sm font-semibold text-black">
                                            {passenger.fullName}
                                        </h3>

                                        <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-6">
                                            {/* Email */}
                                            <div className="flex min-w-0 items-center gap-2">
                                                <Mail
                                                    size={15}
                                                    className="shrink-0 text-black/40"
                                                />
                                                <span className="truncate text-sm text-black/50">
                          {passenger.email}
                        </span>
                                            </div>

                                            {/* Phone */}
                                            <div className="flex items-center gap-2">
                                                <Phone
                                                    size={15}
                                                    className="shrink-0 text-black/40"
                                                />
                                                <span className="text-sm text-black/50">
                          {passenger.phone}
                        </span>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                {/* Registration Status */}
                                <div className="flex shrink-0 sm:justify-end">
                  <span className="rounded-full bg-green-100 px-3 py-1.5 text-xs font-medium text-green-700">
                    Registered
                  </span>
                                </div>
                            </div>
                        ))}
                    </div>
                ) : (
                    /* Empty State */
                    <div className="rounded-xl border border-black/10 bg-white px-5 py-14 text-center">
                        <Users
                            size={30}
                            className="mx-auto text-black/30"
                        />

                        <h3 className="mt-3 text-sm font-semibold text-black">
                            No passengers found
                        </h3>

                        <p className="mt-1 text-sm text-black/50">
                            Try searching with a different name, email or phone number.
                        </p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Passenger;
