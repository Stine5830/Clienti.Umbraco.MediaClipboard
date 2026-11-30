import type { UmbEntryPointOnInit } from '@umbraco-cms/backoffice/extension-api';
import { MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS } from './constants.js';
import { manifests } from './manifests.js';
import { registerEnhancers } from './enhancers.js';
import './clipboard-strip.element.js';

const LOADED = Symbol.for('clienti.mediaClipboard.loaded');

export const onInit: UmbEntryPointOnInit = (_host, extensionRegistry) => {
	const global = globalThis as unknown as Record<symbol, boolean>;
	if (global[LOADED]) return; // package loaded twice
	global[LOADED] = true;

	// If Umbraco (or another package) already offers clipboard support for the Media Picker,
	// step aside instead of showing duplicate Copy/Paste actions.
	const existing = extensionRegistry.getByTypeAndFilter(
		'clipboardCopyPropertyValueTranslator',
		(m) =>
			(m as { fromPropertyEditorUi?: string }).fromPropertyEditorUi === MEDIA_PICKER_PROPERTY_EDITOR_UI_ALIAS &&
			!m.alias.startsWith('Clienti.'),
	);
	if (existing.length) {
		console.info('[Clienti Media Clipboard] Media Picker clipboard support already present; not registering.');
		return;
	}

	extensionRegistry.registerMany(manifests);
	registerEnhancers();
};
