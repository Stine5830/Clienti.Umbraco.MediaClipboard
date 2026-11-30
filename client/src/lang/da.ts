import type { UmbLocalizationDictionary } from '@umbraco-cms/backoffice/localization-api';

export default {
	clientiMediaClipboard: {
		paste: 'Indsæt',
		copyImage: (name: string) => `Kopiér ${name} til udklipsholderen`,
		copied: (name: string) => `${name} er kopieret til udklipsholderen`,
		copyFailed: 'Billedet kunne ikke kopieres til udklipsholderen.',
		image: 'Billede',
		fromClipboard: 'Fra udklipsholderen',
		pasteHeadline: 'Indsæt billede',
		pasteReplaceConfirm: 'Vælgeren har allerede et billede. Vil du erstatte det med det kopierede?',
		replace: 'Erstat',
		onlyFirstPasted: 'Det kopierede indeholdt flere elementer; kun det første blev indsat.',
		alreadyInPicker: 'Det kopierede medie er allerede i vælgeren.',
		maxItems: (max: number, pasted: number) => `Vælgeren tillader højst ${max} elementer, så kun ${pasted} blev indsat.`,
		pasteFailed: 'Det kopierede medie kunne ikke indsættes.',
	},
} satisfies UmbLocalizationDictionary;
