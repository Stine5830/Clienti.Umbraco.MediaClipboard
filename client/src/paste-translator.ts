import { UmbControllerBase } from '@umbraco-cms/backoffice/class-api';
import type { UmbClipboardPastePropertyValueTranslator } from '@umbraco-cms/backoffice/clipboard';
import { UmbId } from '@umbraco-cms/backoffice/id';
import { MediaRulesController } from './media-rules.js';
import {
	getConfigValue,
	isGuid,
	sanitizeMediaItems,
	type MediaClipboardEntryValue,
	type MediaPickerValue,
	type PropertyConfig,
} from './types.js';

/**
 * Clipboard entry -> Media Picker value.
 * Umbraco runs every clipboard entry through this translator in one Promise.all when the paste
 * dialog opens, so nothing here may throw — one bad entry would otherwise empty the whole list.
 */
export class ClipboardToMediaPickerPasteTranslator
	extends UmbControllerBase
	implements UmbClipboardPastePropertyValueTranslator<MediaClipboardEntryValue, MediaPickerValue, PropertyConfig>
{
	#rules = new MediaRulesController(this);

	async translate(value: MediaClipboardEntryValue): Promise<MediaPickerValue> {
		return sanitizeMediaItems(value).map((item) => ({ key: UmbId.new(), ...item }));
	}

	/** Offer the entry only if every media item exists, isn't trashed and fits the picker's settings. */
	async isCompatibleValue(propertyValue: MediaPickerValue, config: PropertyConfig): Promise<boolean> {
		try {
			if (!Array.isArray(propertyValue) || !propertyValue.length) return false;
			const allowedTypes = String(getConfigValue<string>(config, 'filter') ?? '')
				.split(',')
				.map((x) => x.trim())
				.filter(Boolean);
			const startNodeId = getConfigValue<string>(config, 'startNodeId');
			const keys = propertyValue.map((e) => e.mediaKey);
			const allowed = await this.#rules.filterAllowed(keys, {
				allowedTypes,
				startNodeId: isGuid(startNodeId) ? startNodeId : null,
			});
			return allowed.length === keys.length;
		} catch (error) {
			console.warn('[Clienti Media Clipboard] Compatibility check failed', error);
			return false;
		}
	}
}

export { ClipboardToMediaPickerPasteTranslator as api };
