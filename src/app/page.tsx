'use client';

import { useState, useEffect } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';

interface Connection {
    id: string;
    departure: string;
    arrival: string;
    departurePlatform?: string;
    arrivalPlatform?: string;
    duration: number;
    transfers: number;
    trains: string[];
    price?: { amount: number; currency: string } | null;
}

export default function HomePage() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [connections, setConnections] = useState<Connection[]>([]);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Form state
    const [startStation, setStartStation] = useState(searchParams.get('start') || 'Düsseldorf Hbf');
    const [endStation, setEndStation] = useState(searchParams.get('end') || 'Hamburg Hbf');
    const [departureDate, setDepartureDate] = useState(searchParams.get('date') || new Date().toISOString().split('T')[0]);
    const [departureTime, setDepartureTime] = useState(searchParams.get('time') || '08:00');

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

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!startStation || !endStation || !departureDate || !departureTime) return;

        setLoading(true);
        setError(null);

        try {
            const params = new URLSearchParams({
                start: startStation,
                end: endStation,
                date: departureDate,
                time: departureTime
            });

            // Update URL with search parameters
            router.push(`/?${params.toString()}`);

            const response = await fetch(`/api/connections?${params.toString()}`);

            if (!response.ok) {
                throw new Error('Failed to fetch connections');
            }

            const data = await response.json();
            setConnections(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'An error occurred');
            setConnections([]);
        } finally {
            setLoading(false);
        }
    };

    // Load connections if URL has parameters on initial load
    useEffect(() => {
        const start = searchParams.get('start');
        const end = searchParams.get('end');
        const date = searchParams.get('date');
        const time = searchParams.get('time');

        if (start && end && time && connections.length === 0) {
            setStartStation(start);
            setEndStation(end);
            setDepartureDate(date);
            setDepartureTime(time);

            // Trigger search
            const searchForm = { preventDefault: () => {} };
            handleSearch(searchForm as React.FormEvent);
        }
    }, [searchParams]);

    const getDetailPageUrl = (connection: Connection) => {
        const params = new URLSearchParams({
            start: startStation,
            end: endStation,
        });
        return `/connections/${connection.id}?${params.toString()}`;
    };

    return (
        <div className="max-w-4xl mx-auto p-6">
            <h1 className="text-3xl font-bold mb-8">DB Train Connections</h1>

            {/* Search Form */}
            <form onSubmit={handleSearch} className="bg-white rounded-lg shadow-md p-6 mb-8">
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
                    <div>
                        <label htmlFor="start" className="block text-sm font-medium text-gray-700 mb-2">
                            From
                        </label>
                        <input
                            type="text"
                            id="start"
                            value={startStation}
                            onChange={(e) => setStartStation(e.target.value)}
                            placeholder="e.g., Berlin Hbf"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>

                    <div>
                        <label htmlFor="end" className="block text-sm font-medium text-gray-700 mb-2">
                            To
                        </label>
                        <input
                            type="text"
                            id="end"
                            value={endStation}
                            onChange={(e) => setEndStation(e.target.value)}
                            placeholder="e.g., Hamburg Hbf"
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>

                    <div>
                        <label htmlFor="date" className="block text-sm font-medium text-gray-700 mb-2">
                            Departure Date
                        </label>
                        <input
                            type="date"
                            id="date"
                            value={departureDate}
                            onChange={(e) => setDepartureDate(e.target.value)}
                            min={new Date().toISOString().split('T')[0]}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>

                    <div>
                        <label htmlFor="time" className="block text-sm font-medium text-gray-700 mb-2">
                            Departure Time
                        </label>
                        <input
                            type="time"
                            id="time"
                            value={departureTime}
                            onChange={(e) => setDepartureTime(e.target.value)}
                            className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
                            required
                        />
                    </div>
                </div>

                <button
                    type="submit"
                    disabled={loading}
                    className="w-full bg-blue-500 text-white py-2 px-4 rounded-md hover:bg-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                    {loading ? 'Searching...' : 'Search Connections'}
                </button>
            </form>

            {/* Error Message */}
            {error && (
                <div className="bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-md mb-6">
                    {error}
                </div>
            )}

            {/* Results */}
            {connections.length > 0 && (
                <div className="space-y-4">
                    <h2 className="text-xl font-semibold mb-4">Available Connections</h2>
                    {connections.map((connection) => (
                        <Link
                            key={connection.id}
                            href={getDetailPageUrl(connection)}
                            className="block bg-white rounded-lg shadow-md hover:shadow-lg transition-shadow duration-200 cursor-pointer"
                        >
                            <div className="p-6">
                                <div className="flex justify-between items-start mb-4">
                                    <div className="flex-1">
                                        <div className="flex items-center gap-4 mb-2">
                                            <div>
                                                <p className="text-lg font-semibold">{formatTime(connection.departure)}</p>
                                                {connection.departurePlatform && (
                                                    <p className="text-sm text-gray-600">Platform {connection.departurePlatform}</p>
                                                )}
                                            </div>

                                            <div className="flex-1 text-center">
                                                <div className="flex items-center justify-center">
                                                    <div className="h-px bg-gray-300 flex-1"></div>
                                                    <span className="px-2 text-sm text-gray-600">{formatDuration(connection.duration)}</span>
                                                    <div className="h-px bg-gray-300 flex-1"></div>
                                                </div>
                                                {connection.transfers > 0 && (
                                                    <p className="text-xs text-gray-500 mt-1">{connection.transfers} transfer{connection.transfers > 1 ? 's' : ''}</p>
                                                )}
                                            </div>

                                            <div className="text-right">
                                                <p className="text-lg font-semibold">{formatTime(connection.arrival)}</p>
                                                {connection.arrivalPlatform && (
                                                    <p className="text-sm text-gray-600">Platform {connection.arrivalPlatform}</p>
                                                )}
                                            </div>
                                        </div>

                                        <div className="flex items-center justify-between">
                                            <div>
                                                {connection.trains.length > 0 && (
                                                    <p className="text-sm text-gray-600">
                                                        {connection.trains.join(' → ')}
                                                    </p>
                                                )}
                                            </div>

                                            {connection.price && (
                                                <div className="text-right">
                                                    <p className="text-lg font-semibold text-green-600">
                                                        {connection.price.amount.toFixed(2)} {connection.price.currency}
                                                    </p>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="text-right">
                                    <span className="text-blue-500 text-sm">View details →</span>
                                </div>
                            </div>
                        </Link>
                    ))}
                </div>
            )}

            {!loading && connections.length === 0 && startStation && endStation && departureTime && (
                <div className="text-center py-8 text-gray-600">
                    No connections found for your search criteria.
                </div>
            )}
        </div>
    );
}