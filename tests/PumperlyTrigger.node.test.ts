import { describe, it, expect, vi } from 'vitest';
import { PumperlyTrigger } from '../nodes/Pumperly/PumperlyTrigger.node';

function createMockContext(
	params: Record<string, any>,
	staticData: Record<string, any>,
	httpResponse: any,
	mode = 'trigger',
) {
	return {
		getMode: () => mode,
		getNodeParameter: (name: string) => params[name] ?? '',
		getWorkflowStaticData: () => staticData,
		getCredentials: vi.fn().mockResolvedValue({ url: 'http://localhost' }),
		getNode: () => ({ name: 'PumperlyTrigger' }),
		helpers: {
			httpRequestWithAuthentication: vi.fn().mockResolvedValue(httpResponse),
		},
	};
}

describe('PumperlyTrigger Node', () => {
	const trigger = new PumperlyTrigger();

	it('has polling: true', () => {
		expect(trigger.description.polling).toBe(true);
	});

	it('has a poll method', () => {
		expect(typeof trigger.poll).toBe('function');
	});

	it('first poll seeds state without emitting (returns null)', async () => {
		const staticData: Record<string, any> = {};
		const httpResponse = {
			totals: { stations: 100, prices: 500 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 250, lastUpdate: '2026-04-01T10:00:00Z' },
				{ code: 'DE', name: 'Germany', stations: 50, prices: 250, lastUpdate: '2026-04-01T09:00:00Z' },
			],
		};

		const ctx = createMockContext({ countryFilter: '' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).toBeNull();
		// State should be seeded with timestamps
		expect(staticData.lastTimestamps).toEqual({
			ES: '2026-04-01T10:00:00Z',
			DE: '2026-04-01T09:00:00Z',
		});
	});

	it('subsequent poll with changed timestamps emits events', async () => {
		const staticData: Record<string, any> = {
			lastTimestamps: {
				ES: '2026-04-01T10:00:00Z',
				DE: '2026-04-01T09:00:00Z',
			},
		};
		const httpResponse = {
			totals: { stations: 100, prices: 500 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 260, lastUpdate: '2026-04-01T11:00:00Z' },
				{ code: 'DE', name: 'Germany', stations: 50, prices: 250, lastUpdate: '2026-04-01T09:00:00Z' },
			],
		};

		const ctx = createMockContext({ countryFilter: '' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).not.toBeNull();
		expect(result).toHaveLength(1);
		expect(result![0]).toHaveLength(1);
		expect(result![0][0].json.country).toBe('ES');
		expect(result![0][0].json.lastUpdate).toBe('2026-04-01T11:00:00Z');
		expect(result![0][0].json.previousUpdate).toBe('2026-04-01T10:00:00Z');
	});

	it('does not emit when no timestamps changed', async () => {
		const staticData: Record<string, any> = {
			lastTimestamps: {
				ES: '2026-04-01T10:00:00Z',
			},
		};
		const httpResponse = {
			totals: { stations: 50, prices: 250 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 250, lastUpdate: '2026-04-01T10:00:00Z' },
			],
		};

		const ctx = createMockContext({ countryFilter: '' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).toBeNull();
	});

	it('throws NodeApiError when response has no countries', async () => {
		const staticData: Record<string, any> = {};
		const httpResponse = { totals: { stations: 0, prices: 0 } };

		const ctx = createMockContext({ countryFilter: '' }, staticData, httpResponse);
		(ctx as any).getNode = () => ({ name: 'PumperlyTrigger' });

		await expect(trigger.poll.call(ctx as any)).rejects.toThrow();
	});

	it('filters by country code when countryFilter is set', async () => {
		const staticData: Record<string, any> = {
			lastTimestamps: {
				ES: '2026-04-01T10:00:00Z',
				DE: '2026-04-01T09:00:00Z',
			},
		};
		const httpResponse = {
			totals: { stations: 100, prices: 500 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 260, lastUpdate: '2026-04-01T11:00:00Z' },
				{ code: 'DE', name: 'Germany', stations: 50, prices: 260, lastUpdate: '2026-04-01T10:00:00Z' },
			],
		};

		const ctx = createMockContext({ countryFilter: 'ES' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).not.toBeNull();
		expect(result![0]).toHaveLength(1);
		expect(result![0][0].json.country).toBe('ES');
	});

	it('skips countries not in filter', async () => {
		const staticData: Record<string, any> = {
			lastTimestamps: {
				ES: '2026-04-01T10:00:00Z',
				DE: '2026-04-01T09:00:00Z',
			},
		};
		const httpResponse = {
			totals: { stations: 100, prices: 500 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 250, lastUpdate: '2026-04-01T10:00:00Z' },
				{ code: 'DE', name: 'Germany', stations: 50, prices: 260, lastUpdate: '2026-04-01T10:00:00Z' },
			],
		};

		const ctx = createMockContext({ countryFilter: 'FR' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).toBeNull();
	});

	it('handles country with null lastUpdate', async () => {
		const staticData: Record<string, any> = {
			lastTimestamps: {
				ES: '2026-04-01T10:00:00Z',
			},
		};
		const httpResponse = {
			totals: { stations: 50, prices: 250 },
			countries: [
				{ code: 'ES', name: 'Spain', stations: 50, prices: 250, lastUpdate: null },
			],
		};

		const ctx = createMockContext({ countryFilter: '' }, staticData, httpResponse);
		const result = await trigger.poll.call(ctx as any);

		expect(result).toBeNull();
	});

	const country = (code: string, lastUpdate: string | null, prices = 250) => ({
		code,
		name: code,
		stations: 50,
		prices,
		lastUpdate,
	});

	it('emits the first real update after an all-null baseline', async () => {
		const staticData: Record<string, any> = {};
		const first = createMockContext({ countryFilter: '' }, staticData, {
			countries: [country('ES', null)],
		});
		expect(await trigger.poll.call(first as any)).toBeNull();
		expect(staticData.seeded).toBe(true);

		const second = createMockContext({ countryFilter: '' }, staticData, {
			countries: [country('ES', '2026-04-01T10:00:00Z')],
		});
		const result = await trigger.poll.call(second as any);
		expect(result![0]).toHaveLength(1);
		expect(result![0][0].json).toMatchObject({
			country: 'ES',
			lastUpdate: '2026-04-01T10:00:00Z',
			previousUpdate: null,
		});
	});

	it('treats an empty lastTimestamps from an older version as seeded', async () => {
		const staticData: Record<string, any> = { lastTimestamps: {} };
		const ctx = createMockContext({ countryFilter: '' }, staticData, {
			countries: [country('ES', '2026-04-01T10:00:00Z')],
		});
		const result = await trigger.poll.call(ctx as any);
		expect(result![0][0].json.country).toBe('ES');
	});

	it('does not emit or go back in time on an older snapshot', async () => {
		const staticData: Record<string, any> = {
			seeded: true,
			lastTimestamps: { ES: '2026-04-01T11:00:00Z' },
		};
		const ctx = createMockContext({ countryFilter: '' }, staticData, {
			countries: [country('ES', '2026-04-01T10:00:00Z')],
		});
		expect(await trigger.poll.call(ctx as any)).toBeNull();
		expect(staticData.lastTimestamps.ES).toBe('2026-04-01T11:00:00Z');
	});

	it('compares instants, not strings', async () => {
		const staticData: Record<string, any> = {
			seeded: true,
			lastTimestamps: { ES: '2026-04-01T10:00:00Z' },
		};
		const ctx = createMockContext({ countryFilter: '' }, staticData, {
			countries: [country('ES', '2026-04-01T10:00:00.000Z')],
		});
		expect(await trigger.poll.call(ctx as any)).toBeNull();
	});

	it('does not replay a country when it is added to the filter later', async () => {
		const staticData: Record<string, any> = {};
		const response = {
			countries: [country('ES', '2026-04-01T10:00:00Z'), country('DE', '2026-04-01T09:00:00Z')],
		};
		await trigger.poll.call(createMockContext({ countryFilter: 'ES' }, staticData, response) as any);
		const result = await trigger.poll.call(
			createMockContext({ countryFilter: 'ES,DE' }, staticData, response) as any,
		);
		expect(result).toBeNull();
	});

	it.each([
		['a null entry', null],
		['a missing code', { name: 'Spain', lastUpdate: null }],
		['a non-date lastUpdate', { code: 'ES', lastUpdate: 'yesterday' }],
		['a numeric lastUpdate', { code: 'ES', lastUpdate: 1 }],
	])('rejects a payload with %s', async (_label, entry) => {
		const ctx = createMockContext({ countryFilter: '' }, {}, { countries: [entry] });
		await expect(trigger.poll.call(ctx as any)).rejects.toThrow(/index 0/);
	});

	it('rejects countries that is not an array', async () => {
		const ctx = createMockContext({ countryFilter: '' }, {}, { countries: {} });
		await expect(trigger.poll.call(ctx as any)).rejects.toThrow(/Invalid response/);
	});

	it('manual mode returns the latest watched update without touching state', async () => {
		const staticData: Record<string, any> = {};
		const ctx = createMockContext(
			{ countryFilter: 'ES,DE' },
			staticData,
			{
				countries: [
					country('ES', '2026-04-01T10:00:00Z'),
					country('DE', '2026-04-01T12:00:00Z'),
					country('FR', '2026-04-01T13:00:00Z'),
					country('PT', null),
				],
			},
			'manual',
		);
		const result = await trigger.poll.call(ctx as any);
		expect(result).toHaveLength(1);
		expect(result![0]).toHaveLength(1);
		expect(result![0][0].json).toMatchObject({ country: 'DE', previousUpdate: null });
		expect(staticData).toEqual({});
	});

	it('manual mode returns null when no watched country has data', async () => {
		const ctx = createMockContext(
			{ countryFilter: '' },
			{},
			{ countries: [country('PT', null)] },
			'manual',
		);
		expect(await trigger.poll.call(ctx as any)).toBeNull();
	});
});
