'use client';

import { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';

interface DetailedConnection {
    id: string;
    departure: string;
    arrival: string;
    departurePlatform?: string;
    arrivalPlatform?: string;
    duration: number;
    transfers: number;
    trains: string[];
    price?: { amount: number; currency: string } | null;
    legs: Array<{
        departure: string;
        arrival: string;
        origin: { name: string };
        destination: { name: string };
        departurePlatform?: string;
        arrivalPlatform?: string;
        line?: { name: string };
        duration: number;
        stopovers: Array<{
            stop: { name: string };
            arrival?: string;
            departure?: string;
            platform?: string;
            priceFromOrigin?: {
                amount: number;
                currency: string;
            } | null;
            priceToDestination?: {
                amount: number;
                currency: string;
            } | null;
        }>;
    }>;
}

export default function ConnectionDetail() {
    const params = useParams();
    const searchParams = useSearchParams();
    const [connection, setConnection] = useState<DetailedConnection | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const start = searchParams.get('start');
    const end = searchParams.get('end');
    useEffect(() => {
        const fetchConnection = async () => {
            if (!params.id || !start || !end) {
                setError('Missing required parameters');
                setLoading(false);
                return;
            }

            try {
                const apiParams = new URLSearchParams({
                    start: start,
                    end: end,
                });

                const response = await fetch(`/api/connections/${params.id}?${apiParams.toString()}`);

                if (!response.ok) {
                    throw new Error('Failed to fetch connection details');
                }

                const data = await response.json();
                setConnection(data);
            } catch (err) {
                setError(err instanceof Error ? err.message : 'An error occurred');
            } finally {
                setLoading(false);
            }
        };

        fetchConnection();
    }, [params.id, start, end]);

    const formatTime = (dateString: string) => {
        return new Date(dateString).toLocaleTimeString('de-DE', {
            hour: '2-digit',
            minute: '2-digit'
        });
    };

    const formatDuration = (minutes: number) => {
        const hours = Math.floor(minutes / 60);
        const mins = minutes % 60;
        return hours > 0 ? `${hours}h ${mins}m` : `${mins}m`;
    };

    if (loading) return <div className="p-4">Loading...</div>;
    if (error) return <div className="p-4 text-red-500">Error: {error}</div>;
    if (!connection) return <div className="p-4">Connection not found</div>;

    return (
        <div className="max-w-4xl mx-auto p-6">
            <Link href={`/?start=${encodeURIComponent(start || '')}&end=${encodeURIComponent(end || '')}&date=${encodeURIComponent(connection.departure.split('T')[0])}&time=${encodeURIComponent(formatTime(connection.departure))}`}
                  className="text-blue-500 hover:underline mb-4 block">
                ← Back to results
            </Link>

            <div className="bg-white rounded-lg shadow-md p-6 mb-6">
                <h1 className="text-2xl font-bold mb-4">Journey Details: {connection.legs[0]?.origin.name} → {connection.legs[connection.legs.length - 1]?.destination.name}</h1>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
                    <div>
                        <p className="text-sm text-gray-600">Departure</p>
                        <p className="font-semibold">{formatTime(connection.departure)}</p>
                        <p className="text-sm text-gray-600">{new Date(connection.departure).toLocaleDateString('de-DE')}</p>
                        {connection.departurePlatform && (
                            <p className="text-sm text-gray-600">Platform {connection.departurePlatform}</p>
                        )}
                    </div>

                    <div>
                        <p className="text-sm text-gray-600">Arrival</p>
                        <p className="font-semibold">{formatTime(connection.arrival)}</p>
                        <p className="text-sm text-gray-600">{new Date(connection.arrival).toLocaleDateString('de-DE')}</p>
                        {connection.arrivalPlatform && (
                            <p className="text-sm text-gray-600">Platform {connection.arrivalPlatform}</p>
                        )}
                    </div>

                    <div>
                        <p className="text-sm text-gray-600">Duration</p>
                        <p className="font-semibold">{formatDuration(connection.duration)}</p>
                    </div>

                    <div>
                        <p className="text-sm text-gray-600">Transfers</p>
                        <p className="font-semibold">{connection.transfers}</p>
                    </div>
                </div>

                {connection.price && (
                    <div className="mb-4">
                        <p className="text-sm text-black-600">Price</p>
                        <p className="font-semibold">{connection.price.amount.toFixed(2)} {connection.price.currency}</p>
                    </div>
                )}
            </div>

            <div className="space-y-6">
                {connection.legs.map((leg, index) => (
                    <div key={index} className="bg-white rounded-lg shadow-md p-6">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-lg font-semibold">{leg.line?.name || 'Transport'}</h2>
                            <span className="text-sm text-gray-600">{formatDuration(leg.duration)}</span>
                        </div>

                        <div className="flex justify-between items-center mb-4">
                            <div>
                                <p className="font-medium">{leg.origin.name}</p>
                                <p className="text-sm text-gray-600">{formatTime(leg.departure)}</p>
                                {leg.departurePlatform && (
                                    <p className="text-xs text-gray-500">Platform {leg.departurePlatform}</p>
                                )}
                            </div>

                            <div className="text-right">
                                <p className="font-medium">{leg.destination.name}</p>
                                <p className="text-sm text-gray-600">{formatTime(leg.arrival)}</p>
                                {leg.arrivalPlatform && (
                                    <p className="text-xs text-gray-500">Platform {leg.arrivalPlatform}</p>
                                )}
                            </div>
                        </div>

                        <div className="mt-4">
                            <h3 className="font-medium mb-2">Train Stops Along This Route</h3>
                            {leg.stopovers && leg.stopovers.length > 0 ? (
                                <div className="bg-gray-50 p-3 rounded-md">
                                    <div className="space-y-2">
                                        {leg.stopovers.map((stopover, stopIndex) => {
                                            // Calculate price differences if both prices and connection price are available
                                            const originalPrice = connection.price?.amount;
                                            const fromOriginPrice = stopover.priceFromOrigin?.amount;
                                            const toDestinationPrice = stopover.priceToDestination?.amount;

                                            let splitJourneyTotal = null;
                                            let priceDifference = null;

                                            if (fromOriginPrice && toDestinationPrice) {
                                                splitJourneyTotal = fromOriginPrice + toDestinationPrice;
                                                if (originalPrice) {
                                                    priceDifference = splitJourneyTotal - originalPrice;
                                                }
                                            }

                                            return (
                                                <div key={stopIndex} className="flex justify-between items-center text-sm border-b border-gray-200 pb-2 last:border-b-0">
                                                    <span className="font-medium text-gray-800">{stopover.stop.name}</span>
                                                    <div className="flex flex-col gap-1 text-right">
                                                        <div className="flex gap-3 text-gray-600">
                                                            {stopover.arrival && <span>Arr: {formatTime(stopover.arrival)}</span>}
                                                            {stopover.departure && <span>Dep: {formatTime(stopover.departure)}</span>}
                                                            {stopover.platform && <span className="text-xs bg-gray-200 px-1 rounded">Pl. {stopover.platform}</span>}
                                                        </div>
                                                        <div className="flex flex-col gap-1 text-xs">
                                                            {stopover.priceFromOrigin && (
                                                                <span className="text-green-600">From Origin: {stopover.priceFromOrigin.amount.toFixed(2)}
                                                                    {stopover.priceFromOrigin.currency}</span>
                                                            )}
                                                            {stopover.priceToDestination && (
                                                                <span className="text-blue-600">To Destination: {stopover.priceToDestination.amount.toFixed(2)}
                                                                    {stopover.priceToDestination.currency}</span>
                                                            )}
                                                            {splitJourneyTotal && (
                                                                <span className="text-purple-600 font-medium">Split Total: {splitJourneyTotal.toFixed(2)}
                                                                    {stopover.priceFromOrigin?.currency}</span>
                                                            )}
                                                            {priceDifference !== null && (
                                                                <span className={`font-medium ${priceDifference > 0 ? 'text-red-600' : 'text-green-700'}`}>
                                                                    {priceDifference > 0 ? '+' : ''}{priceDifference.toFixed(2)} {connection.price?.currency}
                                                                    {priceDifference > 0 ? ' more expensive' : ' cheaper'}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            ) : (
                                <div className="bg-gray-50 p-3 rounded-md">
                                    <div className="text-sm text-gray-600 italic">
                                        This train travels directly from {leg.origin.name} to {leg.destination.name} without intermediate stops.
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}