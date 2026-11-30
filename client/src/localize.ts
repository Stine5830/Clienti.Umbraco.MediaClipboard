import type { UmbControllerHost } from '@umbraco-cms/backoffice/controller-api';
import { UmbLocalizationController } from '@umbraco-cms/backoffice/localization-api';

export const TERM_PREFIX = 'clientiMediaClipboard_';

const controllers = new WeakMap<UmbControllerHost, UmbLocalizationController>();

/** Translates one of this package's terms (see lang/*.ts) for the given host. One controller per host. */
export function term(host: UmbControllerHost, key: string, ...args: Array<unknown>): string {
	let controller = controllers.get(host);
	if (!controller) {
		controller = new UmbLocalizationController(host);
		controllers.set(host, controller);
	}
	// Our keys aren't part of Umbraco's typed dictionary, hence the casts.
	return (controller.term as (key: string, ...args: Array<unknown>) => string)(TERM_PREFIX + key, ...args);
}
