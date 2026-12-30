import { calculateRouteFare } from "../../matching/fare.service";
import zonesConfig from "../../data/zonesConfig";

export const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Split money between the driver and Troski, in the same ratio as the fare. */
export const splitEarnings = (
  heldAmount: number,
  pickupZone: string,
  dropoffZone: string,
  distanceInKm: number,
  seats: number,
): { driverShare: number; platformShare: number } => {
  const fare = calculateRouteFare({
    pickupZone,
    dropoffZone,
    distanceInKm,
    zonesConfig,
    seats,
  });
  const driverRatio =
    fare.finalFare > 0 ? fare.driverPay / fare.finalFare : 0.9;
  const driverShare = round2(heldAmount * driverRatio);
  const platformShare = round2(heldAmount - driverShare);
  return { driverShare, platformShare };
};
