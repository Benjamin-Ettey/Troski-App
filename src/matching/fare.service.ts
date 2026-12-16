/*
 * THE PRICE CALCULATOR — works out how much a trip costs.
 *
 * In plain words: given where you start, where you're going, and how far it is,
 * this file figures out the fare and splits it into the driver's share and
 * Troski's share. It's just the maths behind the price tag.
 */

export const calculateRouteFare = ({
  pickupZone,
  dropoffZone,
  distanceInKm,
  zonesConfig,
  seats,
}: {
  pickupZone: string;
  dropoffZone: string;
  distanceInKm: number;
  zonesConfig: any;
  seats: number;
}) => {
  const routeKey = `${pickupZone}-${dropoffZone}`;
  const reverseRouteKey = `${dropoffZone}-${pickupZone}`;

  const zone = zonesConfig[pickupZone] || zonesConfig.REGIONAL_RURAL;

  // Known route -> flat rate. Else fall back to zone base fare.
  const basePrice =
    (zonesConfig.routes && zonesConfig.routes[routeKey]) ||
    (zonesConfig.routes && zonesConfig.routes[reverseRouteKey]) ||
    zone.baseFare;

  const perKmRate = zone.perKm || 0.85; // default per km is 0.85 GHS if zone doesn't specify
  let fare = basePrice + distanceInKm * perKmRate;

  // Distance surcharges
  if (distanceInKm > 20) fare += 2;
  else if (distanceInKm > 12) fare += 1;

  // Minimum fare floor
  const minFare = zone.minFare || 2.5; // default min is 2.5 GHS if zone doesn't specify
  if (fare < minFare) fare = minFare;

  // Platform fee on top
  const platformFee = 0.3;
  let totalFare = fare + platformFee;

  // Round to nearest 0.5
  totalFare = (Math.round(totalFare * 2) / 2) * seats;

  // Commission split
  const commissionRate = 0.1;

  const initPaymentToEscrow = totalFare - totalFare * 0.0195;

  const finalFareAfterTroskiDeduction =
    initPaymentToEscrow - initPaymentToEscrow * 0.1;

  const driverPay =
    finalFareAfterTroskiDeduction - finalFareAfterTroskiDeduction * 0.0195;

  const troskiProfit = initPaymentToEscrow * commissionRate;

  const paystackCharges = totalFare - (driverPay + troskiProfit);

  return {
    distanceInKm: parseFloat(distanceInKm.toFixed(2)),
    finalFare: totalFare,
    driverPay: parseFloat(driverPay.toFixed(2)),
    troskiProfit: parseFloat(troskiProfit.toFixed(2)),

    breakdown: {
      platformFee,
      paystackCharges: parseFloat(paystackCharges.toFixed(2)),
    },
  };
};
