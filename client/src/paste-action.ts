import type { UmbControllerHost } from '@umbraco-cms/backoffice/controller-api';
import { UMB_CLIPBOARD_PROPERTY_CONTEXT } from '@umbraco-cms/backoffice/clipboard';
import { UmbId } from '@umbraco-cms/backoffice/id';
import { umbConfirmModal } from '@umbraco-cms/backoffice/modal';
import { UMB_NOTIFICATION_CONTEXT } from '@umbraco-cms/backoffice/notification';
import { UMB_PROPERTY_CONTEXT } from '@umbraco-cms/backoffice/property';
import { UmbPropertyActionBase, type UmbPropertyActionArgs } from '@umbraco-cms/backoffice/property-action';
import { term } from './localize.js';
import { fitToPicker, planPaste } from './picker-logic.js';
import type { PropertyConfig } from './types.js';

/**
 * "Paste" on a Media Picker.
 * - Single picker: replaces the current image (asks first if one is already picked).
 * - Multiple picker: adds the copied media to the selection, skipping duplicates and respecting max items.
 * The rules live in picker-logic.ts (unit tested).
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
		const pasted = fitToPicker(propertyValues?.[0], config, () => UmbId.new());
		const plan = planPaste(propertyContext.getValue(), pasted, config);

		switch (plan.kind) {
			case 'nothing':
				if (plan.reason === 'empty') this.#notify('danger', 'pasteFailed');
				else if (plan.reason === 'duplicates') this.#notify('warning', 'alreadyInPicker');
				else this.#notify('warning', 'maxItems', plan.max, 0);
				return;
			case 'replace':
				if (plan.confirm) {
					// Rejects on cancel, which ends the action without changes.
					await umbConfirmModal(this, {
						headline: term(this, 'pasteHeadline'),
						content: term(this, 'pasteReplaceConfirm'),
						confirmLabel: term(this, 'replace'),
					});
				}
				propertyContext.setValue(plan.value);
				if (plan.truncated) this.#notify('warning', 'onlyFirstPasted');
				return;
			case 'append':
				propertyContext.setValue(plan.value);
				if (plan.truncatedTo) this.#notify('warning', 'maxItems', plan.truncatedTo.max, plan.truncatedTo.pasted);
				return;
		}
	}

	#notify(color: 'warning' | 'danger', key: string, ...args: Array<unknown>) {
		this.#notificationContext?.peek(color, { data: { message: term(this, key, ...args) } });
	}
}

export { PasteMediaPropertyAction as api };
