// Mirrors UmbMediaPickerPropertyValueEntry from @umbraco-cms/backoffice (Umbraco.MediaPicker3 value).
export interface MediaPickerEntry {
	key: string;
	mediaKey: string;
	mediaTypeAlias: string;
	focalPoint: FocalPoint | null;
	crops: Array<Crop>;
}

export interface FocalPoint {
	left: number;
	top: number;
}

export interface Crop {
	label?: string;
	alias: string;
	width: number;
	height: number;
	coordinates?: { x1: number; x2: number; y1: number; y2: number };
}

export type MediaPickerValue = Array<MediaPickerEntry>;

/** What we store on the clipboard: the picked media without the per-property `key`. */
export type MediaClipboardItem = Omit<MediaPickerEntry, 'key'>;
export type MediaClipboardEntryValue = Array<MediaClipboardItem>;

/** Max media items we accept from a single clipboard entry / in total (keeps requests bounded). */
export const MAX_ITEMS = 100;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isGuid = (value: unknown): value is string => typeof value === 'string' && GUID.test(value);

const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value);

const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

function sanitizeFocalPoint(value: unknown): FocalPoint | null {
	if (!isObject(value) || !isFiniteNumber(value.left) || !isFiniteNumber(value.top)) return null;
	return { left: clamp01(value.left), top: clamp01(value.top) };
}

function sanitizeCrops(value: unknown): Array<Crop> {
	if (!Array.isArray(value)) return [];
	const crops: Array<Crop> = [];
	for (const crop of value.slice(0, 50)) {
		if (!isObject(crop) || typeof crop.alias !== 'string' || !crop.alias) continue;
		if (!isFiniteNumber(crop.width) || !isFiniteNumber(crop.height)) continue;
		const result: Crop = { alias: crop.alias, width: crop.width, height: crop.height };
		if (typeof crop.label === 'string') result.label = crop.label;
		const c = crop.coordinates;
		if (isObject(c) && [c.x1, c.x2, c.y1, c.y2].every(isFiniteNumber)) {
			result.coordinates = {
				x1: clamp01(c.x1 as number),
				x2: clamp01(c.x2 as number),
				y1: clamp01(c.y1 as number),
				y2: clamp01(c.y2 as number),
			};
		}
		crops.push(result);
	}
	return crops;
}

/**
 * Turns untrusted data (from the property value or from the clipboard in localStorage,
 * possibly written by another version of this package or tampered with) into a clean list.
 * Invalid items are dropped, duplicates removed and the size capped. Never throws.
 */
export function sanitizeMediaItems(value: unknown): MediaClipboardEntryValue {
	if (!Array.isArray(value)) return [];
	const seen = new Set<string>();
	const result: MediaClipboardEntryValue = [];
	for (const item of value) {
		if (result.length >= MAX_ITEMS) break;
		if (!isObject(item) || !isGuid(item.mediaKey)) continue;
		const mediaKey = item.mediaKey.toLowerCase();
		if (seen.has(mediaKey)) continue;
		seen.add(mediaKey);
		result.push({
			mediaKey,
			mediaTypeAlias: typeof item.mediaTypeAlias === 'string' ? item.mediaTypeAlias : '',
			focalPoint: sanitizeFocalPoint(item.focalPoint),
			crops: sanitizeCrops(item.crops),
		});
	}
	return result;
}

/** Minimal view of Umbraco's property editor config collection (an array of alias/value pairs). */
export type PropertyConfig = Array<{ alias: string; value: unknown }>;

export const getConfigValue = <T>(config: PropertyConfig | undefined | null, alias: string): T | undefined =>
	Array.isArray(config) ? (config.find((c) => c?.alias === alias)?.value as T | undefined) : undefined;
