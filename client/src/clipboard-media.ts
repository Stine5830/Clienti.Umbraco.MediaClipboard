import {
	UMB_CLIPBOARD_CONTEXT,
	UmbClipboardCollectionRepository,
	UmbClipboardEntryDetailRepository,
} from '@umbraco-cms/backoffice/clipboard';
import type { UmbControllerHost } from '@umbraco-cms/backoffice/controller-api';
import type { UmbClassInterface } from '@umbraco-cms/backoffice/class-api';
import { UMB_NOTIFICATION_CONTEXT } from '@umbraco-cms/backoffice/notification';
import { MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE } from './constants.js';
import { term } from './localize.js';
import { MAX_ITEMS, sanitizeMediaItems, type MediaClipboardEntryValue, type MediaPickerEntry } from './types.js';

type Host = UmbControllerHost & UmbClassInterface;

/** Our (sanitized) media from a clipboard entry; empty for other entries (e.g. blocks) or malformed data. */
export function getEntryMedia(entry: unknown): MediaClipboardEntryValue {
	const values = (entry as { values?: unknown } | null | undefined)?.values;
	if (!Array.isArray(values)) return [];
	const ours = values.find((v) => (v as { type?: unknown } | null)?.type === MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE);
	return sanitizeMediaItems((ours as { value?: unknown } | undefined)?.value);
}

export const getMediaKeys = (entry: unknown): Array<string> => getEntryMedia(entry).map((m) => m.mediaKey);

/*
 * Umbraco's clipboard storage does read-modify-write on localStorage without locking, so parallel
 * writes overwrite each other. All our writes therefore go through one queue, and a copy that is
 * already in progress for the same media is ignored (e.g. double clicks).
 */
let writeQueue: Promise<unknown> = Promise.resolve();
const inFlight = new Set<string>();

/**
 * Writes one picked media item to the backoffice clipboard and tells the editor how it went. Never throws.
 * Uses a fixed entry id per media item, so copying the same image again replaces its entry
 * (moving it to the top) instead of piling up duplicates.
 */
export function copyMediaEntryToClipboard(host: Host, entry: MediaPickerEntry, name: string): Promise<void> {
	const value = sanitizeMediaItems([entry]);
	const mediaKey = value[0]?.mediaKey;
	if (mediaKey && inFlight.has(mediaKey)) return Promise.resolve();
	if (mediaKey) inFlight.add(mediaKey);

	const run = async () => {
		const label = name?.trim() || term(host, 'image');
		let notifications: typeof UMB_NOTIFICATION_CONTEXT.TYPE | undefined;
		try {
			notifications = await host.getContext(UMB_NOTIFICATION_CONTEXT);
			if (!mediaKey) throw new Error('Invalid media');
			const unique = `clienti-media-${mediaKey}`;
			const detailRepository = new UmbClipboardEntryDetailRepository(host);
			try {
				const { data: existing } = await detailRepository.requestByUnique(unique);
				if (existing) await detailRepository.delete(unique);
			} finally {
				detailRepository.destroy();
			}
			const clipboard = await host.getContext(UMB_CLIPBOARD_CONTEXT);
			const written = await clipboard?.write({
				unique,
				name: label,
				icon: 'icon-picture',
				values: [{ type: MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE, value }],
			});
			if (!written) throw new Error('Clipboard write failed');
			notifications?.peek('positive', { data: { message: term(host, 'copied', label) } });
		} catch (error) {
			console.warn('[Clienti Media Clipboard] Copy failed', error);
			notifications?.peek('danger', { data: { message: term(host, 'copyFailed') } });
		} finally {
			if (mediaKey) inFlight.delete(mediaKey);
		}
	};

	const result = writeQueue.then(run, run);
	writeQueue = result;
	return result;
}

/** Media keys currently on the clipboard, newest entries first, no duplicates. Never throws. */
export async function getClipboardMediaKeys(host: Host): Promise<Array<string>> {
	const repository = new UmbClipboardCollectionRepository(host);
	try {
		// No skip/take: Umbraco pages before sorting, which would drop the newest entries.
		const { data } = await repository.requestCollection({ types: [MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE] });
		const time = (d: unknown) => (typeof d === 'string' ? Date.parse(d) || 0 : 0);
		const items = [...(data?.items ?? [])].sort((a, b) => time(b.updateDate) - time(a.updateDate));
		const keys = new Set<string>();
		for (const item of items) {
			for (const key of getMediaKeys(item)) {
				keys.add(key);
				if (keys.size >= MAX_ITEMS) return [...keys];
			}
		}
		return [...keys];
	} catch (error) {
		console.warn('[Clienti Media Clipboard] Could not read the clipboard', error);
		return [];
	} finally {
		repository.destroy();
	}
}
