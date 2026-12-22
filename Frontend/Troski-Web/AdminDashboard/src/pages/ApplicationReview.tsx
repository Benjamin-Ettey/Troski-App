import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { useNavigate, useParams } from "react-router-dom";

import {
    ArrowLeft,
    UserRound,
    Phone,
    CreditCard,
    Car,
    FileText,
    MapPin,
    CheckCircle2,
    XCircle,
    Image as ImageIcon,
    Building2,
    ShieldCheck,
    X,
} from "lucide-react";

import {
    getApplications,
    updateApplicationStatus,
} from "../data/applications";

import type {
    DriverApplication,
    ApplicationStatus,
} from "../data/applications";

// STATUS STYLES
const statusStyles: Record<ApplicationStatus, string> = {
    Pending: "bg-yellow-50 text-yellow-700",
    "Under Review": "bg-blue-50 text-blue-700",
    Approved: "bg-green-50 text-green-700",
    Rejected: "bg-red-50 text-red-700",
};

// SECTION COMPONENT
const Section = ({
                     title,
                     icon,
                     children,
                 }: {
    title: string;
    icon: ReactNode;
    children: ReactNode;
}) => (
    <section className="rounded-xl border border-black/10 bg-white p-6">
        <div className="mb-6 flex items-center gap-3 border-b border-black/10 pb-4">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-black/5 text-black">
                {icon}
            </div>

            <h2 className="text-lg font-semibold text-black">{title}</h2>
        </div>

        {children}
    </section>
);

// DETAIL COMPONENT
const Detail = ({
                    label,
                    value,
                }: {
    label: string;
    value?: string | null;
}) => (
    <div className="min-w-0">
        <p className="mb-1.5 text-sm text-black/50">{label}</p>

        <p className="break-words font-medium text-black">
            {value || "Not provided"}
        </p>
    </div>
);

const ApplicationReview = () => {
    const navigate = useNavigate();
    const { applicationId } = useParams();

    const [applications, setApplications] = useState<DriverApplication[]>(
        () => getApplications()
    );

    const [selectedImage, setSelectedImage] = useState<{
        src: string;
        title: string;
    } | null>(null);

    const [actionLoading, setActionLoading] = useState(false);

    // GET THE SELECTED DRIVER
    const driver = applications.find(
        (application) => application.id === applicationId
    );

    // REFRESH APPLICATIONS WHEN STORAGE CHANGES
    useEffect(() => {
        const refreshApplications = () => {
            setApplications(getApplications());
        };

        window.addEventListener("storage", refreshApplications);

        return () => {
            window.removeEventListener("storage", refreshApplications);
        };
    }, []);

    // CLOSE IMAGE PREVIEW WITH ESCAPE
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setSelectedImage(null);
            }
        };

        window.addEventListener("keydown", handleKeyDown);

        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, []);

    // FORMAT DATES
    const formatDate = (date?: string | null) => {
        if (!date) return "Not provided";

        const parsedDate = new Date(date);

        if (Number.isNaN(parsedDate.getTime())) {
            return date;
        }

        return parsedDate.toLocaleDateString("en-GB", {
            day: "2-digit",
            month: "long",
            year: "numeric",
        });
    };

    // CHANGE APPLICATION STATUS
    const handleStatusChange = (newStatus: ApplicationStatus) => {
        if (!driver || actionLoading) return;

        const action = newStatus === "Approved" ? "approve" : "reject";

        const confirmed = window.confirm(
            `Are you sure you want to ${action} ${driver.driverfullname}'s application?`
        );

        if (!confirmed) return;

        setActionLoading(true);

        try {
            const updatedApplications = updateApplicationStatus(
                driver.id,
                newStatus
            );

            setApplications(updatedApplications);
        } catch (error) {
            console.error("Could not update application status:", error);
            window.alert("Something went wrong. Please try again.");
        } finally {
            setActionLoading(false);
        }
    };

    // DOCUMENT PREVIEW COMPONENT
    const DocumentPreview = ({
                                 title,
                                 image,
                             }: {
        title: string;
        image?: string | null;
    }) => (
        <div>
            <p className="mb-3 text-sm font-medium text-black">{title}</p>

            <div
                onClick={() => {
                    if (image) {
                        setSelectedImage({ src: image, title });
                    }
                }}
                className={`flex min-h-52 items-center justify-center overflow-hidden rounded-xl border border-dashed border-black/20 bg-gray-50 ${
                    image
                        ? "cursor-zoom-in transition hover:border-black/50 hover:bg-gray-100"
                        : ""
                }`}
            >
                {image ? (
                    <img
                        src={image}
                        alt={title}
                        className="h-52 w-full object-contain"
                    />
                ) : (
                    <div className="text-center text-black/50">
                        <ImageIcon size={32} className="mx-auto mb-2" />
                        <p className="text-sm">No document uploaded</p>
                    </div>
                )}
            </div>

            {image && (
                <p className="mt-2 text-xs text-black/50">
                    Click image to view full size
                </p>
            )}
        </div>
    );

    // APPLICATION NOT FOUND
    if (!driver) {
        return (
            <div className="flex min-h-[60vh] flex-col items-center justify-center text-center">
                <FileText size={42} className="mb-4 text-black/50" />

                <h2 className="text-xl font-semibold text-black">
                    Application not found
                </h2>

                <p className="mt-2 text-sm text-black/50">
                    This application may have been removed or the ID is invalid.
                </p>

                <button
                    onClick={() => navigate("/applications")}
                    className="mt-5 rounded-lg bg-black px-5 py-3 text-sm font-semibold text-white"
                >
                    Back to Applications
                </button>
            </div>
        );
    }

    return (
        <div className="space-y-6 pb-10">
            {/* PAGE HEADER */}
            <div>
                <button
                    onClick={() => navigate("/applications")}
                    className="mb-4 flex items-center gap-2 text-sm font-medium text-black/50 transition hover:text-black"
                >
                    <ArrowLeft size={17} />
                    Back to Applications
                </button>

                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-black">
                            Application Review
                        </h1>

                        <p className="mt-1 text-sm text-black/50">
                            Review the driver's submitted information and verification
                            documents.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
            <span
                className={`rounded-lg px-4 py-2 text-sm font-semibold ${statusStyles[driver.status]}`}
            >
              {driver.status === "Pending"
                  ? "Pending Review"
                  : driver.status}
            </span>

                        <span className="rounded-lg bg-gray-100 px-4 py-2 text-sm font-medium text-black/50">
              {driver.id}
            </span>
                    </div>
                </div>
            </div>

            {/* DRIVER PROFILE */}
            <div className="rounded-xl border border-black/10 bg-white p-6">
                <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
                    <div
                        className={`flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-100 ${
                            driver.driverimage ? "cursor-zoom-in" : ""
                        }`}
                        onClick={() => {
                            if (driver.driverimage) {
                                setSelectedImage({
                                    src: driver.driverimage,
                                    title: "Driver Profile Photo",
                                });
                            }
                        }}
                    >
                        {driver.driverimage ? (
                            <img
                                src={driver.driverimage}
                                alt={driver.driverfullname}
                                className="h-full w-full object-cover"
                            />
                        ) : (
                            <UserRound size={35} className="text-black/50" />
                        )}
                    </div>

                    <div className="min-w-0 flex-1">
                        <h2 className="text-xl font-bold text-black">
                            {driver.driverfullname}
                        </h2>

                        <p className="mt-1 text-sm text-black/50">
                            Application ID: {driver.id}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-sm text-black/50">
              <span className="flex items-center gap-2">
                <Phone size={15} />
                  {driver.drivernumber}
              </span>

                            <span className="flex items-center gap-2">
                <MapPin size={15} />
                                {driver.city}
              </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* PERSONAL INFORMATION */}
            <Section title="Personal Information" icon={<UserRound size={20} />}>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Full Name" value={driver.driverfullname} />
                    <Detail label="Phone Number" value={driver.drivernumber} />
                    <Detail label="Email Address" value={driver.driveremail} />
                    <Detail label="City" value={driver.city} />
                    <Detail label="Ghana Card Number" value={driver.ghanacardnumber} />
                    <Detail
                        label="Driver's Licence ID"
                        value={driver.driverlicenseid}
                    />
                    <Detail
                        label="Licence Expiry Date"
                        value={formatDate(driver.licenseexpirydate)}
                    />
                </div>
            </Section>

            {/* IDENTITY DOCUMENTS */}
            <Section title="Identity Documents" icon={<CreditCard size={20} />}>
                <div className="grid gap-6 md:grid-cols-2">
                    <DocumentPreview
                        title="Ghana Card Photo"
                        image={driver.ghanacardphoto}
                    />

                    <DocumentPreview
                        title="Driver's Licence Photo"
                        image={driver.driverlicensephoto}
                    />
                </div>
            </Section>

            {/* VEHICLE INFORMATION */}
            <Section title="Vehicle Information" icon={<Car size={20} />}>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail label="Vehicle Type" value={driver.vehicletype} />

                    <Detail
                        label="Registration Number"
                        value={driver.vehiclenumberplate}
                    />

                    <Detail label="Vehicle Colour" value={driver.vehiclecolor} />

                    <Detail
                        label="Passenger Capacity"
                        value={driver.vehiclecapacity}
                    />

                    <Detail
                        label="Roadworthiness Expiry"
                        value={formatDate(driver.dvlaroadworthyexpirydate)}
                    />
                </div>

                <div className="mt-8">
                    <DocumentPreview
                        title="Vehicle Photo"
                        image={driver.vehiclephoto}
                    />
                </div>
            </Section>

            {/* UPDATED VEHICLE INFORMATION */}
            {(driver.newvehiclenumberplate ||
                driver.newvehiclephoto ||
                driver.newvehiclecolor ||
                driver.newvehiclecapacity) && (
                <Section
                    title="Updated Vehicle Information"
                    icon={<Car size={20} />}
                >
                    <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        <Detail
                            label="New Vehicle Type"
                            value={driver.newvehicletype}
                        />

                        <Detail
                            label="New Registration Number"
                            value={driver.newvehiclenumberplate}
                        />

                        <Detail
                            label="New Vehicle Colour"
                            value={driver.newvehiclecolor}
                        />

                        <Detail
                            label="New Passenger Capacity"
                            value={driver.newvehiclecapacity}
                        />
                    </div>

                    <div className="mt-8">
                        <DocumentPreview
                            title="New Vehicle Photo"
                            image={driver.newvehiclephoto}
                        />
                    </div>
                </Section>
            )}

            {/* VEHICLE DOCUMENTS */}
            <Section title="Vehicle Documents" icon={<ShieldCheck size={20} />}>
                <div className="grid gap-6 md:grid-cols-2">
                    <DocumentPreview
                        title="Insurance Certificate"
                        image={driver.insurancecertificatephoto}
                    />

                    <DocumentPreview
                        title="Vehicle Registration Document"
                        image={driver.vehicleregistrationdocumentphoto}
                    />
                </div>
            </Section>

            {/* PAYMENT INFORMATION */}
            <Section title="Payment Information" icon={<Building2 size={20} />}>
                <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                    <Detail
                        label="Mobile Money Number"
                        value={driver.mobilemoneynumber}
                    />

                    <Detail
                        label="Bank Account Number"
                        value={driver.bankaccountnumber}
                    />

                    <Detail label="Account Name" value={driver.accountname} />
                </div>
            </Section>

            {/* APPLICATION DECISION */}
            <div className="flex flex-col justify-between gap-5 rounded-xl border border-black/10 bg-white p-6 sm:flex-row sm:items-center">
                <div>
                    <h3 className="font-semibold text-black">
                        Application Decision
                    </h3>

                    <p className="mt-1 text-sm text-black/50">
                        You can change this driver's application status at any time.
                    </p>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                    {driver.status !== "Rejected" && (
                        <button
                            onClick={() => handleStatusChange("Rejected")}
                            disabled={actionLoading}
                            className="flex items-center justify-center gap-2 rounded-lg border bg-red-500 border-red-200 px-5 py-2 text-sm font-semibold text-white transition hover:bg-red-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <XCircle size={17} />
                            {driver.status === "Approved"
                                ? "Revoke Approval"
                                : "Reject Application"}
                        </button>
                    )}

                    {driver.status !== "Approved" && (
                        <button
                            onClick={() => handleStatusChange("Approved")}
                            disabled={actionLoading}
                            className="flex items-center justify-center gap-2 rounded-lg bg-green-500 px-5 py-2 text-sm font-semibold text-white transition hover:bg-green-600 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <CheckCircle2 size={17} />
                            Approve Application
                        </button>
                    )}

                    {driver.status === "Approved" && (
                        <span className="flex items-center gap-2 rounded-lg bg-green-50 px-5 py-2 text-sm font-semibold text-green-700">
              <CheckCircle2 size={17} />
              Driver Approved
            </span>
                    )}

                    {driver.status === "Rejected" && (
                        <span className="flex items-center gap-2 rounded-lg bg-red-50 px-5 py-2 text-sm font-semibold text-red-700">
              <XCircle size={17} />
              Application Rejected
            </span>
                    )}
                </div>
            </div>

            {/* FULL-SCREEN IMAGE PREVIEW */}
            {selectedImage && (
                <div
                    className="fixed inset-0 z-[100] flex items-center justify-center bg-black/90 p-4 backdrop-blur-sm"
                    onClick={() => setSelectedImage(null)}
                >
                    <button
                        onClick={() => setSelectedImage(null)}
                        className="absolute right-6 top-6 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-white/10 text-white transition hover:bg-white/20"
                        aria-label="Close image preview"
                    >
                        <X size={24} />
                    </button>

                    <div className="absolute left-6 top-8 text-sm font-medium text-white">
                        {selectedImage.title}
                    </div>

                    <img
                        src={selectedImage.src}
                        alt={selectedImage.title}
                        onClick={(event) => event.stopPropagation()}
                        className="max-h-[85vh] max-w-[95vw] rounded-lg object-contain shadow-2xl"
                    />
                </div>
            )}
        </div>
    );
};

export default ApplicationReview;