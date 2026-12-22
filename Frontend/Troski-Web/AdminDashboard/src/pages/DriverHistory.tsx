
import RideHistory, { type RideRecord } from "../components/RideHistory";

const driverRides: RideRecord[] = [
    {
        id: "TRP-1024",
        personName: "Daniel Owusu",
        personPhone: "020 555 1234",
        otherPartyName: "Kwame Mensah",
        otherPartyPhone: "024 123 4567",
        vehicle: "Toyota Corolla",
        plateNumber: "GR 1234-26",
        pickup: "East Legon, Accra",
        destination: "Airport Residential, Accra",
        date: "22 Dec 2026",
        time: "09:30 AM",
        fare: 85,
        paymentMethod: "Mobile Money",
        status: "Completed",
    },
    {
        id: "TRP-1023",
        personName: "Michael Asare",
        personPhone: "024 888 1122",
        otherPartyName: "Akosua Boateng",
        otherPartyPhone: "055 222 3344",
        vehicle: "Hyundai Elantra",
        plateNumber: "GR 5678-26",
        pickup: "Madina, Accra",
        destination: "University of Ghana, Legon",
        date: "21 Dec 2026",
        time: "02:15 PM",
        fare: 45,
        paymentMethod: "Cash",
        status: "Cancelled",
    },
    {
        id: "TRP-1022",
        personName: "Yaw Appiah",
        personPhone: "050 333 2211",
        otherPartyName: "Abena Ofori",
        otherPartyPhone: "027 444 5566",
        vehicle: "Toyota Yaris",
        plateNumber: "GR 9876-26",
        pickup: "Osu, Accra",
        destination: "Spintex, Accra",
        date: "21 Dec 2026",
        time: "11:00 AM",
        fare: 65,
        paymentMethod: "Mobile Money",
        status: "Ongoing",
    },
];

const DriverHistory = () => {
    return (
        <RideHistory
            title="Driver History"
            description="View and monitor ride activity across all drivers on Troski."
            personLabel="Driver"
            otherPartyLabel="Passenger"
            records={driverRides}
        />
    );
};

export default DriverHistory;
