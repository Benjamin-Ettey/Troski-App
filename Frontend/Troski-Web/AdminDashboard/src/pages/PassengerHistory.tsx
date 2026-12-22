
import RideHistory, { type RideRecord } from "../components/RideHistory";

const passengerRides: RideRecord[] = [
    {
        id: "TRP-1024",
        personName: "Kwame Mensah",
        personPhone: "024 123 4567",
        otherPartyName: "Daniel Owusu",
        otherPartyPhone: "020 555 1234",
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
        personName: "Akosua Boateng",
        personPhone: "055 222 3344",
        otherPartyName: "Michael Asare",
        otherPartyPhone: "024 888 1122",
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
        personName: "Abena Ofori",
        personPhone: "027 444 5566",
        otherPartyName: "Yaw Appiah",
        otherPartyPhone: "050 333 2211",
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

const PassengerHistory = () => {
    return (
        <RideHistory
            title="Passenger History"
            description="View and monitor ride activity across all passengers on Troski."
            personLabel="Passenger"
            otherPartyLabel="Driver"
            records={passengerRides}
        />
    );
};

export default PassengerHistory;
