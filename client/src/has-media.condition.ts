import type { UmbControllerHost } from '@umbraco-cms/backoffice/controller-api';
import { UmbConditionBase } from '@umbraco-cms/backoffice/extension-registry';
import type { UmbConditionControllerArguments, UmbExtensionCondition } from '@umbraco-cms/backoffice/extension-api';
import { UMB_PROPERTY_CONTEXT } from '@umbraco-cms/backoffice/property';

export const HAS_MEDIA_CONDITION_ALIAS = 'Clienti.Condition.MediaPicker.HasMedia';

/**
 * Permitted when the Media Picker holds at least one item.
 * (Umbraco's HasValue condition is also true for an emptied picker, whose value is `[]`.)
 */
export class HasMediaCondition extends UmbConditionBase<never> implements UmbExtensionCondition {
	constructor(host: UmbControllerHost, args: UmbConditionControllerArguments<never>) {
		super(host, args);
		this.consumeContext(UMB_PROPERTY_CONTEXT, (context) => {
			this.observe(context?.value, (value) => {
				this.permitted = Array.isArray(value) && value.length > 0;
			});
		});
	}
}

export { HasMediaCondition as api };
