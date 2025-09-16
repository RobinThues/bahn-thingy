import { NextResponse, NextRequest } from 'next/server';
import { HafasClient } from 'hafas-client';
import { createClient } from 'db-vendo-client';
import { profile as dbProfile } from 'db-vendo-client/p/db/index.js';

// Helper function to calculate duration in minutes
const calculateDuration = (departure: string, arrival: string): number => {
    const depDate = new Date(departure);
    const arrDate = new Date(arrival);
    return Math.round((arrDate.getTime() - depDate.getTime()) / (1000 * 60));
};

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const startStationName = searchParams.get('start');
    const endStationName = searchParams.get('end');
    const date = searchParams.get('date');
    const time = searchParams.get('time');

    if (!startStationName || !endStationName || !date || !time) {
        return NextResponse.json({ message: 'Missing required parameters: start, end, date, time' }, { status: 400 });
    }

    const [hours, minutes] = time.split(':');
    const departureDateTime = new Date(date);
    departureDateTime.setHours(parseInt(hours, 10), parseInt(minutes, 10), 0, 0);

    const client = createClient(dbProfile, 'db-nextjs-app-v1') as HafasClient;

    try {
        const [fromStationResults, toStationResults] = await Promise.all([
            client.locations(startStationName, { results: 1 }),
            client.locations(endStationName, { results: 1 })
        ]);

        const from = fromStationResults[0];
        const to = toStationResults[0];

        if (!from || !to) {
            const missing = [];
            if (!from) missing.push(startStationName);
            if (!to) missing.push(endStationName);
            return NextResponse.json({ message: `Could not find station(s): ${missing.join(', ')}` }, { status: 404 });
        }

        const journeysResponse = await client.journeys(from.id || "", to.id || "", {
            departure: departureDateTime,
            results: 10,
            stopovers: true,
        });

        const journeys = journeysResponse?.journeys || [];

        if (!journeys) {
            return NextResponse.json([]);
        }

        const connections = journeys
            .map((j) => {
                const firstLeg = j.legs[0];
                const lastLeg = j.legs[j.legs.length - 1];

                return {
                    id: j.refreshToken || `${firstLeg.departure}-${lastLeg.arrival}`,
                    departure: firstLeg.departure,
                    arrival: lastLeg.arrival,
                    departurePlatform: firstLeg.departurePlatform,
                    arrivalPlatform: lastLeg.arrivalPlatform,
                    duration: calculateDuration(firstLeg.departure || "", lastLeg.arrival || ""),
                    transfers: j.legs.length - 1,
                    trains: j.legs.map((leg) => leg.line?.name).filter(Boolean),
                    price: j.price ? { amount: parseFloat(j.price.amount.toString()), currency: j.price.currency } : null,
                };
            });

        return NextResponse.json(connections);

    } catch (error) {
        console.error('DB API Error:', error);
        return NextResponse.json({ message: 'An internal error occurred while fetching data from the DB API.' }, { status: 500 });
    }
}