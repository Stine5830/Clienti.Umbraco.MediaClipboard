import type { UmbLocalizationDictionary } from '@umbraco-cms/backoffice/localization-api';

export default {
	clientiMediaClipboard: {
		paste: 'Paste',
		copyImage: (name: string) => `Copy ${name} to clipboard`,
		copied: (name: string) => `${name} copied to clipboard`,
		copyFailed: 'The image could not be copied to the clipboard.',
		image: 'Image',
		fromClipboard: 'From clipboard',
		pasteHeadline: 'Paste image',
		pasteReplaceConfirm: 'This picker already has an image. Do you want to replace it with the copied one?',
		replace: 'Replace',
		onlyFirstPasted: 'The copied selection had several items; only the first was pasted.',
		alreadyInPicker: 'The copied media is already in this picker.',
		maxItems: (max: number, pasted: number) => `This picker allows at most ${max} items, so only ${pasted} were pasted.`,
		pasteFailed: 'The copied media could not be pasted.',
	},
} satisfies UmbLocalizationDictionary;
