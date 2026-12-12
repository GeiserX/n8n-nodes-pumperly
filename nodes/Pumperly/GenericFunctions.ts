import type { IDataObject, IExecuteSingleFunctions, IHttpRequestOptions } from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

function bodyOf(requestOptions: IHttpRequestOptions): IDataObject {
	const body = requestOptions.body;
	return body && typeof body === 'object' && !Array.isArray(body) ? (body as IDataObject) : {};
}

/**
 * Turns the Route Geometry parameter into a GeoJSON object.
 * A JSON parameter reaches the node as a string, and the API rejects a string geometry.
 */
export function parseGeometry(raw: unknown): IDataObject {
	let value = raw;
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value);
		} catch {
			throw new Error('Route Geometry is not valid JSON');
		}
	}
	if (
		!value ||
		typeof value !== 'object' ||
		Array.isArray(value) ||
		(value as IDataObject).type !== 'LineString' ||
		!Array.isArray((value as IDataObject).coordinates)
	) {
		throw new Error('Route Geometry must be a GeoJSON LineString with a coordinates array');
	}
	return value as IDataObject;
}

export async function setRouteGeometry(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	let geometry: IDataObject;
	try {
		geometry = parseGeometry(this.getNodeParameter('geometry'));
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message);
	}
	requestOptions.body = { ...bodyOf(requestOptions), geometry };
	return requestOptions;
}

/**
 * Parses "lon,lat" into two finite numbers in range.
 * Number("") is 0, so a loose split would turn "1," into [1, 0] and send a wrong point.
 */
export function parseLonLat(raw: unknown, label: string): [number, number] {
	const text = typeof raw === 'string' ? raw.trim() : '';
	const parts = text.split(',').map((p) => p.trim());
	const numeric = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
	if (parts.length !== 2 || !parts.every((p) => numeric.test(p))) {
		throw new Error(`${label} must be "lon,lat" with two numbers, got "${text}"`);
	}
	const [lon, lat] = parts.map(Number);
	if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
		throw new Error(`${label} longitude must be between -180 and 180, got ${parts[0]}`);
	}
	if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
		throw new Error(`${label} latitude must be between -90 and 90, got ${parts[1]}`);
	}
	return [lon, lat];
}

export async function setRouteEndpoints(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const body: IDataObject = { ...bodyOf(requestOptions) };
	try {
		body.origin = parseLonLat(this.getNodeParameter('origin'), 'Origin');
		body.destination = parseLonLat(this.getNodeParameter('destination'), 'Destination');
		const waypoints = String(this.getNodeParameter('waypoints', '') ?? '').trim();
		if (waypoints) {
			body.waypoints = waypoints
				.split(';')
				.map((pair, i) => parseLonLat(pair, `Waypoint ${i + 1}`));
		}
	} catch (error) {
		throw new NodeOperationError(this.getNode(), (error as Error).message);
	}
	requestOptions.body = body;
	return requestOptions;
}

/**
 * Sends the geocode bias point. Zero is a real coordinate (the equator, the Greenwich
 * meridian), so the pair is left out only when both values are zero, the "no bias" default.
 */
export async function setGeocodeBias(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const lat = Number(this.getNodeParameter('biasLat', 0));
	const lon = Number(this.getNodeParameter('biasLon', 0));
	if (!Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) {
		return requestOptions;
	}
	requestOptions.qs = { ...(requestOptions.qs ?? {}), lat, lon };
	return requestOptions;
}
