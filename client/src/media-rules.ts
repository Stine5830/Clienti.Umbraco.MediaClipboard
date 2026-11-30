import { UmbControllerBase } from '@umbraco-cms/backoffice/class-api';
import { UMB_MEDIA_ENTITY_TYPE, UmbMediaItemRepository, UmbMediaTreeRepository } from '@umbraco-cms/backoffice/media';
import type { UmbMediaItemModel } from '@umbraco-cms/backoffice/media';
import { MAX_ITEMS } from './types.js';

export interface MediaPickerRules {
	/** Allowed media type keys ("Accepted types"); empty = all. */
	allowedTypes: Array<string>;
	/** Media key the picker is limited to (the item itself or its descendants). */
	startNodeId?: string | null;
	/** Extra filter, e.g. the media picker modal's own pickableFilter. */
	pickableFilter?: (item: UmbMediaItemModel) => boolean;
}

/**
 * Looks up media and decides which items a given picker may receive.
 * Lookups made in the same tick are batched into one request.
 */
export class MediaRulesController extends UmbControllerBase {
	#itemRepository = new UmbMediaItemRepository(this);
	#treeRepository?: UmbMediaTreeRepository;
	#pending = new Map<string, Array<(item: UmbMediaItemModel | undefined) => void>>();
	#scheduled = false;
	#ancestorCache = new Map<string, Promise<Array<string>>>();

	/** Returns the media item for each key (undefined when missing / not accessible). */
	requestItem(key: string): Promise<UmbMediaItemModel | undefined> {
		return new Promise((resolve) => {
			const list = this.#pending.get(key) ?? [];
			list.push(resolve);
			this.#pending.set(key, list);
			if (!this.#scheduled) {
				this.#scheduled = true;
				queueMicrotask(() => this.#flush());
			}
		});
	}

	async #flush() {
		this.#scheduled = false;
		const batch = new Map(this.#pending);
		this.#pending.clear();
		const keys = [...batch.keys()];
		let items: Array<UmbMediaItemModel> = [];
		try {
			for (let i = 0; i < keys.length; i += MAX_ITEMS) {
				const { data } = await this.#itemRepository.requestItems(keys.slice(i, i + MAX_ITEMS));
				items = items.concat(data ?? []);
			}
		} catch {
			/* treat as not found */
		}
		for (const [key, resolvers] of batch) {
			const item = items.find((x) => x.unique?.toLowerCase() === key);
			resolvers.forEach((resolve) => resolve(item));
		}
	}

	async #isWithinStartNode(mediaKey: string, startNodeId: string): Promise<boolean> {
		const start = startNodeId.toLowerCase();
		if (mediaKey === start) return true;
		let ancestors = this.#ancestorCache.get(mediaKey);
		if (!ancestors) {
			this.#treeRepository ??= new UmbMediaTreeRepository(this);
			ancestors = this.#treeRepository
				.requestTreeItemAncestors({ treeItem: { unique: mediaKey, entityType: UMB_MEDIA_ENTITY_TYPE } })
				.then(({ data }) => (data ?? []).map((x) => String(x.unique).toLowerCase()))
				.catch(() => []);
			this.#ancestorCache.set(mediaKey, ancestors);
		}
		return (await ancestors).includes(start);
	}

	/** True if the media exists, isn't trashed and satisfies the picker's rules. Never throws. */
	async isAllowed(item: UmbMediaItemModel | undefined, rules: MediaPickerRules): Promise<boolean> {
		try {
			if (!item || item.isTrashed) return false;
			if (rules.allowedTypes.length && !rules.allowedTypes.includes(item.mediaType?.unique)) return false;
			if (rules.pickableFilter && !rules.pickableFilter(item)) return false;
			if (rules.startNodeId && !(await this.#isWithinStartNode(item.unique.toLowerCase(), rules.startNodeId))) {
				return false;
			}
			return true;
		} catch {
			return false;
		}
	}

	/** Filters keys down to media this picker may receive, keeping order. */
	async filterAllowed(keys: Array<string>, rules: MediaPickerRules): Promise<Array<UmbMediaItemModel>> {
		const items = await Promise.all(keys.map((k) => this.requestItem(k)));
		const allowed = await Promise.all(items.map((item) => this.isAllowed(item, rules)));
		return items.filter((item, i): item is UmbMediaItemModel => allowed[i] && !!item);
	}
}
