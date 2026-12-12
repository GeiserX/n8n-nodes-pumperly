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
