import { describe, it, expect } from 'vitest';
import type { IHttpRequestOptions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';
import { Pumperly } from '../nodes/Pumperly/Pumperly.node';
import { setRouteGeometry } from '../nodes/Pumperly/GenericFunctions';

export function singleContext(params: Record<string, unknown>) {
	return {
		getNodeParameter: (name: string, fallback?: unknown) =>
			name in params ? params[name] : fallback,
		getNode: () => ({ name: 'Pumperly', type: 'pumperly', typeVersion: 1, parameters: {} }),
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
