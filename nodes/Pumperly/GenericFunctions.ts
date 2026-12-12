import type {
	IDataObject,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	INode,
	INodeExecutionData,
} from 'n8n-workflow';
import { NodeOperationError } from 'n8n-workflow';

function bodyOf(requestOptions: IHttpRequestOptions): IDataObject {
	const body = requestOptions.body;
	return body && typeof body === 'object' && !Array.isArray(body) ? (body as IDataObject) : {};
}

/**
 * Turns the Route Geometry parameter into a GeoJSON object.
 * A JSON parameter reaches the node as a string, and the API rejects a string geometry.
 */
export function parseGeometry(node: INode, raw: unknown): IDataObject {
	let value = raw;
	if (typeof value === 'string') {
		try {
			value = JSON.parse(value);
		} catch {
			throw new NodeOperationError(node, 'Route Geometry is not valid JSON');
		}
	}
	if (
		!value ||
		typeof value !== 'object' ||
		Array.isArray(value) ||
		(value as IDataObject).type !== 'LineString' ||
		!Array.isArray((value as IDataObject).coordinates)
	) {
		throw new NodeOperationError(
			node,
			'Route Geometry must be a GeoJSON LineString with a coordinates array',
		);
	}
	return value as IDataObject;
}

export async function setRouteGeometry(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const geometry = parseGeometry(this.getNode(), this.getNodeParameter('geometry'));
	requestOptions.body = { ...bodyOf(requestOptions), geometry };
	return requestOptions;
}

/**
 * Parses "lon,lat" into two finite numbers in range.
 * Number("") is 0, so a loose split would turn "1," into [1, 0] and send a wrong point.
 */
export function parseLonLat(node: INode, raw: unknown, label: string): [number, number] {
	const text = typeof raw === 'string' ? raw.trim() : '';
	const parts = text.split(',').map((p) => p.trim());
	const numeric = /^[-+]?(\d+(\.\d*)?|\.\d+)([eE][-+]?\d+)?$/;
	if (parts.length !== 2 || !parts.every((p) => numeric.test(p))) {
		throw new NodeOperationError(node, `${label} must be "lon,lat" with two numbers, got "${text}"`);
	}
	const [lon, lat] = parts.map(Number);
	if (!Number.isFinite(lon) || lon < -180 || lon > 180) {
		throw new NodeOperationError(node, `${label} longitude must be between -180 and 180, got ${parts[0]}`);
	}
	if (!Number.isFinite(lat) || lat < -90 || lat > 90) {
		throw new NodeOperationError(node, `${label} latitude must be between -90 and 90, got ${parts[1]}`);
	}
	return [lon, lat];
}

export async function setRouteEndpoints(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const node = this.getNode();
	const body: IDataObject = { ...bodyOf(requestOptions) };
	body.origin = parseLonLat(node, this.getNodeParameter('origin'), 'Origin');
	body.destination = parseLonLat(node, this.getNodeParameter('destination'), 'Destination');
	const waypoints = String(this.getNodeParameter('waypoints', '') ?? '').trim();
	if (waypoints) {
		body.waypoints = waypoints
			.split(';')
			.map((pair, i) => parseLonLat(node, pair, `Waypoint ${i + 1}`));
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

/**
 * Area and route searches stop at a server cap (20,000 stations by area, 5,000 along a
 * route). The server marks a cut-off result with `truncated: true`; this makes the flag
 * always present so a workflow can branch on it. Older servers never send it, so false
 * there only means "not reported".
 */
export async function setTruncatedFlag(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
): Promise<INodeExecutionData[]> {
	return items.map((item) => ({
		...item,
		json: { ...item.json, truncated: item.json.truncated === true },
	}));
}
