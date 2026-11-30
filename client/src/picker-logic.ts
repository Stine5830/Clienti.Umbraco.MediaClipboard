/*
 * Pure paste rules (no Umbraco runtime dependencies), so they can be unit tested.
 */
import { getConfigValue, sanitizeMediaItems, type Crop, type MediaPickerEntry, type PropertyConfig } from './types.js';

/**
 * Cleans a pasted value and adapts it to the target picker:
 * fresh keys, focal point only when local focal points are enabled,
 * and only crops this picker defines (with this picker's sizes).
 */
export function fitToPicker(value: unknown, config: PropertyConfig | undefined, newKey: () => string): Array<MediaPickerEntry> {
	const focalPointEnabled = Boolean(getConfigValue<boolean>(config, 'enableLocalFocalPoint'));
	const configCrops = getConfigValue<Array<Crop>>(config, 'crops');
	const cropDefs = new Map<string, Crop>();
	for (const c of Array.isArray(configCrops) ? configCrops : []) {
		if (c && typeof c.alias === 'string') cropDefs.set(c.alias, c);
	}

	return sanitizeMediaItems(value).map((item) => ({
		key: newKey(),
		mediaKey: item.mediaKey,
		mediaTypeAlias: item.mediaTypeAlias,
		focalPoint: focalPointEnabled ? item.focalPoint : null,
		crops: item.crops
			.filter((c) => cropDefs.has(c.alias))
			.map((c) => {
				const def = cropDefs.get(c.alias)!;
				const width = Number.isFinite(def.width) ? def.width : c.width;
				const height = Number.isFinite(def.height) ? def.height : c.height;
				return { ...c, label: def.label ?? c.label, width, height };
			}),
	}));
}

export type PasteOutcome =
	| { kind: 'replace'; value: Array<MediaPickerEntry>; confirm: boolean; truncated: boolean }
	| { kind: 'append'; value: Array<MediaPickerEntry>; truncatedTo?: { max: number; pasted: number } }
	| { kind: 'nothing'; reason: 'empty' | 'duplicates' | 'full'; max?: number };

/** Decides what pasting `pasted` into a picker with `currentValue` and `config` should do. */
export function planPaste(currentValue: unknown, pasted: Array<MediaPickerEntry>, config: PropertyConfig | undefined): PasteOutcome {
	if (!pasted.length) return { kind: 'nothing', reason: 'empty' };

	const multiple = Boolean(getConfigValue<boolean>(config, 'multiple'));
	const rawMax = Number(getConfigValue<{ max?: unknown }>(config, 'validationLimit')?.max);
	const max = Number.isFinite(rawMax) && rawMax > 0 ? Math.floor(rawMax) : 0;
	const current = (Array.isArray(currentValue) ? currentValue : []).filter(
		(e): e is MediaPickerEntry => !!e && typeof e === 'object',
	);

	if (!multiple) {
		return { kind: 'replace', value: [pasted[0]], confirm: current.length > 0, truncated: pasted.length > 1 };
	}

	const existing = new Set(current.map((e) => String(e.mediaKey).toLowerCase()));
	const toAdd = pasted.filter((e) => !existing.has(e.mediaKey));
	if (!toAdd.length) return { kind: 'nothing', reason: 'duplicates' };

	if (max > 0 && current.length + toAdd.length > max) {
		const room = Math.max(0, max - current.length);
		if (!room) return { kind: 'nothing', reason: 'full', max };
		return { kind: 'append', value: [...current, ...toAdd.slice(0, room)], truncatedTo: { max, pasted: room } };
	}
	return { kind: 'append', value: [...current, ...toAdd] };
}
