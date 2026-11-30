import { css, html, nothing, property, repeat, state } from '@umbraco-cms/backoffice/external/lit';
import type { Observable } from '@umbraco-cms/backoffice/external/rxjs';
import { UmbLitElement } from '@umbraco-cms/backoffice/lit-element';
import type { UmbMediaItemModel } from '@umbraco-cms/backoffice/media';
import { getClipboardMediaKeys } from './clipboard-media.js';
import { TERM_PREFIX } from './localize.js';
import { MediaRulesController } from './media-rules.js';
import { isGuid } from './types.js';

export const CLIPBOARD_STRIP_TAG = 'clienti-media-clipboard-strip';

type Selection = { selection: Array<string | null> };

/** The public members of Umbraco's media picker modal element (UmbModalBaseElement) we use. */
export interface MediaPickerModalLike extends HTMLElement {
	data?: {
		multiple?: boolean;
		pickableFilter?: (item: UmbMediaItemModel) => boolean;
		startNode?: { unique?: string | null } | null;
	};
	modalContext?: {
		value: Observable<Selection | undefined>;
		getValue(): Selection | undefined;
		setValue(value: Selection): void;
	};
}

/**
 * "From clipboard" row shown at the top of the "Choose media" dialog.
 * Lists copied images the picker accepts; clicking one selects it in the dialog.
 */
export class ClientiMediaClipboardStripElement extends UmbLitElement {
	@property({ attribute: false })
	modal?: MediaPickerModalLike;

	@state() private _items: Array<UmbMediaItemModel> = [];
	@state() private _selection: Array<string | null> = [];

	#rules = new MediaRulesController(this);
	#loaded = false;

	override connectedCallback() {
		super.connectedCallback();
		const ctx = this.modal?.modalContext;
		if (ctx?.value) this.observe(ctx.value, (v) => (this._selection = v?.selection ?? []), '_observeSelection');
		if (!this.#loaded) {
			this.#loaded = true;
			this.#load();
		}
	}

	async #load() {
		try {
			const keys = await getClipboardMediaKeys(this);
			if (!keys.length) return;
			const data = this.modal?.data;
			const startNodeId = data?.startNode?.unique;
			this._items = await this.#rules.filterAllowed(keys, {
				allowedTypes: [], // already covered by the modal's pickableFilter
				pickableFilter: typeof data?.pickableFilter === 'function' ? data.pickableFilter : undefined,
				startNodeId: isGuid(startNodeId) ? startNodeId : null,
			});
		} catch (error) {
			console.warn('[Clienti Media Clipboard] Could not load clipboard media', error);
			this._items = [];
		}
	}

	#toggle(unique: string) {
		const ctx = this.modal?.modalContext;
		if (!ctx) return;
		const current = ctx.getValue()?.selection ?? [];
		const selected = current.includes(unique);
		let selection: Array<string | null>;
		if (this.modal?.data?.multiple) selection = selected ? current.filter((x) => x !== unique) : [...current, unique];
		else selection = selected ? [] : [unique];
		ctx.setValue({ selection });
	}

	override render() {
		if (!this._items.length) return nothing;
		return html`
			<div id="header" role="heading" aria-level="3">
				<uui-icon name="icon-clipboard-paste" aria-hidden="true"></uui-icon>
				${this.localize.term(`${TERM_PREFIX}fromClipboard` as never)}
			</div>
			<div id="items">
				${repeat(
					this._items,
					(item) => item.unique,
					(item) => html`
						<uui-card-media
							name=${item.name}
							selectable
							?selected=${this._selection.includes(item.unique)}
							@selected=${() => this.#toggle(item.unique)}
							@deselected=${() => this.#toggle(item.unique)}
							@open=${() => this.#toggle(item.unique)}>
							<umb-imaging-thumbnail
								.unique=${item.unique}
								.alt=${item.name}
								.icon=${item.mediaType?.icon ?? 'icon-picture'}></umb-imaging-thumbnail>
						</uui-card-media>
					`,
				)}
			</div>
		`;
	}

	static override styles = css`
		:host {
			display: block;
			margin-bottom: var(--uui-size-space-5);
			padding: var(--uui-size-space-4);
			border: 1px dashed var(--uui-color-border-standalone);
			border-radius: var(--uui-border-radius);
			background: var(--uui-color-surface);
		}
		#header {
			display: flex;
			align-items: center;
			gap: var(--uui-size-space-2);
			font-weight: 700;
			margin-bottom: var(--uui-size-space-3);
		}
		#items {
			display: grid;
			grid-template-columns: repeat(auto-fill, minmax(120px, 1fr));
			gap: var(--uui-size-space-4);
		}
		uui-card-media {
			height: 120px;
		}
	`;
}

// Guarded define (instead of @customElement) so loading the package twice doesn't throw.
if (!customElements.get(CLIPBOARD_STRIP_TAG)) {
	customElements.define(CLIPBOARD_STRIP_TAG, ClientiMediaClipboardStripElement);
}

declare global {
	interface HTMLElementTagNameMap {
		[CLIPBOARD_STRIP_TAG]: ClientiMediaClipboardStripElement;
	}
}
