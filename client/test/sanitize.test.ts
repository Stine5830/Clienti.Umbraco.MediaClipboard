import { describe, expect, it } from 'vitest';
import { getConfigValue, isGuid, MAX_ITEMS, sanitizeMediaItems } from '../src/types.js';

const G1 = '5eb2ff6b-e778-4307-b1e3-367c47adc84e';
const G2 = '0f6d1c3a-1111-4222-8333-444455556666';

describe('isGuid', () => {
	it('accepts GUIDs in any case', () => {
		expect(isGuid(G1)).toBe(true);
		expect(isGuid(G1.toUpperCase())).toBe(true);
	});
	it.each([undefined, null, 1, '', 'not-a-guid', `${G1} `, `{${G1}}`, `${G1}x`, [G1], { G1 }])('rejects %j', (v) => {
		expect(isGuid(v)).toBe(false);
	});
});

describe('sanitizeMediaItems', () => {
	it('returns [] for anything that is not an array', () => {
		for (const v of [undefined, null, 'x', 42, {}, { length: 1, 0: { mediaKey: G1 } }, true]) {
			expect(sanitizeMediaItems(v)).toEqual([]);
		}
	});

	it('keeps valid items and normalises keys to lower case', () => {
		const out = sanitizeMediaItems([{ mediaKey: G1.toUpperCase(), mediaTypeAlias: 'Image', focalPoint: null, crops: [] }]);
		expect(out).toEqual([{ mediaKey: G1, mediaTypeAlias: 'Image', focalPoint: null, crops: [] }]);
	});

	it('drops invalid items and strips unknown properties', () => {
		const out = sanitizeMediaItems([
			null,
			42,
			'x',
			[],
			{ mediaKey: 'not-a-guid' },
			{ mediaKey: 123 },
			{ mediaKey: '<img src=x onerror=alert(1)>' },
			{ mediaKey: G2, evil: '<script>', __proto__: { polluted: true }, key: 'should-not-survive' },
		]);
		expect(out).toEqual([{ mediaKey: G2, mediaTypeAlias: '', focalPoint: null, crops: [] }]);
		expect(Object.keys(out[0]).sort()).toEqual(['crops', 'focalPoint', 'mediaKey', 'mediaTypeAlias']);
		expect(({} as Record<string, unknown>).polluted).toBeUndefined();
	});

	it('de-duplicates by media key (case-insensitive), keeping the first', () => {
		const out = sanitizeMediaItems([
			{ mediaKey: G1, mediaTypeAlias: 'first' },
			{ mediaKey: G1.toUpperCase(), mediaTypeAlias: 'second' },
		]);
		expect(out).toHaveLength(1);
		expect(out[0].mediaTypeAlias).toBe('first');
	});

	it(`caps the result at ${MAX_ITEMS} items`, () => {
		const many = Array.from({ length: 5000 }, (_, i) => ({
			mediaKey: `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`,
		}));
		expect(sanitizeMediaItems(many)).toHaveLength(MAX_ITEMS);
	});

	it('validates and clamps focal points', () => {
		const fp = (focalPoint: unknown) => sanitizeMediaItems([{ mediaKey: G1, focalPoint }])[0].focalPoint;
		expect(fp({ left: 0.3, top: 0.7 })).toEqual({ left: 0.3, top: 0.7 });
		expect(fp({ left: -5, top: 99 })).toEqual({ left: 0, top: 1 });
		expect(fp({ left: 'a', top: 0.5 })).toBeNull();
		expect(fp({ left: NaN, top: 0.5 })).toBeNull();
		expect(fp({ left: Infinity, top: 0.5 })).toBeNull();
		expect(fp([0.5, 0.5])).toBeNull();
		expect(fp('0.5,0.5')).toBeNull();
	});

	it('validates crops and their coordinates', () => {
		const crops = sanitizeMediaItems([
			{
				mediaKey: G1,
				crops: [
					{ alias: 'hero', width: 1200, height: 600, coordinates: { x1: 0.1, x2: 0.2, y1: 0.3, y2: 0.4 } },
					{ alias: 'thumb', width: 100, height: 100, coordinates: { x1: 'a' } }, // bad coords dropped, crop kept
					{ alias: 'noSize' },
					{ alias: '', width: 1, height: 1 },
					{ width: 1, height: 1 },
					null,
					'crop',
					{ alias: 'clamped', width: 1, height: 1, coordinates: { x1: -1, x2: 2, y1: 0, y2: 1 } },
				],
			},
		])[0].crops;
		expect(crops.map((c) => c.alias)).toEqual(['hero', 'thumb', 'clamped']);
		expect(crops[0].coordinates).toEqual({ x1: 0.1, x2: 0.2, y1: 0.3, y2: 0.4 });
		expect(crops[1].coordinates).toBeUndefined();
		expect(crops[2].coordinates).toEqual({ x1: 0, x2: 1, y1: 0, y2: 1 });
	});

	it('survives random garbage (fuzz)', () => {
		let seed = 1;
		const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
		const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)];
		const atoms = [null, undefined, 0, -1, NaN, Infinity, '', 'x', G1, true, {}, [], () => 1, Symbol('s'), 10n];
		const gen = (depth: number): unknown => {
			if (depth <= 0 || rnd() < 0.3) return pick(atoms);
			if (rnd() < 0.5) return Array.from({ length: Math.floor(rnd() * 5) }, () => gen(depth - 1));
			const o: Record<string, unknown> = {};
			for (const k of ['mediaKey', 'mediaTypeAlias', 'focalPoint', 'crops', 'left', 'top', 'alias', 'width', 'height', 'coordinates', 'x1', 'x2', 'y1', 'y2']) {
				if (rnd() < 0.4) o[k] = gen(depth - 1);
			}
			return o;
		};
		for (let i = 0; i < 5000; i++) {
			const input = gen(5);
			const out = sanitizeMediaItems(input);
			expect(Array.isArray(out)).toBe(true);
			for (const item of out) {
				expect(isGuid(item.mediaKey)).toBe(true);
				expect(typeof item.mediaTypeAlias).toBe('string');
				expect(Array.isArray(item.crops)).toBe(true);
			}
			// Output must be JSON-serialisable (it is stored as a property value).
			expect(() => JSON.stringify(out)).not.toThrow();
		}
	});
});

describe('getConfigValue', () => {
	it('reads from an alias/value array and tolerates junk', () => {
		const config = [{ alias: 'multiple', value: true }, null, { alias: 'filter', value: 'a,b' }] as never;
		expect(getConfigValue(config, 'multiple')).toBe(true);
		expect(getConfigValue(config, 'filter')).toBe('a,b');
		expect(getConfigValue(config, 'missing')).toBeUndefined();
		expect(getConfigValue(undefined, 'multiple')).toBeUndefined();
		expect(getConfigValue({} as never, 'multiple')).toBeUndefined();
	});
});
