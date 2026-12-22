
export type ApplicationStatus =
    | "Pending"
    | "Under Review"
    | "Approved"
    | "Rejected";

export interface DriverApplication {
    id: string;
    driverfullname: string;
    drivernumber: string;
    driverpin: string;
    drivertemppin: string;
    driveremail: string;
    driverlicenseid: string;
    ghanacardnumber: string;
    ghanacardphoto: string;
    driverlicensephoto: string;
    driverimage: string;
    licenseexpirydate: string;
    vehicletype: string;
    vehiclenumberplate: string;
    vehiclecolor: string;
    vehiclecapacity: string;
    vehiclephoto: string;
    newvehicletype: string;
    newvehiclenumberplate: string;
    newvehiclecolor: string;
    newvehiclecapacity: string;
    newvehiclephoto: string;
    insurancecertificatephoto: string;
    vehicleregistrationdocumentphoto: string;
    dvlaroadworthyexpirydate: string;
    city: string;
    mobilemoneynumber: string;
    bankaccountnumber: string;
    accountname: string;
    dateSubmitted: string;
    status: ApplicationStatus;
}

const STORAGE_KEY = "troski_driver_applications";

// Temporary sample records.
// Replace these with your actual API records when your backend is ready.
const initialApplications: DriverApplication[] = [
    {
        id: "APP-001",
        driverfullname: "Kwame Mensah",
        drivernumber: "0241234567",
        driverpin: "",
        drivertemppin: "",
        driveremail: "kwamemensah@email.com",
        driverlicenseid: "DL-2024-00123",
        ghanacardnumber: "GHA-123456789-0",
        ghanacardphoto: "",
        driverlicensephoto: "",
        driverimage: "",
        licenseexpirydate: "2028-05-20",
        vehicletype: "Car",
        vehiclenumberplate: "GR-1234-24",
        vehiclecolor: "Black",
        vehiclecapacity: "4",
        vehiclephoto: "",
        newvehicletype: "",
        newvehiclenumberplate: "",
        newvehiclecolor: "",
        newvehiclecapacity: "",
        newvehiclephoto: "",
        insurancecertificatephoto: "",
        vehicleregistrationdocumentphoto: "",
        dvlaroadworthyexpirydate: "2027-08-15",
        city: "Accra",
        mobilemoneynumber: "0241234567",
        bankaccountnumber: "********1234",
        accountname: "Kwame Mensah",
        dateSubmitted: "2026-12-20",
        status: "Pending",
    },
    {
        id: "APP-002",
        driverfullname: "Daniel Owusu",
        drivernumber: "0559876543",
        driverpin: "",
        drivertemppin: "",
        driveremail: "danielowusu@email.com",
        driverlicenseid: "DL-2024-00456",
        ghanacardnumber: "GHA-987654321-0",
        ghanacardphoto: "",
        driverlicensephoto: "",
        driverimage: "",
        licenseexpirydate: "2029-03-10",
        vehicletype: "Car",
        vehiclenumberplate: "GW-5678-25",
        vehiclecolor: "White",
        vehiclecapacity: "4",
        vehiclephoto: "",
        newvehicletype: "",
        newvehiclenumberplate: "",
        newvehiclecolor: "",
        newvehiclecapacity: "",
        newvehiclephoto: "",
        insurancecertificatephoto: "",
        vehicleregistrationdocumentphoto: "",
        dvlaroadworthyexpirydate: "2027-11-20",
        city: "Kumasi",
        mobilemoneynumber: "0559876543",
        bankaccountnumber: "********5678",
        accountname: "Daniel Owusu",
        dateSubmitted: "2026-12-21",
        status: "Approved",
    },
    {
        id: "APP-003",
        driverfullname: "Michael Asare",
        drivernumber: "0201234567",
        driverpin: "",
        drivertemppin: "",
        driveremail: "michaelasare@email.com",
        driverlicenseid: "DL-2024-00789",
        ghanacardnumber: "GHA-456789123-0",
        ghanacardphoto: "",
        driverlicensephoto: "",
        driverimage: "",
        licenseexpirydate: "2027-09-15",
        vehicletype: "Car",
        vehiclenumberplate: "AS-7890-24",
        vehiclecolor: "Silver",
        vehiclecapacity: "4",
        vehiclephoto: "",
        newvehicletype: "",
        newvehiclenumberplate: "",
        newvehiclecolor: "",
        newvehiclecapacity: "",
        newvehiclephoto: "",
        insurancecertificatephoto: "",
        vehicleregistrationdocumentphoto: "",
        dvlaroadworthyexpirydate: "2027-05-10",
        city: "Accra",
        mobilemoneynumber: "0201234567",
        bankaccountnumber: "********9012",
        accountname: "Michael Asare",
        dateSubmitted: "2026-12-19",
        status: "Rejected",
    },
];

export const getApplications = (): DriverApplication[] => {
    try {
        const saved = localStorage.getItem(STORAGE_KEY);

        if (saved) {
            return JSON.parse(saved) as DriverApplication[];
        }

        localStorage.setItem(STORAGE_KEY, JSON.stringify(initialApplications));

        return initialApplications;
    } catch (error) {
        console.error("Could not load applications:", error);
        return initialApplications;
    }
};

export const saveApplications = (
    applications: DriverApplication[]
): void => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(applications));
};

export const updateApplicationStatus = (
    applicationId: string,
    status: ApplicationStatus
): DriverApplication[] => {
    const applications = getApplications();

    const updatedApplications = applications.map((application) =>
        application.id === applicationId
            ? { ...application, status }
            : application
    );

    saveApplications(updatedApplications);

    return updatedApplications;
};
