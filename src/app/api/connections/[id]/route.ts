import { NextResponse, NextRequest } from 'next/server';
import { createClient } from 'db-vendo-client';
import { profile as dbProfile } from 'db-vendo-client/p/db/index.js';
import {HafasClient, Leg, Journey} from 'hafas-client';


const calculateDuration = (departure: string, arrival: string): number => {
    const depDate = new Date(departure);
    const arrDate = new Date(arrival);
    return Math.round((arrDate.getTime() - depDate.getTime()) / (1000 * 60));
};

const getStopoverPricesForLeg = async (leg: Leg, client: HafasClient, originDepartureDateTime: Date) => {
    if (!leg.tripId || !leg.origin?.id || !leg.destination?.id) return [];

    const legOriginId = leg.origin.id;
    const legDestinationId = leg.destination.id;
    const relevantStopovers = leg.stopovers?.slice(1, -1) || [];

    if (relevantStopovers.length === 0) {
        return [];
    }

    const stopoverPrices = await Promise.allSettled(
        relevantStopovers.map(async (stopover) => {
            const stopId = stopover.stop?.id;
            if (!stopId) {
                return { stopoverId: null, priceFromOrigin: null, priceToDestination: null };
            }

            try {
                const [priceFromLegOriginJourney, priceToLegDestinationJourney] = await Promise.all([
                    client.journeys(legOriginId, stopId, { departure: originDepartureDateTime, results: 1 }),
                    client.journeys(stopId, legDestinationId, { departure: new Date(stopover.departure || stopover.arrival || ""), results: 1 })
                ]);

                let fromOriginJourney = priceFromLegOriginJourney?.journeys?.[0];
                let toDestinationJourney = priceToLegDestinationJourney?.journeys?.[0];

                if (client.refreshJourney) {
                    const [fromOriginRefresh, toDestinationRefresh] = await Promise.all([
                        fromOriginJourney?.refreshToken ? client.refreshJourney(fromOriginJourney.refreshToken, { tickets: true }) : Promise.resolve(undefined),
                        toDestinationJourney?.refreshToken ? client.refreshJourney(toDestinationJourney.refreshToken, { tickets: true }) : Promise.resolve(undefined)
                    ]);
                    fromOriginJourney = fromOriginRefresh?.journey || fromOriginJourney;
                    toDestinationJourney = toDestinationRefresh?.journey || toDestinationJourney;
                }

                return {
                    stopoverId: stopId,
                    priceFromOrigin: fromOriginJourney?.price ? { amount: parseFloat(fromOriginJourney.price.amount.toString()), currency: fromOriginJourney.price.currency } : null,
                    priceToDestination: toDestinationJourney?.price ? { amount: parseFloat(toDestinationJourney.price.amount.toString()), currency: toDestinationJourney.price.currency } : null
                };
            } catch (error) {
                console.warn(`Failed to get price for stopover ${stopover.stop?.name}:`, error);
                return { stopoverId: stopId, priceFromOrigin: null, priceToDestination: null };
            }
        })
    );

    return relevantStopovers.map((stopover, index) => {
        const priceResult = stopoverPrices[index];
        const prices = priceResult.status === 'fulfilled' ? priceResult.value : { priceFromOrigin: null, priceToDestination: null };
        return { ...stopover, ...prices };
    });
};

const formatJourney = (journey: Journey) => {
    const firstLeg = journey.legs[0];
    const lastLeg = journey.legs[journey.legs.length - 1];

    if (!firstLeg?.departure || !lastLeg?.arrival) {
        throw new Error('Journey is missing first or last leg details.');
    }

    return {
        id: journey.refreshToken || `${firstLeg.departure}-${lastLeg.arrival}`,
        departure: firstLeg.departure,
        arrival: lastLeg.arrival,
        departurePlatform: firstLeg.departurePlatform,
        arrivalPlatform: lastLeg.arrivalPlatform,
        duration: calculateDuration(firstLeg.departure, lastLeg.arrival),
        transfers: journey.legs.length - 1,
        trains: journey.legs.map((leg) => leg.line?.name).filter(Boolean),
        price: journey.price ? { amount: parseFloat(journey.price.amount.toString()), currency: journey.price.currency } : null,
        legs: journey.legs.map((leg) => ({
            departure: leg.departure,
            arrival: leg.arrival,
            origin: leg.origin,
            destination: leg.destination,
            departurePlatform: leg.departurePlatform,
            arrivalPlatform: leg.arrivalPlatform,
            line: leg.line,
            duration: calculateDuration(leg.departure || "", leg.arrival || ""),
            stopovers: leg.stopovers || []
        }))
    };
};

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
    // id contains the journey.refreshToken
    const { id } = await params;
    if (!id) {
        return NextResponse.json({ message: 'Missing required parameters: start, end, time' }, { status: 400 });
    }

    const client = createClient(dbProfile, 'db-nextjs-app-v1') as HafasClient;

    try {
        if (!client.refreshJourney) {
            return NextResponse.json({ message: 'db-vendo-client client does not support refreshJourney' }, { status: 501 });
        }

        const refreshJourneyResponse = await client.refreshJourney(id, {
            stopovers: true,
            remarks: false,
            tickets: true,
            polylines: false,
        });
        const journey = refreshJourneyResponse?.journey;

        if (!journey?.legs?.length || !journey.legs[0]?.departure) {
            return NextResponse.json({ message: 'Journey not found' }, { status: 404 });
        }

        const originDepartureDateTime = new Date(journey.legs[0].departure);

        await Promise.all(journey.legs.map(async (leg) => {
            leg.stopovers = await getStopoverPricesForLeg(leg, client, originDepartureDateTime);
        }));

        const detailedJourney = formatJourney(journey)
        return NextResponse.json(detailedJourney);
    } catch (error) {
        console.error('DB API Error:', error);
        return NextResponse.json({ message: 'An internal error occurred' }, { status: 500 });
    }
}