import { describe, expect, it } from 'vitest';
import { fitToPicker, planPaste } from '../src/picker-logic.js';
import type { MediaPickerEntry, PropertyConfig } from '../src/types.js';

const key = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
let counter = 0;
const newKey = () => `new-${++counter}`;
const entry = (n: number): MediaPickerEntry => ({ key: `k${n}`, mediaKey: key(n), mediaTypeAlias: '', focalPoint: null, crops: [] });
const cfg = (o: Record<string, unknown>): PropertyConfig => Object.entries(o).map(([alias, value]) => ({ alias, value }));

describe('fitToPicker', () => {
	const pasted = [
		{
			mediaKey: key(1),
			mediaTypeAlias: 'Image',
			focalPoint: { left: 0.2, top: 0.8 },
			crops: [
				{ alias: 'hero', width: 10, height: 10, coordinates: { x1: 0.1, x2: 0.1, y1: 0.1, y2: 0.1 } },
				{ alias: 'unknownToTarget', width: 5, height: 5 },
			],
		},
	];

	it('gives every item a fresh key', () => {
		const out = fitToPicker([...pasted, { mediaKey: key(2) }], [], newKey);
		expect(new Set(out.map((e) => e.key)).size).toBe(2);
		expect(out.every((e) => e.key.startsWith('new-'))).toBe(true);
	});

	it('drops the focal point unless the target allows local focal points', () => {
		expect(fitToPicker(pasted, cfg({}), newKey)[0].focalPoint).toBeNull();
		expect(fitToPicker(pasted, cfg({ enableLocalFocalPoint: false }), newKey)[0].focalPoint).toBeNull();
		expect(fitToPicker(pasted, cfg({ enableLocalFocalPoint: true }), newKey)[0].focalPoint).toEqual({ left: 0.2, top: 0.8 });
	});

	it("keeps only crops the target defines, with the target's sizes and label", () => {
		const out = fitToPicker(pasted, cfg({ crops: [{ alias: 'hero', label: 'Hero', width: 1200, height: 600 }] }), newKey);
		expect(out[0].crops).toEqual([
			{ alias: 'hero', label: 'Hero', width: 1200, height: 600, coordinates: { x1: 0.1, x2: 0.1, y1: 0.1, y2: 0.1 } },
		]);
	});

	it('drops all crops when the target defines none, and tolerates junk crop config', () => {
		expect(fitToPicker(pasted, cfg({}), newKey)[0].crops).toEqual([]);
		expect(fitToPicker(pasted, cfg({ crops: 'nonsense' }), newKey)[0].crops).toEqual([]);
		expect(fitToPicker(pasted, cfg({ crops: [null, 3, { alias: 'hero' }] }), newKey)[0].crops[0]).toMatchObject({
			alias: 'hero',
			width: 10,
			height: 10,
		});
	});

	it('returns [] for garbage', () => {
		for (const v of [undefined, null, 'x', {}, [null], [{ mediaKey: 'bad' }]]) expect(fitToPicker(v, [], newKey)).toEqual([]);
	});
});

describe('planPaste — single picker', () => {
	const single = cfg({ multiple: false, validationLimit: { min: 0, max: 1 } });

	it('replaces without confirmation when the picker is empty', () => {
		const plan = planPaste([], [entry(1)], single);
		expect(plan).toEqual({ kind: 'replace', value: [entry(1)], confirm: false, truncated: false });
	});

	it('asks for confirmation when the picker already has an image', () => {
		expect(planPaste([entry(9)], [entry(1)], single)).toMatchObject({ kind: 'replace', confirm: true });
	});

	it('takes only the first item and says so when several were copied', () => {
		expect(planPaste(undefined, [entry(1), entry(2)], single)).toMatchObject({ kind: 'replace', value: [entry(1)], truncated: true });
	});

	it('treats a missing config as single', () => {
		expect(planPaste(null, [entry(1)], undefined)).toMatchObject({ kind: 'replace' });
	});
});

describe('planPaste — multiple picker', () => {
	const multi = (max?: unknown) => cfg({ multiple: true, validationLimit: { min: 0, max } });

	it('appends new items after the current ones', () => {
		expect(planPaste([entry(1)], [entry(2), entry(3)], multi())).toEqual({
			kind: 'append',
			value: [entry(1), entry(2), entry(3)],
		});
	});

	it('skips media already in the picker (case-insensitive)', () => {
		const current = [{ ...entry(1), mediaKey: key(1).toUpperCase() }];
		const plan = planPaste(current, [entry(1), entry(2)], multi());
		expect(plan).toMatchObject({ kind: 'append' });
		expect(plan.kind === 'append' && plan.value.map((e) => e.mediaKey)).toEqual([key(1).toUpperCase(), key(2)]);
	});

	it('reports duplicates when nothing is new', () => {
		expect(planPaste([entry(1)], [entry(1)], multi())).toEqual({ kind: 'nothing', reason: 'duplicates' });
	});

	it('respects the max and reports the truncation', () => {
		expect(planPaste([entry(1)], [entry(2), entry(3), entry(4)], multi(3))).toEqual({
			kind: 'append',
			value: [entry(1), entry(2), entry(3)],
			truncatedTo: { max: 3, pasted: 2 },
		});
	});

	it('reports "full" when the picker is already at (or over) the max', () => {
		expect(planPaste([entry(1), entry(2)], [entry(3)], multi(2))).toEqual({ kind: 'nothing', reason: 'full', max: 2 });
		expect(planPaste([entry(1), entry(2), entry(5)], [entry(3)], multi(2))).toEqual({ kind: 'nothing', reason: 'full', max: 2 });
	});

	it.each([0, undefined, null, Infinity, -3, 'abc', '5'])('treats max=%j sensibly', (max) => {
		const plan = planPaste([], [entry(1), entry(2), entry(3), entry(4), entry(5), entry(6)], multi(max));
		// '5' is a numeric string and is honoured; everything else means "no limit".
		if (max === '5') expect(plan).toMatchObject({ kind: 'append', truncatedTo: { max: 5, pasted: 5 } });
		else expect(plan).toMatchObject({ kind: 'append' });
	});

	it('ignores junk in the current value', () => {
		const plan = planPaste([null, 'x', entry(1)], [entry(2)], multi());
		expect(plan).toEqual({ kind: 'append', value: [entry(1), entry(2)] });
	});

	it('does nothing for an empty paste', () => {
		expect(planPaste([entry(1)], [], multi())).toEqual({ kind: 'nothing', reason: 'empty' });
	});
});
