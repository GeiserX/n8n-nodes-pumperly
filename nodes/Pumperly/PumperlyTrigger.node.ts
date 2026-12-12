import type {
	IPollFunctions,
	INodeType,
	INodeTypeDescription,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes } from 'n8n-workflow';

interface CountryStats {
	code: string;
	name: string;
	stations: number;
	prices: number;
	lastUpdate: string | null;
}

interface StatsResponse {
	totals: { stations: number; prices: number };
	countries: CountryStats[];
}

function isCountryStats(value: unknown): value is CountryStats {
	if (!value || typeof value !== 'object') return false;
	const c = value as Record<string, unknown>;
	return (
		typeof c.code === 'string' &&
		c.code.length > 0 &&
		(c.lastUpdate === null ||
			(typeof c.lastUpdate === 'string' && Number.isFinite(Date.parse(c.lastUpdate))))
	);
}

/** True only when current is strictly later, so an older or repeated snapshot never fires. */
function isNewer(current: string, previous: string): boolean {
	const prev = Date.parse(previous);
	return !Number.isFinite(prev) || Date.parse(current) > prev;
}

function toItem(country: CountryStats, previous: string | undefined): INodeExecutionData {
	return {
		json: {
			country: country.code,
			countryName: country.name,
			stations: country.stations,
			prices: country.prices,
			lastUpdate: country.lastUpdate,
			previousUpdate: previous ?? null,
		},
	};
}

export class PumperlyTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'Pumperly Trigger',
		name: 'pumperlyTrigger',
		icon: 'file:pumperly.svg',
		group: ['trigger'],
		version: 1,
		subtitle: '=Price Data Updated',
		description: 'Triggers when Pumperly price data is updated for a country',
		defaults: {
			name: 'Pumperly Trigger',
		},
		polling: true,
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [
			{
				name: 'pumperlyApi',
				required: true,
			},
		],
		properties: [
			{
				displayName: 'Country Filter',
				name: 'countryFilter',
				type: 'string',
				default: '',
				placeholder: 'ES,DE,FR',
				description:
					'Optional comma-separated country codes to watch (e.g. ES,DE,FR). Leave empty to trigger for any country update.',
			},
		],
	};

	async poll(this: IPollFunctions): Promise<INodeExecutionData[][] | null> {
		const credentials = await this.getCredentials('pumperlyApi');
		const baseUrl = (credentials.url as string).replace(/\/+$/, '');
		const countryFilter = (this.getNodeParameter('countryFilter', '') as string)
			.split(',')
			.map((c) => c.trim().toUpperCase())
			.filter(Boolean);

		const response = await this.helpers.httpRequestWithAuthentication.call(this, 'pumperlyApi', {
			method: 'GET',
			url: `${baseUrl}/api/stats`,
			json: true,
		});

		const countries = (response as Partial<StatsResponse> | undefined)?.countries;
		if (!Array.isArray(countries)) {
			throw new NodeApiError(this.getNode(), { message: 'Invalid response from /api/stats' });
		}
		const badIndex = countries.findIndex((c) => !isCountryStats(c));
		if (badIndex !== -1) {
			throw new NodeApiError(this.getNode(), {
				message: `Invalid country entry at index ${badIndex} in /api/stats`,
			});
		}

		const watched = (c: CountryStats) =>
			countryFilter.length === 0 || countryFilter.includes(c.code);
		const storedData = this.getWorkflowStaticData('node');
		const lastTimestamps = { ...((storedData.lastTimestamps as Record<string, string>) ?? {}) };

		// A manual run ("Fetch Test Event") returns the latest update as sample data
		// and leaves the polling state alone.
		if (this.getMode() === 'manual') {
			const latest = countries
				.filter((c) => watched(c) && c.lastUpdate !== null)
				.sort((a, b) => Date.parse(b.lastUpdate!) - Date.parse(a.lastUpdate!))[0];
			if (!latest) return null;
			return [[toItem(latest, lastTimestamps[latest.code])]];
		}

		// Older versions stored lastTimestamps without the flag; their state counts as seeded,
		// even when it is empty because every country had a null timestamp.
		const seeded = storedData.seeded === true || storedData.lastTimestamps !== undefined;
		const updatedCountries: INodeExecutionData[] = [];

		// Track every country, not only watched ones, so changing the filter later
		// does not replay a country's old update.
		for (const country of countries) {
			const current = country.lastUpdate;
			if (current === null) continue;
			const previous = lastTimestamps[country.code];
			if (previous !== undefined && !isNewer(current, previous)) continue;

			// The first poll only seeds state, so historical data is not replayed.
			if (seeded && watched(country)) {
				updatedCountries.push(toItem(country, previous));
			}
			lastTimestamps[country.code] = current;
		}

		storedData.lastTimestamps = lastTimestamps;
		storedData.seeded = true;

		if (updatedCountries.length === 0) {
			return null;
		}

		return [updatedCountries];
	}
}
