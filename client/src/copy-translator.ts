import { UmbControllerBase } from '@umbraco-cms/backoffice/class-api';
import type { UmbClipboardCopyPropertyValueTranslator } from '@umbraco-cms/backoffice/clipboard';
import { sanitizeMediaItems, type MediaClipboardEntryValue, type MediaPickerValue } from './types.js';

/** Media Picker value -> clipboard entry. Drops the per-property `key`, keeps media, focal point and crops. */
export class MediaPickerToClipboardCopyTranslator
	extends UmbControllerBase
	implements UmbClipboardCopyPropertyValueTranslator<MediaPickerValue, MediaClipboardEntryValue>
{
	async translate(propertyValue: MediaPickerValue): Promise<MediaClipboardEntryValue> {
		const value = sanitizeMediaItems(propertyValue);
		// The Copy action is hidden for empty pickers (see has-media.condition.ts); this is a last guard.
		if (!value.length) throw new Error('The media picker has no media to copy.');
		return value;
	}
}

export { MediaPickerToClipboardCopyTranslator as api };
