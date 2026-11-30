import type { UmbControllerHost } from '@umbraco-cms/backoffice/controller-api';
import { UMB_CLIPBOARD_PROPERTY_CONTEXT } from '@umbraco-cms/backoffice/clipboard';
import { UmbId } from '@umbraco-cms/backoffice/id';
import { umbConfirmModal } from '@umbraco-cms/backoffice/modal';
import { UMB_NOTIFICATION_CONTEXT } from '@umbraco-cms/backoffice/notification';
import { UMB_PROPERTY_CONTEXT } from '@umbraco-cms/backoffice/property';
import { UmbPropertyActionBase, type UmbPropertyActionArgs } from '@umbraco-cms/backoffice/property-action';
import { term } from './localize.js';
import {
	getConfigValue,
	sanitizeMediaItems,
	type Crop,
	type MediaPickerEntry,
	type MediaPickerValue,
	type PropertyConfig,
} from './types.js';

/**
 * "Paste" on a Media Picker.
 * - Single picker: replaces the current image (asks first if one is already picked).
 * - Multiple picker: adds the copied media to the selection, skipping duplicates and respecting max items.
 */
export class PasteMediaPropertyAction extends UmbPropertyActionBase {
	#init: Promise<unknown>;
	#propertyContext?: typeof UMB_PROPERTY_CONTEXT.TYPE;
	#clipboardContext?: typeof UMB_CLIPBOARD_PROPERTY_CONTEXT.TYPE;
	#notificationContext?: typeof UMB_NOTIFICATION_CONTEXT.TYPE;

	constructor(host: UmbControllerHost, args: UmbPropertyActionArgs<never>) {
		super(host, args);
		this.#init = Promise.all([
			this.consumeContext(UMB_PROPERTY_CONTEXT, (c) => (this.#propertyContext = c)).asPromise({ preventTimeout: true }),
			this.consumeContext(UMB_CLIPBOARD_PROPERTY_CONTEXT, (c) => (this.#clipboardContext = c)).asPromise({
				preventTimeout: true,
			}),
			this.consumeContext(UMB_NOTIFICATION_CONTEXT, (c) => (this.#notificationContext = c)).asPromise({
				preventTimeout: true,
			}),
		]);
	}

	override async execute() {
		await this.#init;
		const propertyContext = this.#propertyContext;
		const clipboardContext = this.#clipboardContext;
		const editorAlias = propertyContext?.getEditorManifest()?.alias;
		if (!propertyContext || !clipboardContext || !editorAlias) return;

		// Rejects when the editor closes the dialog; Umbraco's property action element handles that quietly.
		const { propertyValues } = await clipboardContext.pick({ propertyEditorUiAlias: editorAlias, multiple: false });

		const config = propertyContext.getConfig() as unknown as PropertyConfig | undefined;
		const pasted = this.#fitToConfig(propertyValues?.[0], config);
		if (!pasted.length) {
			this.#notify('danger', 'pasteFailed');
			return;
		}

		const multiple = Boolean(getConfigValue<boolean>(config, 'multiple'));
		const max = Number(getConfigValue<{ max?: number }>(config, 'validationLimit')?.max) || 0;
		const currentValue = propertyContext.getValue();
		const current = (Array.isArray(currentValue) ? currentValue : []) as MediaPickerValue;

		if (!multiple) {
			if (current.length) {
				// Rejects on cancel, which ends the action without changes.
				await umbConfirmModal(this, {
					headline: term(this, 'pasteHeadline'),
					content: term(this, 'pasteReplaceConfirm'),
					confirmLabel: term(this, 'replace'),
				});
			}
			propertyContext.setValue([pasted[0]]);
			if (pasted.length > 1) this.#notify('warning', 'onlyFirstPasted');
			return;
		}

		const existing = new Set(current.map((e) => String(e?.mediaKey).toLowerCase()));
		let toAdd = pasted.filter((e) => !existing.has(e.mediaKey));
		if (!toAdd.length) {
			this.#notify('warning', 'alreadyInPicker');
			return;
		}
		if (max > 0 && current.length + toAdd.length > max) {
			toAdd = toAdd.slice(0, Math.max(0, max - current.length));
			this.#notify('warning', 'maxItems', max, toAdd.length);
			if (!toAdd.length) return;
		}
		propertyContext.setValue([...current, ...toAdd]);
	}

	/**
	 * Cleans the pasted value and adapts it to the target picker:
	 * fresh keys, focal point only when local focal points are enabled,
	 * and only crops this picker defines (with this picker's sizes).
	 */
	#fitToConfig(value: unknown, config: PropertyConfig | undefined): MediaPickerValue {
		const focalPointEnabled = Boolean(getConfigValue<boolean>(config, 'enableLocalFocalPoint'));
		const configCrops = getConfigValue<Array<Crop>>(config, 'crops');
		const cropDefs = new Map((Array.isArray(configCrops) ? configCrops : []).map((c) => [c?.alias, c]));

		return sanitizeMediaItems(value).map(
			(item): MediaPickerEntry => ({
				key: UmbId.new(),
				mediaKey: item.mediaKey,
				mediaTypeAlias: item.mediaTypeAlias,
				focalPoint: focalPointEnabled ? item.focalPoint : null,
				crops: item.crops
					.filter((c) => cropDefs.has(c.alias))
					.map((c) => {
						const def = cropDefs.get(c.alias)!;
						return { ...c, label: def.label ?? c.label, width: def.width, height: def.height };
					}),
			}),
		);
	}

	#notify(color: 'warning' | 'danger', key: string, ...args: Array<unknown>) {
		this.#notificationContext?.peek(color, { data: { message: term(this, key, ...args) } });
	}
}

export { PasteMediaPropertyAction as api };
