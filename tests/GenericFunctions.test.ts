import { describe, it, expect } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { Pumperly } from '../nodes/Pumperly/Pumperly.node';
import {
	parseLonLat,
	setGeocodeBias,
	setRouteEndpoints,
	setRouteGeometry,
	setTruncatedFlag,
} from '../nodes/Pumperly/GenericFunctions';

const NODE = { name: 'Pumperly', type: 'pumperly', typeVersion: 1, parameters: {} } as any;

function singleContext(params: Record<string, unknown>) {
	return {
		getNodeParameter: (name: string, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => NODE,
	} as any;
}

function request(body: Record<string, unknown> = {}): IHttpRequestOptions {
	return { url: '/x', method: 'POST', body };
}

const desc = new Pumperly().description;

describe('Route geometry', () => {
	const geometryProp = desc.properties.find((p) => p.name === 'geometry')!;

	it('sends the default geometry as a GeoJSON object, not a string', async () => {
		const ctx = singleContext({ geometry: geometryProp.default });
		const out = await setRouteGeometry.call(ctx, request({ fuel: 'E5', corridorKm: 5 }));
		expect(out.body).toEqual({
			fuel: 'E5',
			corridorKm: 5,
			geometry: {
				type: 'LineString',
				coordinates: [
					[-3.7038, 40.4168],
					[-3.0, 39.5],
					[2.1734, 41.3851],
				],
			},
		});
	});

	it('passes an object geometry from an expression through unchanged', async () => {
		const geometry = { type: 'LineString', coordinates: [[0, 0], [1, 1]] };
		const out = await setRouteGeometry.call(singleContext({ geometry }), request());
		expect((out.body as any).geometry).toBe(geometry);
	});

	it('rejects invalid JSON with a node error', async () => {
		const ctx = singleContext({ geometry: '{"type":' });
		await expect(setRouteGeometry.call(ctx, request())).rejects.toThrow(NodeOperationError);
	});

	it('rejects JSON that is not a LineString', async () => {
		const ctx = singleContext({ geometry: '{"type":"Point","coordinates":[0,0]}' });
		await expect(setRouteGeometry.call(ctx, request())).rejects.toThrow(/LineString/);
	});

	it('is wired as a preSend hook on the geometry parameter', () => {
		expect(geometryProp.routing?.send?.preSend).toContain(setRouteGeometry);
		expect(geometryProp.routing?.send?.property).toBeUndefined();
	});
});

describe('Route coordinates', () => {
	it('parses lon,lat pairs, with spaces and signs', () => {
		expect(parseLonLat(NODE, ' -3.7038 , 40.4168 ', 'Origin')).toEqual([-3.7038, 40.4168]);
		expect(parseLonLat(NODE, '0,0', 'Origin')).toEqual([0, 0]);
		expect(parseLonLat(NODE, '+.5,1e1', 'Origin')).toEqual([0.5, 10]);
	});

	it.each(['1,', ',1', '1', '1,2,3', 'a,b', '', '1;2', 'Infinity,1'])(
		'rejects malformed pair %j',
		(raw) => {
			expect(() => parseLonLat(NODE, raw, 'Origin')).toThrow(/Origin/);
		},
	);

	it('rejects out-of-range values', () => {
		expect(() => parseLonLat(NODE, '181,0', 'Origin')).toThrow(/longitude/);
		expect(() => parseLonLat(NODE, '0,-91', 'Origin')).toThrow(/latitude/);
	});

	it('builds origin, destination and waypoints', async () => {
		const ctx = singleContext({
			origin: '-3.7038,40.4168',
			destination: '2.1734,41.3851',
			waypoints: '-1.1307,37.9922;-0.4907,38.3452',
		});
		const out = await setRouteEndpoints.call(ctx, request());
		expect(out.body).toEqual({
			origin: [-3.7038, 40.4168],
			destination: [2.1734, 41.3851],
			waypoints: [
				[-1.1307, 37.9922],
				[-0.4907, 38.3452],
			],
		});
	});

	it('omits waypoints when empty', async () => {
		const ctx = singleContext({ origin: '1,2', destination: '3,4', waypoints: '' });
		const out = await setRouteEndpoints.call(ctx, request());
		expect(out.body).toEqual({ origin: [1, 2], destination: [3, 4] });
	});

	it('throws a node error for a truncated origin instead of sending [1, 0]', async () => {
		const ctx = singleContext({ origin: '1,', destination: '3,4', waypoints: '' });
		await expect(setRouteEndpoints.call(ctx, request())).rejects.toThrow(NodeOperationError);
	});

	it('names the bad waypoint', async () => {
		const ctx = singleContext({ origin: '1,2', destination: '3,4', waypoints: '1,2;5' });
		await expect(setRouteEndpoints.call(ctx, request())).rejects.toThrow(/Waypoint 2/);
	});

	it('is wired once, on the origin parameter', () => {
		const props = desc.properties.filter((p) =>
			['origin', 'destination', 'waypoints'].includes(p.name),
		);
		expect(props.find((p) => p.name === 'origin')!.routing?.send?.preSend).toEqual([
			setRouteEndpoints,
		]);
		expect(props.filter((p) => p.routing)).toHaveLength(1);
	});
});

describe('Geocode bias', () => {
	function geocodeRequest(): IHttpRequestOptions {
		return { url: '/api/geocode', method: 'GET', qs: { q: 'Accra' } };
	}

	it('sends a bias on the equator (lat 0)', async () => {
		const out = await setGeocodeBias.call(singleContext({ biasLat: 0, biasLon: -0.187 }), geocodeRequest());
		expect(out.qs).toEqual({ q: 'Accra', lat: 0, lon: -0.187 });
	});

	it('sends a bias on the Greenwich meridian (lon 0)', async () => {
		const out = await setGeocodeBias.call(singleContext({ biasLat: 51.48, biasLon: 0 }), geocodeRequest());
		expect(out.qs).toEqual({ q: 'Accra', lat: 51.48, lon: 0 });
	});

	it('sends no bias when both values are 0', async () => {
		const out = await setGeocodeBias.call(singleContext({ biasLat: 0, biasLon: 0 }), geocodeRequest());
		expect(out.qs).toEqual({ q: 'Accra' });
	});

	it('is wired as one preSend hook', () => {
		const lat = desc.properties.find((p) => p.name === 'biasLat')!;
		const lon = desc.properties.find((p) => p.name === 'biasLon')!;
		expect(lat.routing?.send?.preSend).toEqual([setGeocodeBias]);
		expect(lon.routing).toBeUndefined();
	});
});

describe('Truncation flag', () => {
	const ctx = singleContext({});

	it('keeps truncated: true from a capped response', async () => {
		const items = [{ json: { type: 'FeatureCollection', features: [], truncated: true } }];
		const [out] = await setTruncatedFlag.call(ctx, items as any);
		expect(out.json).toEqual({ type: 'FeatureCollection', features: [], truncated: true });
	});

	it('adds truncated: false when the server omits the flag', async () => {
		const items = [{ json: { type: 'FeatureCollection', features: [] } }];
		const [out] = await setTruncatedFlag.call(ctx, items as any);
		expect(out.json.truncated).toBe(false);
	});

	it('is wired on Get by Area and Get Stations Along Route only', () => {
		const ops = desc.properties
			.filter((p) => p.name === 'operation')
			.flatMap((p) => (p as any).options)
			.filter((o: any) => o.routing?.output?.postReceive?.includes(setTruncatedFlag))
			.map((o: any) => o.value);
		expect(ops).toEqual(['getByArea', 'getStationsAlongRoute']);
	});
});
