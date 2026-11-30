import { MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE, MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS } from './constants.js';
import { HAS_MEDIA_CONDITION_ALIAS } from './has-media.condition.js';
import { TERM_PREFIX } from './localize.js';

const forPropertyEditorUis = [MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS];

export const manifests: Array<UmbExtensionManifest> = [
	{
		type: 'localization',
		alias: 'Clienti.MediaClipboard.Localization.En',
		name: 'Clienti Media Clipboard English',
		meta: { culture: 'en' },
		js: () => import('./lang/en.js'),
	},
	{
		type: 'localization',
		alias: 'Clienti.MediaClipboard.Localization.Da',
		name: 'Clienti Media Clipboard Danish',
		meta: { culture: 'da' },
		js: () => import('./lang/da.js'),
	},
	{
		type: 'condition',
		alias: HAS_MEDIA_CONDITION_ALIAS,
		name: 'Clienti Media Picker Has Media Condition',
		api: () => import('./has-media.condition.js'),
	},
	// Makes the clipboard available to Media Picker properties.
	{
		type: 'propertyContext',
		kind: 'clipboard',
		alias: 'Clienti.PropertyContext.MediaPicker.Clipboard',
		name: 'Clienti Media Picker Clipboard Property Context',
		forPropertyEditorUis,
	},
	// "Copy" in the property's action menu (only when at least one item is picked).
	{
		type: 'propertyAction',
		kind: 'copyToClipboard',
		alias: 'Clienti.PropertyAction.MediaPicker.Clipboard.Copy',
		name: 'Clienti Media Picker Copy To Clipboard',
		forPropertyEditorUis,
		conditions: [{ alias: HAS_MEDIA_CONDITION_ALIAS }],
	},
	// "Paste" in the property's action menu (only when the property is editable).
	{
		type: 'propertyAction',
		kind: 'default',
		alias: 'Clienti.PropertyAction.MediaPicker.Clipboard.Paste',
		name: 'Clienti Media Picker Paste From Clipboard',
		api: () => import('./paste-action.js'),
		forPropertyEditorUis,
		weight: 1190,
		meta: { icon: 'icon-clipboard-paste', label: `#${TERM_PREFIX}paste` },
		conditions: [{ alias: 'Umb.Condition.Property.Writable' }],
	},
	{
		type: 'clipboardCopyPropertyValueTranslator',
		alias: 'Clienti.ClipboardCopyPropertyValueTranslator.MediaPickerToMedia',
		name: 'Clienti Media Picker To Media Clipboard Copy Translator',
		api: () => import('./copy-translator.js'),
		fromPropertyEditorUi: MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS,
		toClipboardEntryValueType: MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE,
	},
	{
		type: 'clipboardPastePropertyValueTranslator',
		alias: 'Clienti.ClipboardPastePropertyValueTranslator.MediaToMediaPicker',
		name: 'Clienti Media To Media Picker Clipboard Paste Translator',
		api: () => import('./paste-translator.js'),
		fromClipboardEntryValueType: MEDIA_CLIPBOARD_ENTRY_VALUE_TYPE,
		toPropertyEditorUi: MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS,
	},
];
