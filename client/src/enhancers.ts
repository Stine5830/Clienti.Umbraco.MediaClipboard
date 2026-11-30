/*
 * Umbraco has no extension points for the media card buttons, the "Choose media" dialog body,
 * or clipboard entry previews. We therefore hook the public Lit `updated()` lifecycle of those
 * built-in elements and add our bits to their rendered output after each render.
 *
 * Rules every enhancer follows:
 *  - idempotent (safe to run on every render),
 *  - never removes or replaces nodes Lit owns (only adds, or hides),
 *  - never throws (sync errors are caught by afterRender, async work catches its own errors),
 *  - if the expected markup isn't there (e.g. after an Umbraco upgrade), it does nothing.
 */
import type { UmbLitElement } from '@umbraco-cms/backoffice/lit-element';
import { copyMediaEntryToClipboard, getMediaKeys } from './clipboard-media.js';
import { CLIPBOARD_STRIP_TAG, type MediaPickerModalLike } from './clipboard-strip.element.js';
import { term } from './localize.js';
import type { MediaPickerEntry } from './types.js';

const PATCHED = Symbol.for('clienti.mediaClipboard.patched');
const LOG = '[Clienti Media Clipboard]';

/**
 * Creates an upgraded custom element. `document.createElement()` can return an un-upgraded
 * element in the backoffice (scoped registry behaviour), so construct from the registered class.
 */
function create<T extends HTMLElement>(tagName: string): T {
	const ctor = customElements.get(tagName);
	return (ctor ? new ctor() : document.createElement(tagName)) as T;
}

function afterRender<T extends HTMLElement>(tagName: string, enhance: (el: T) => void) {
	customElements.whenDefined(tagName).then(() => {
		const proto = customElements.get(tagName)?.prototype as
			| ({ updated?: (changed: unknown) => void } & Record<symbol, unknown>)
			| undefined;
		if (!proto || proto[PATCHED]) return;
		proto[PATCHED] = true;
		const original = proto.updated;
		proto.updated = function (this: T, changed: unknown) {
			original?.call(this, changed);
			try {
				enhance(this);
			} catch (error) {
				console.warn(`${LOG} Could not enhance <${tagName}>`, error);
			}
		};
	});
}

/* 1. Copy button next to "Remove" on each media card in a Media Picker. */
type RichMediaInput = UmbLitElement & { value?: Array<MediaPickerEntry> };

function enhanceMediaCards(input: RichMediaInput) {
	input.shadowRoot?.querySelectorAll<HTMLElement>('uui-card-media').forEach((card) => {
		const bar = card.querySelector('uui-action-bar[slot="actions"]');
		if (!bar) return;

		// The media name arrives after the first render, so refresh the accessible label every pass.
		const label = term(input, 'copyImage', card.getAttribute('name') || term(input, 'image'));
		const existing = bar.querySelector('[data-clienti-copy]');
		if (existing) {
			if (existing.getAttribute('label') !== label) existing.setAttribute('label', label);
			return;
		}

		const button = create<HTMLElement>('uui-button');
		button.setAttribute('data-clienti-copy', '');
		button.setAttribute('look', 'secondary');
		button.setAttribute('label', label);
		const icon = create<HTMLElement>('uui-icon');
		icon.setAttribute('name', 'icon-clipboard-copy');
		icon.setAttribute('aria-hidden', 'true');
		button.append(icon);
		button.addEventListener('click', (e) => {
			e.preventDefault();
			e.stopPropagation(); // the card itself links to the crop editor
			const entry = Array.isArray(input.value) ? input.value.find((x) => x?.key === card.id) : undefined;
			if (entry) copyMediaEntryToClipboard(input, entry, card.getAttribute('name') ?? '');
		});
		bar.prepend(button);
	});
}

/* 2. "From clipboard" row at the top of the "Choose media" dialog. */
function enhanceMediaPickerModal(modal: MediaPickerModalLike) {
	const root = modal.shadowRoot;
	if (!root || root.querySelector(CLIPBOARD_STRIP_TAG)) return;
	if (!modal.modalContext || typeof modal.modalContext.setValue !== 'function') return;
	const anchor = root.querySelector('umb-dropzone-media');
	if (!anchor?.parentNode) return;
	const strip = create<HTMLElement & { modal?: MediaPickerModalLike }>(CLIPBOARD_STRIP_TAG);
	strip.modal = modal;
	anchor.parentNode.insertBefore(strip, anchor);
}

/* 3. Image preview instead of the generic icon in the clipboard list. */
type ClipboardEntryPicker = UmbLitElement & { _items?: unknown };

function enhanceClipboardPicker(picker: ClipboardEntryPicker) {
	const items = picker._items;
	if (!Array.isArray(items)) return;
	const byUnique = new Map<string, unknown>(
		items.filter((i) => typeof i?.unique === 'string').map((i) => [i.unique as string, i]),
	);

	picker.shadowRoot?.querySelectorAll<HTMLElement>('uui-menu-item').forEach((menuItem) => {
		// Identify the entry from the item's own actions bundle rather than by position.
		const unique = (menuItem.querySelector('umb-entity-actions-bundle') as { unique?: unknown } | null)?.unique;
		if (typeof unique !== 'string' || menuItem.getAttribute('data-clienti-preview') === unique) return;

		const mediaKey = getMediaKeys(byUnique.get(unique))[0];
		const icon = menuItem.querySelector<HTMLElement>(':scope > [slot="icon"]:not([data-clienti-preview-img])');
		if (!mediaKey || !icon) return;
		menuItem.setAttribute('data-clienti-preview', unique);

		menuItem.querySelector('[data-clienti-preview-img]')?.remove(); // our own node only
		const preview = create<HTMLElement & { unique: string; alt: string; icon: string; width: number; height: number }>(
			'umb-imaging-thumbnail',
		);
		preview.setAttribute('data-clienti-preview-img', '');
		preview.slot = 'icon';
		preview.unique = mediaKey;
		preview.alt = '';
		preview.icon = 'icon-picture';
		preview.width = 120;
		preview.height = 120;
		preview.style.cssText = 'width:56px;height:56px;margin:6px 10px 6px 0;border-radius:3px;overflow:hidden;flex:none;';
		icon.style.display = 'none'; // hide, don't remove: Lit still owns this node
		icon.after(preview);
	});
}

export function registerEnhancers() {
	afterRender<RichMediaInput>('umb-input-rich-media', enhanceMediaCards);
	afterRender<MediaPickerModalLike>('umb-media-picker-modal', enhanceMediaPickerModal);
	afterRender<ClipboardEntryPicker>('umb-clipboard-entry-picker', enhanceClipboardPicker);
}
