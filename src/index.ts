import {
	type AuthorBlogMutationInput,
	type AuthorBlogPostMutationInput,
	type AuthorChapterCreateInput,
	type AuthorChapterPublishInput,
	type AuthorChapterRemoveInput,
	type AuthorChapterRenameInput,
	type AuthorChapterReorderInput,
	type AuthorComicChapterCreateInput,
	type AuthorComicCreateInput,
	type AuthorComicLayerCreateInput,
	type AuthorDraftSaveInput,
	type AuthorEncyclopediaEntryCreateInput,
	type AuthorEncyclopediaEntryReleaseInput,
	type AuthorEncyclopediaEntryTranslationInput,
	type AuthorReadingListSaveInput,
	type AuthorSeriesSaveInput,
	type AuthorStoryCreateInput,
	type AuthorUniverseCreateInput,
	LuAddComicPagesDocument,
	type LuAddComicPagesMutation,
	type LuAddComicPagesMutationVariables,
	LuBlogMenusDocument,
	type LuBlogMenusQuery,
	type LuBlogMenusQueryVariables,
	LuBlogPagesDocument,
	type LuBlogPagesQuery,
	type LuBlogPagesQueryVariables,
	LuBlogPostDocument,
	type LuBlogPostQuery,
	type LuBlogPostQueryVariables,
	LuBlogPostsDocument,
	type LuBlogPostsQuery,
	type LuBlogPostsQueryVariables,
	LuBlogsDocument,
	type LuBlogsQuery,
	LuCreateUniverseBlogDocument,
	type LuCreateUniverseBlogMutation,
	type LuCreateUniverseBlogMutationVariables,
	LuChaptersDocument,
	type LuChaptersQuery,
	type LuChaptersQueryVariables,
	LuComicChaptersDocument,
	type LuComicChaptersQuery,
	type LuComicChaptersQueryVariables,
	LuComicDocument,
	LuComicPagesDocument,
	type LuComicPagesQuery,
	type LuComicPagesQueryVariables,
	type LuComicQuery,
	type LuComicQueryVariables,
	LuComicsDocument,
	type LuComicsQuery,
	type LuComicsQueryVariables,
	LuCreateChapterDocument,
	type LuCreateChapterMutation,
	LuCreateComicChapterDocument,
	type LuCreateComicChapterMutation,
	LuCreateComicDocument,
	LuCreateComicLayerDocument,
	type LuCreateComicLayerMutation,
	type LuCreateComicMutation,
	LuCreateEncyclopediaEntryDocument,
	type LuCreateEncyclopediaEntryMutation,
	LuCreateStoryDocument,
	type LuCreateStoryMutation,
	LuCreateUniverseDocument,
	type LuCreateUniverseMutation,
	LuCreateUniverseTranslationDocument,
	type LuCreateUniverseTranslationMutation,
	type LuCreateUniverseTranslationMutationVariables,
	LuDeleteEncyclopediaEntryDocument,
	type LuDeleteEncyclopediaEntryMutation,
	type LuDeleteEncyclopediaEntryMutationVariables,
	LuDraftDocument,
	type LuDraftQuery,
	type LuDraftQueryVariables,
	LuDraftRecoveryDocument,
	type LuDraftRecoveryQuery,
	type LuDraftRecoveryQueryVariables,
	LuEncyclopediaEntriesDocument,
	type LuEncyclopediaEntriesQuery,
	type LuEncyclopediaEntriesQueryVariables,
	LuEncyclopediaEntryDocument,
	type LuEncyclopediaEntryQuery,
	type LuEncyclopediaEntryQueryVariables,
	LuIdentityDocument,
	type LuIdentityQuery,
	LuImagePolicyDocument,
	type LuImagePolicyQuery,
	LuMutateBlogDocument,
	type LuMutateBlogMutation,
	LuMutateBlogPostDocument,
	type LuMutateBlogPostMutation,
	LuProfileDocument,
	type LuProfileQuery,
	LuPublishChapterDocument,
	type LuPublishChapterMutation,
	LuPublishComicChapterDocument,
	type LuPublishComicChapterMutation,
	type LuPublishComicChapterMutationVariables,
	LuPublishEncyclopediaEntryDocument,
	type LuPublishEncyclopediaEntryMutation,
	LuReadingListsDocument,
	type LuReadingListsQuery,
	type LuReadingListsQueryVariables,
	LuRemoveChapterDocument,
	type LuRemoveChapterMutation,
	LuRemoveComicChapterDocument,
	type LuRemoveComicChapterMutation,
	type LuRemoveComicChapterMutationVariables,
	LuRemoveComicLayerDocument,
	type LuRemoveComicLayerMutation,
	type LuRemoveComicLayerMutationVariables,
	LuRemoveComicPageDocument,
	type LuRemoveComicPageMutation,
	type LuRemoveComicPageMutationVariables,
	LuRenameChapterDocument,
	type LuRenameChapterMutation,
	LuReorderChaptersDocument,
	type LuReorderChaptersMutation,
	LuReorderComicChaptersDocument,
	type LuReorderComicChaptersMutation,
	type LuReorderComicChaptersMutationVariables,
	LuReorderComicPagesDocument,
	type LuReorderComicPagesMutation,
	type LuReorderComicPagesMutationVariables,
	LuReplaceComicPageImageDocument,
	type LuReplaceComicPageImageMutation,
	type LuReplaceComicPageImageMutationVariables,
	LuSaveDraftDocument,
	type LuSaveDraftMutation,
	LuSaveReadingListDocument,
	type LuSaveReadingListMutation,
	LuSaveSeriesDocument,
	type LuSaveSeriesMutation,
	LuSeriesDocument,
	type LuSeriesQuery,
	type LuSeriesQueryVariables,
	LuSetEncyclopediaEntryPublicationDocument,
	type LuSetEncyclopediaEntryPublicationMutation,
	type LuSetEncyclopediaEntryPublicationMutationVariables,
	LuSetStoryVisibilityDocument,
	type LuSetStoryVisibilityMutation,
	type LuSetStoryVisibilityMutationVariables,
	LuStoriesDocument,
	type LuStoriesQuery,
	type LuStoriesQueryVariables,
	LuStoryCreationOptionsDocument,
	type LuStoryCreationOptionsQuery,
	LuStoryDocument,
	type LuStoryQuery,
	type LuStoryQueryVariables,
	LuStoryNotesDocument,
	type LuStoryNotesQuery,
	type LuStoryNotesQueryVariables,
	LuTranslateEncyclopediaEntryDocument,
	type LuTranslateEncyclopediaEntryMutation,
	LuUniverseDocument,
	type LuUniverseQuery,
	type LuUniverseQueryVariables,
	LuUniverseNotesDocument,
	type LuUniverseNotesQuery,
	type LuUniverseNotesQueryVariables,
	LuUniversesDocument,
	type LuUniversesQuery,
	type LuUniversesQueryVariables,
	LuUpdateComicChapterDocument,
	type LuUpdateComicChapterMutation,
	type LuUpdateComicChapterMutationVariables,
	LuUpdateComicDocument,
	LuUpdateComicLayerDocument,
	type LuUpdateComicLayerMutation,
	type LuUpdateComicLayerMutationVariables,
	type LuUpdateComicMutation,
	type LuUpdateComicMutationVariables,
	LuUpdateComicPageDocument,
	type LuUpdateComicPageMutation,
	type LuUpdateComicPageMutationVariables,
	LuUpdateEncyclopediaEntryDocument,
	type LuUpdateEncyclopediaEntryMutation,
	type LuUpdateEncyclopediaEntryMutationVariables,
	LuUpdateStoryDocument,
	type LuUpdateStoryMutation,
	type LuUpdateStoryMutationVariables,
	LuUpdateStoryNotesDocument,
	type LuUpdateStoryNotesMutation,
	type LuUpdateStoryNotesMutationVariables,
	LuUpdateUniverseDocument,
	type LuUpdateUniverseMutation,
	type LuUpdateUniverseMutationVariables,
	LuUpdateUniverseNotesDocument,
	type LuUpdateUniverseNotesMutation,
	type LuUpdateUniverseNotesMutationVariables,
	LuUpdateUniverseTranslationDocument,
	type LuUpdateUniverseTranslationMutation,
	type LuUpdateUniverseTranslationMutationVariables,
	LuValidateDraftDocument,
	type LuValidateDraftQuery,
} from './generated.js'

export type * from './generated.js'
export type { JsonValue } from './json.js'

import type { ImagePolicy, ImagePurpose } from './imagePolicy.js'

export {
	IMAGE_POLICY,
	type ImagePolicy,
	type ImagePurpose,
} from './imagePolicy.js'
export type ImageUploadInput = {
	bytes: Uint8Array
	purpose: ImagePurpose
	targetId: string
	operationId: string
	policyVersion: string
	type: string
}
export type UploadedImage = {
	fileId: string
	/** Public URL; omitted for secure comic pages. */
	url?: string
	purpose: ImagePurpose
	targetId: string
	width: number
	height: number
	size: number
	type: string
	sha256: string
	policyVersion: string
	/** Comic pages only. A `secure` page is served to readers through the media gate and has no `url`. */
	storageMode?: 'open' | 'secure'
}
type Transfer = {
	endpoint: URL
	type: string
	bytes: Uint8Array
	/** A REST route answering `{ error }` or its JSON result instead of GraphQL. */
	rest?: true
}

export class LiteraryUniverseApiError extends Error {
	constructor(
		public readonly code: string,
		message: string,
		public readonly requestId?: string,
		public readonly status?: number,
		public readonly retryAfterSeconds?: number,
		/** With VERSION_CONFLICT: the revision the resource is at now. */
		public readonly currentRevision?: number,
		/** With CONFLICT: the resource already holding the name. */
		public readonly resourceId?: string,
		/** With BAD_USER_INPUT on list saves, the submitted stories to remove. */
		public readonly unavailableStoryIds?: readonly string[],
	) {
		super(message)
		this.name = 'LiteraryUniverseApiError'
	}
}
export type RequestOptions = { signal?: AbortSignal; timeoutMs?: number }
export type CredentialProvider = (
	signal: AbortSignal,
) =>
	| { kind: 'api-key'; token: string }
	| Promise<{ kind: 'api-key'; token: string }>
export type ClientOptions = {
	baseUrl: string
	token?: string
	credentials?: CredentialProvider
	clientName?: string
	fetch?: typeof globalThis.fetch
	timeoutMs?: number
	maxRetries?: number
	allowInsecureHttp?: boolean
}
type Result<T extends { result: unknown }> = NonNullable<T['result']>
type Envelope = {
	data?: { result?: unknown }
	errors?: {
		message?: string
		extensions?: {
			code?: string
			requestId?: string
			currentRevision?: number
			entryId?: string
			unavailableStoryIds?: unknown
		}
	}[]
	extensions?: { requestId?: string }
}
const MAX_RESPONSE_BYTES = 16 * 1024 * 1024

export class LiteraryUniverseClient {
	private readonly endpoint: URL
	readonly #token?: string
	readonly #credentials?: CredentialProvider
	private readonly fetcher: typeof globalThis.fetch
	private readonly timeoutMs: number
	private readonly maxRetries: number
	private readonly clientName?: string

	constructor(options: ClientOptions) {
		const invalid = () =>
			new LiteraryUniverseApiError(
				'INVALID_CONFIGURATION',
				'Provide a deployment base URL and an API token',
			)
		let base: URL
		try {
			base = new URL(options.baseUrl)
		} catch {
			throw invalid()
		}
		if (
			!['http:', 'https:'].includes(base.protocol) ||
			base.username ||
			base.password ||
			base.search ||
			base.hash
		)
			throw invalid()
		if (
			base.protocol === 'http:' &&
			!['localhost', '127.0.0.1', '[::1]'].includes(base.hostname) &&
			!options.allowInsecureHttp
		) {
			throw new LiteraryUniverseApiError(
				'INVALID_CONFIGURATION',
				'Use HTTPS or explicitly allow HTTP for this deployment',
			)
		}
		if (
			options.credentials
				? typeof options.credentials !== 'function' ||
					options.token !== undefined
				: typeof options.token !== 'string' ||
					!/^[\x21-\x7e]+$/.test(options.token)
		)
			throw invalid()
		this.endpoint = new URL(
			`${base.origin}${base.pathname.replace(/\/+$/, '')}/graphql`,
		)
		this.#token = options.token
		this.#credentials = options.credentials
		this.clientName = options.clientName
			?.replace(/lu_(?:live|test|dev)_[a-zA-Z0-9_-]+/gi, 'redacted')
			.replace(/[^a-zA-Z0-9 ._/-]/g, '')
			.slice(0, 100)
		// Native fetch throws "Illegal invocation" when called as a method of this client.
		const fetcher = options.fetch ?? globalThis.fetch
		this.fetcher = (input, init) => fetcher(input, init)
		this.timeoutMs = options.timeoutMs ?? 30_000
		this.maxRetries = options.maxRetries ?? 0
		if (
			!Number.isInteger(this.maxRetries) ||
			this.maxRetries < 0 ||
			this.maxRetries > 2 ||
			!Number.isFinite(this.timeoutMs) ||
			this.timeoutMs < 1 ||
			this.timeoutMs > 120_000
		)
			throw new LiteraryUniverseApiError(
				'INVALID_CONFIGURATION',
				'Timeout must be between 1 and 120000 milliseconds and retries between 0 and 2',
			)
	}

	storyCreationOptions(options?: RequestOptions) {
		return this.read<LuStoryCreationOptionsQuery>(
			LuStoryCreationOptionsDocument,
			'LuStoryCreationOptions',
			{},
			options,
		)
	}
	/** Creation is not retried: on a lost response, look up the chosen slug with `universes` first. */
	createUniverse(input: AuthorUniverseCreateInput, options?: RequestOptions) {
		return this.read<LuCreateUniverseMutation>(
			LuCreateUniverseDocument,
			'LuCreateUniverse',
			{ input },
			options,
			undefined,
			0,
		)
	}
	/** Creation is not retried: on a lost response, look up the chosen slug first. */
	createStory(input: AuthorStoryCreateInput, options?: RequestOptions) {
		return this.read<LuCreateStoryMutation>(
			LuCreateStoryDocument,
			'LuCreateStory',
			{ input },
			options,
			undefined,
			0,
		)
	}
	identity(options?: RequestOptions) {
		return this.read<LuIdentityQuery>(
			LuIdentityDocument,
			'LuIdentity',
			{},
			options,
		)
	}
	profile(options?: RequestOptions) {
		return this.read<LuProfileQuery>(
			LuProfileDocument,
			'LuProfile',
			{},
			options,
		)
	}
	stories(input: LuStoriesQueryVariables = {}, options?: RequestOptions) {
		return this.read<LuStoriesQuery>(
			LuStoriesDocument,
			'LuStories',
			input,
			options,
		)
	}
	story(input: LuStoryQueryVariables, options?: RequestOptions) {
		return this.read<LuStoryQuery>(LuStoryDocument, 'LuStory', input, options)
	}
	universes(input: LuUniversesQueryVariables = {}, options?: RequestOptions) {
		return this.read<LuUniversesQuery>(
			LuUniversesDocument,
			'LuUniverses',
			input,
			options,
		)
	}
	universe(input: LuUniverseQueryVariables, options?: RequestOptions) {
		return this.read<LuUniverseQuery>(
			LuUniverseDocument,
			'LuUniverse',
			input,
			options,
		)
	}
	chapters(input: LuChaptersQueryVariables, options?: RequestOptions) {
		return this.read<LuChaptersQuery>(
			LuChaptersDocument,
			'LuChapters',
			input,
			options,
		)
	}
	draft(input: LuDraftQueryVariables, options?: RequestOptions) {
		return this.read<LuDraftQuery>(LuDraftDocument, 'LuDraft', input, options)
	}
	/** Opens a language for a universe; returns the existing one when it is already open. */
	createUniverseTranslation(
		input: LuCreateUniverseTranslationMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuCreateUniverseTranslationMutation>(
			LuCreateUniverseTranslationDocument,
			'LuCreateUniverseTranslation',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Fails with VERSION_CONFLICT and `currentRevision` when expectedRevision is stale. */
	updateUniverseTranslation(
		input: LuUpdateUniverseTranslationMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateUniverseTranslationMutation>(
			LuUpdateUniverseTranslationDocument,
			'LuUpdateUniverseTranslation',
			input,
			options,
			undefined,
			0,
		)
	}

	/** Changes a story's details; only the given fields change. */
	updateStory(input: LuUpdateStoryMutationVariables, options?: RequestOptions) {
		return this.read<LuUpdateStoryMutation>(
			LuUpdateStoryDocument,
			'LuUpdateStory',
			input,
			options,
		)
	}
	/** A story's overview notes as Markdown; `notes` is null without edit rights on the story. */
	storyNotes(input: LuStoryNotesQueryVariables, options?: RequestOptions) {
		return this.read<LuStoryNotesQuery>(
			LuStoryNotesDocument,
			'LuStoryNotes',
			input,
			options,
		)
	}
	/** Changes the given overview notes; a note sent back as read stays as stored. */
	updateStoryNotes(
		input: LuUpdateStoryNotesMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateStoryNotesMutation>(
			LuUpdateStoryNotesDocument,
			'LuUpdateStoryNotes',
			input,
			options,
		)
	}
	/** A universe's notes as Markdown; `notes` is null for a caller who does not read its drafts. */
	universeNotes(
		input: LuUniverseNotesQueryVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUniverseNotesQuery>(
			LuUniverseNotesDocument,
			'LuUniverseNotes',
			input,
			options,
		)
	}
	/** Changes the given universe notes; a note sent back as read stays as stored. */
	updateUniverseNotes(
		input: LuUpdateUniverseNotesMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateUniverseNotesMutation>(
			LuUpdateUniverseNotesDocument,
			'LuUpdateUniverseNotes',
			input,
			options,
		)
	}
	/** Hides a published story from readers (`PRIVATE`) or shows it again (`PUBLIC`). */
	setStoryVisibility(
		input: LuSetStoryVisibilityMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuSetStoryVisibilityMutation>(
			LuSetStoryVisibilityDocument,
			'LuSetStoryVisibility',
			input,
			options,
		)
	}
	renameChapter(input: AuthorChapterRenameInput, options?: RequestOptions) {
		return this.read<LuRenameChapterMutation>(
			LuRenameChapterDocument,
			'LuRenameChapter',
			{ input },
			options,
		)
	}
	/** Removes a chapter never published and renumbers the rest. Not retried: a repeat finds nothing to remove. */
	removeChapter(input: AuthorChapterRemoveInput, options?: RequestOptions) {
		return this.read<LuRemoveChapterMutation>(
			LuRemoveChapterDocument,
			'LuRemoveChapter',
			{ input },
			options,
			undefined,
			0,
		)
	}
	/** Puts every chapter of a story in the given order. */
	reorderChapters(input: AuthorChapterReorderInput, options?: RequestOptions) {
		return this.read<LuReorderChaptersMutation>(
			LuReorderChaptersDocument,
			'LuReorderChapters',
			{ input },
			options,
		)
	}
	updateUniverse(
		input: LuUpdateUniverseMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateUniverseMutation>(
			LuUpdateUniverseDocument,
			'LuUpdateUniverse',
			input,
			options,
		)
	}
	encyclopediaEntries(
		input: LuEncyclopediaEntriesQueryVariables,
		options?: RequestOptions,
	) {
		return this.read<LuEncyclopediaEntriesQuery>(
			LuEncyclopediaEntriesDocument,
			'LuEncyclopediaEntries',
			input,
			options,
		)
	}
	encyclopediaEntry(
		input: LuEncyclopediaEntryQueryVariables,
		options?: RequestOptions,
	) {
		return this.read<LuEncyclopediaEntryQuery>(
			LuEncyclopediaEntryDocument,
			'LuEncyclopediaEntry',
			input,
			options,
		)
	}
	/** Adds a draft entry. Fails with CONFLICT and `resourceId` when the name is taken; not retried. */
	createEncyclopediaEntry(
		input: AuthorEncyclopediaEntryCreateInput,
		options?: RequestOptions,
	) {
		return this.read<LuCreateEncyclopediaEntryMutation>(
			LuCreateEncyclopediaEntryDocument,
			'LuCreateEncyclopediaEntry',
			{ input },
			options,
			undefined,
			0,
		)
	}
	updateEncyclopediaEntry(
		input: LuUpdateEncyclopediaEntryMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateEncyclopediaEntryMutation>(
			LuUpdateEncyclopediaEntryDocument,
			'LuUpdateEncyclopediaEntry',
			input,
			options,
		)
	}
	translateEncyclopediaEntry(
		input: AuthorEncyclopediaEntryTranslationInput,
		options?: RequestOptions,
	) {
		return this.read<LuTranslateEncyclopediaEntryMutation>(
			LuTranslateEncyclopediaEntryDocument,
			'LuTranslateEncyclopediaEntry',
			{ input },
			options,
		)
	}
	/**
	 * Releases one edition of an entry to beta readers or everyone. Fails with
	 * VERSION_CONFLICT when the edition changed since `expectedVersion`; a retry
	 * with the same `operationId` answers with the first release.
	 */
	publishEncyclopediaEntry(
		input: AuthorEncyclopediaEntryReleaseInput,
		options?: RequestOptions,
	) {
		return this.read<LuPublishEncyclopediaEntryMutation>(
			LuPublishEncyclopediaEntryDocument,
			'LuPublishEncyclopediaEntry',
			{ input },
			options,
		)
	}
	/** Releases the entry and every translation to readers, or takes it back to a draft. */
	setEncyclopediaEntryPublication(
		input: LuSetEncyclopediaEntryPublicationMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuSetEncyclopediaEntryPublicationMutation>(
			LuSetEncyclopediaEntryPublicationDocument,
			'LuSetEncyclopediaEntryPublication',
			input,
			options,
		)
	}
	/** Not retried: a repeat finds nothing to delete. */
	deleteEncyclopediaEntry(
		input: LuDeleteEncyclopediaEntryMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuDeleteEncyclopediaEntryMutation>(
			LuDeleteEncyclopediaEntryDocument,
			'LuDeleteEncyclopediaEntry',
			input,
			options,
			undefined,
			0,
		)
	}
	readingLists(input: LuReadingListsQueryVariables, options?: RequestOptions) {
		return this.read<LuReadingListsQuery>(
			LuReadingListsDocument,
			'LuReadingLists',
			input,
			options,
		)
	}
	saveReadingList(input: AuthorReadingListSaveInput, options?: RequestOptions) {
		return this.read<LuSaveReadingListMutation>(
			LuSaveReadingListDocument,
			'LuSaveReadingList',
			{ input },
			options,
			undefined,
			0,
		)
	}
	series(input: LuSeriesQueryVariables, options?: RequestOptions) {
		return this.read<LuSeriesQuery>(
			LuSeriesDocument,
			'LuSeries',
			input,
			options,
		)
	}
	/** Fails with VERSION_CONFLICT when the series changed since `expectedVersion`. */
	saveSeries(input: AuthorSeriesSaveInput, options?: RequestOptions) {
		return this.read<LuSaveSeriesMutation>(
			LuSaveSeriesDocument,
			'LuSaveSeries',
			{ input },
			options,
			undefined,
			0,
		)
	}

	/** Comics, manga and webtoons you create on, paginated by `pageInfo.endCursor`. */
	comics(input: LuComicsQueryVariables = {}, options?: RequestOptions) {
		return this.read<LuComicsQuery>(
			LuComicsDocument,
			'LuComics',
			input,
			options,
		)
	}
	comic(input: LuComicQueryVariables, options?: RequestOptions) {
		return this.read<LuComicQuery>(LuComicDocument, 'LuComic', input, options)
	}
	/** Original chapters and translation editions, in reading order. */
	comicChapters(
		input: LuComicChaptersQueryVariables,
		options?: RequestOptions,
	) {
		return this.read<LuComicChaptersQuery>(
			LuComicChaptersDocument,
			'LuComicChapters',
			input,
			options,
		)
	}
	/** A chapter's draft pages in order, with their layers. */
	comicPages(input: LuComicPagesQueryVariables, options?: RequestOptions) {
		return this.read<LuComicPagesQuery>(
			LuComicPagesDocument,
			'LuComicPages',
			input,
			options,
		)
	}
	/** Creates a draft comic. Not retried: a repeat creates another comic. */
	createComic(input: AuthorComicCreateInput, options?: RequestOptions) {
		return this.read<LuCreateComicMutation>(
			LuCreateComicDocument,
			'LuCreateComic',
			{ input },
			options,
			undefined,
			0,
		)
	}
	/** Changes the given fields of a comic. */
	updateComic(input: LuUpdateComicMutationVariables, options?: RequestOptions) {
		return this.read<LuUpdateComicMutation>(
			LuUpdateComicDocument,
			'LuUpdateComic',
			input,
			options,
		)
	}
	/** Appends a draft chapter. Not retried: a repeat appends another. */
	createComicChapter(
		input: AuthorComicChapterCreateInput,
		options?: RequestOptions,
	) {
		return this.read<LuCreateComicChapterMutation>(
			LuCreateComicChapterDocument,
			'LuCreateComicChapter',
			{ input },
			options,
			undefined,
			0,
		)
	}
	updateComicChapter(
		input: LuUpdateComicChapterMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateComicChapterMutation>(
			LuUpdateComicChapterDocument,
			'LuUpdateComicChapter',
			input,
			options,
		)
	}
	/** Puts every original chapter of a comic in the given order. */
	reorderComicChapters(
		input: LuReorderComicChaptersMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuReorderComicChaptersMutation>(
			LuReorderComicChaptersDocument,
			'LuReorderComicChapters',
			input,
			options,
		)
	}
	/** Removes a chapter that never went live. Not retried. */
	removeComicChapter(
		input: LuRemoveComicChapterMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuRemoveComicChapterMutation>(
			LuRemoveComicChapterDocument,
			'LuRemoveComicChapter',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Appends `comic-page-art` uploads of a chapter as its pages, in order. Not retried: a repeat appends them again. */
	addComicPages(
		input: LuAddComicPagesMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuAddComicPagesMutation>(
			LuAddComicPagesDocument,
			'LuAddComicPages',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Sets a page's alt text. */
	updateComicPage(
		input: LuUpdateComicPageMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateComicPageMutation>(
			LuUpdateComicPageDocument,
			'LuUpdateComicPage',
			input,
			options,
		)
	}
	/** Swaps a page's art for another `comic-page-art` upload of its chapter. Not retried: the upload is consumed. */
	replaceComicPageImage(
		input: LuReplaceComicPageImageMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuReplaceComicPageImageMutation>(
			LuReplaceComicPageImageDocument,
			'LuReplaceComicPageImage',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Puts every page of a chapter in the given order. */
	reorderComicPages(
		input: LuReorderComicPagesMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuReorderComicPagesMutation>(
			LuReorderComicPagesDocument,
			'LuReorderComicPages',
			input,
			options,
		)
	}
	/** Not retried: a repeat finds nothing to remove. */
	removeComicPage(
		input: LuRemoveComicPageMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuRemoveComicPageMutation>(
			LuRemoveComicPageDocument,
			'LuRemoveComicPage',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Adds a text, sfx or encyclopedia layer of positioned items to a page. Not retried. */
	createComicLayer(
		input: AuthorComicLayerCreateInput,
		options?: RequestOptions,
	) {
		return this.read<LuCreateComicLayerMutation>(
			LuCreateComicLayerDocument,
			'LuCreateComicLayer',
			{ input },
			options,
			undefined,
			0,
		)
	}
	/** Replaces a layer's items and/or changes its order. */
	updateComicLayer(
		input: LuUpdateComicLayerMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuUpdateComicLayerMutation>(
			LuUpdateComicLayerDocument,
			'LuUpdateComicLayer',
			input,
			options,
		)
	}
	/** Not retried: a repeat finds nothing to remove. */
	removeComicLayer(
		input: LuRemoveComicLayerMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuRemoveComicLayerMutation>(
			LuRemoveComicLayerDocument,
			'LuRemoveComicLayer',
			input,
			options,
			undefined,
			0,
		)
	}
	/** Publishes, schedules (`publishAt`) or beta-releases (`audience: 'BETA'`) a chapter. Not retried. */
	publishComicChapter(
		input: LuPublishComicChapterMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuPublishComicChapterMutation>(
			LuPublishComicChapterDocument,
			'LuPublishComicChapter',
			input,
			options,
			undefined,
			0,
		)
	}

	saveDraft(input: AuthorDraftSaveInput, options?: RequestOptions) {
		return this.read<LuSaveDraftMutation>(
			LuSaveDraftDocument,
			'LuSaveDraft',
			{ input },
			options,
		)
	}

	blogPages(input: LuBlogPagesQueryVariables, options?: RequestOptions) {
		return this.read<LuBlogPagesQuery>(
			LuBlogPagesDocument,
			'LuBlogPages',
			input,
			options,
		)
	}

	blogMenus(input: LuBlogMenusQueryVariables, options?: RequestOptions) {
		return this.read<LuBlogMenusQuery>(
			LuBlogMenusDocument,
			'LuBlogMenus',
			input,
			options,
		)
	}

	mutateBlog(input: AuthorBlogMutationInput, options?: RequestOptions) {
		return this.read<LuMutateBlogMutation>(
			LuMutateBlogDocument,
			'LuMutateBlog',
			{ input },
			options,
		)
	}

	blogs(options?: RequestOptions) {
		return this.read<LuBlogsQuery>(LuBlogsDocument, 'LuBlogs', {}, options)
	}

	/** Opens a universe's blog; a universe that has one returns it, so a retry is safe. */
	createUniverseBlog(
		input: LuCreateUniverseBlogMutationVariables,
		options?: RequestOptions,
	) {
		return this.read<LuCreateUniverseBlogMutation>(
			LuCreateUniverseBlogDocument,
			'LuCreateUniverseBlog',
			input,
			options,
		)
	}

	blogPosts(input: LuBlogPostsQueryVariables, options?: RequestOptions) {
		return this.read<LuBlogPostsQuery>(
			LuBlogPostsDocument,
			'LuBlogPosts',
			input,
			options,
		)
	}

	blogPost(input: LuBlogPostQueryVariables, options?: RequestOptions) {
		return this.read<LuBlogPostQuery>(
			LuBlogPostDocument,
			'LuBlogPost',
			input,
			options,
		)
	}

	mutateBlogPost(
		input: AuthorBlogPostMutationInput,
		options?: RequestOptions,
	) {
		// No idempotency key: a retried create or publish could run twice.
		return this.read<LuMutateBlogPostMutation>(
			LuMutateBlogPostDocument,
			'LuMutateBlogPost',
			{ input },
			options,
			undefined,
			0,
		)
	}

	createChapter(input: AuthorChapterCreateInput, options?: RequestOptions) {
		return this.read<LuCreateChapterMutation>(
			LuCreateChapterDocument,
			'LuCreateChapter',
			{ input },
			options,
		)
	}

	publishChapter(input: AuthorChapterPublishInput, options?: RequestOptions) {
		return this.read<LuPublishChapterMutation>(
			LuPublishChapterDocument,
			'LuPublishChapter',
			{ input },
			options,
		)
	}

	validateDraft(input: AuthorDraftSaveInput, options?: RequestOptions) {
		return this.read<LuValidateDraftQuery>(
			LuValidateDraftDocument,
			'LuValidateDraft',
			{ input },
			options,
		)
	}

	draftRecovery(
		input: LuDraftRecoveryQueryVariables,
		options?: RequestOptions,
	) {
		return this.read<LuDraftRecoveryQuery>(
			LuDraftRecoveryDocument,
			'LuDraftRecovery',
			input,
			options,
		)
	}

	async imagePolicy(options?: RequestOptions): Promise<ImagePolicy> {
		return (await this.read<LuImagePolicyQuery>(
			LuImagePolicyDocument,
			'LuImagePolicy',
			{},
			options,
		)) as unknown as ImagePolicy
	}

	/** Upload an image asset; comic pages may be secure. Attaching it to content is a separate write. */
	uploadImage(input: ImageUploadInput, options?: RequestOptions) {
		const { bytes, type, purpose, targetId, operationId, policyVersion } = input
		const metadata = { purpose, targetId, operationId, policyVersion }
		if (purpose === 'story-cover' || purpose === 'universe-cover')
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				'Set covers with setCover',
			)
		if (!bytes.byteLength || bytes.byteLength > 5 * 1024 * 1024)
			throw new LiteraryUniverseApiError(
				'PAYLOAD_TOO_LARGE',
				'Image exceeds the upload byte ceiling',
			)
		const endpoint = new URL('api/author/images', new URL('.', this.endpoint))
		for (const [name, value] of Object.entries(metadata))
			endpoint.searchParams.set(name, value)
		return this.read<{ result: UploadedImage }>('', '', {}, options, {
			endpoint,
			type,
			bytes: new Uint8Array(bytes),
		})
	}

	/**
	 * Replace a story's, universe's or comic's cover. The server crops it to the cover
	 * shape and stores WebP; prepare it with prepareImage first to stay under 5 MB.
	 */
	async setCover(
		input: {
			kind: 'story' | 'universe' | 'comic'
			id: string
			bytes: Uint8Array
			/** image/jpeg, image/png or image/webp, as PreparedImage.type reports. */
			type: string
		},
		options?: RequestOptions,
	): Promise<{ url: string; handle: string; size: number }> {
		if (!input.bytes.byteLength || input.bytes.byteLength > 5 * 1024 * 1024)
			throw new LiteraryUniverseApiError(
				'PAYLOAD_TOO_LARGE',
				'Cover exceeds the upload byte ceiling',
			)
		const kind = { story: 'stories', universe: 'universes', comic: 'comics' }[
			input.kind
		]
		const endpoint = new URL(
			`api/${kind}/${encodeURIComponent(input.id)}/cover`,
			new URL('.', this.endpoint),
		)
		const { cover } = await this.read<{
			result: { cover: { url: string; handle: string; size: number } }
		}>('', '', {}, options, {
			endpoint,
			type: input.type,
			bytes: new Uint8Array(input.bytes),
			rest: true,
		})
		return cover
	}

	/**
	 * The bytes of an image the API named by URL, such as a cover or an entry
	 * image. Images are served from public storage, so the request carries no
	 * credential.
	 */
	async downloadImage(
		url: string,
		options: RequestOptions = {},
	): Promise<{ bytes: Uint8Array; type: string }> {
		let target: URL
		try {
			target = new URL(url, this.endpoint)
		} catch {
			throw new LiteraryUniverseApiError('BAD_USER_INPUT', 'Invalid image URL')
		}
		if (!['https:', 'http:'].includes(target.protocol))
			throw new LiteraryUniverseApiError('BAD_USER_INPUT', 'Invalid image URL')
		const timeout = AbortSignal.timeout(options.timeoutMs ?? this.timeoutMs)
		const signal = options.signal
			? AbortSignal.any([options.signal, timeout])
			: timeout
		let response: Response
		try {
			response = await this.fetcher(target, { signal, credentials: 'omit' })
		} catch {
			throw new LiteraryUniverseApiError(
				options.signal?.aborted
					? 'CANCELLED'
					: timeout.aborted
						? 'TIMEOUT'
						: 'NETWORK_ERROR',
				'Image download failed',
			)
		}
		if (!response.ok) {
			await response.body?.cancel().catch(() => {})
			throw new LiteraryUniverseApiError(
				response.status === 404 ? 'NOT_FOUND' : 'NETWORK_ERROR',
				`Image download failed with HTTP ${response.status}`,
				undefined,
				response.status,
			)
		}
		return {
			bytes: await readResponseBytes(response),
			type: (response.headers.get('content-type') ?? '').split(';')[0].trim(),
		}
	}

	private async read<T extends { result: unknown }>(
		query: string,
		operationName: string,
		variables: object,
		options: RequestOptions = {},
		transfer?: Transfer,
		maxRetries = this.maxRetries,
	): Promise<Result<T>> {
		const timeoutMs = options.timeoutMs ?? this.timeoutMs
		if (!Number.isFinite(timeoutMs) || timeoutMs < 1 || timeoutMs > 120_000)
			throw new LiteraryUniverseApiError(
				'INVALID_CONFIGURATION',
				'Timeout must be between 1 and 120000 milliseconds',
			)
		if (options.signal?.aborted)
			throw new LiteraryUniverseApiError('CANCELLED', 'API request cancelled')
		let body: string | Uint8Array
		try {
			body =
				transfer?.bytes ?? JSON.stringify({ query, operationName, variables })
		} catch {
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				'API input must be serializable JSON',
			)
		}
		const controller = new AbortController()
		let timedOut = false
		const abort = () => controller.abort()
		if (options.signal?.aborted) abort()
		options.signal?.addEventListener('abort', abort, { once: true })
		const timer = setTimeout(() => {
			if (!controller.signal.aborted) timedOut = true
			controller.abort()
		}, timeoutMs)
		try {
			for (let attempt = 0; ; attempt++) {
				try {
					return await this.request<T>(body, controller.signal, transfer)
				} catch (error) {
					if (controller.signal.aborted)
						throw new LiteraryUniverseApiError(
							timedOut ? 'TIMEOUT' : 'CANCELLED',
							timedOut ? 'API request timed out' : 'API request cancelled',
						)
					const failure =
						error instanceof LiteraryUniverseApiError
							? error
							: new LiteraryUniverseApiError(
									'NETWORK_ERROR',
									'API request failed',
								)
					const retryable = [
						'NETWORK_ERROR',
						'RATE_LIMITED',
						'SERVICE_UNAVAILABLE',
					].includes(failure.code)
					if (
						!retryable ||
						attempt >= maxRetries ||
						(failure.retryAfterSeconds ?? 0) > 10
					)
						throw failure
					const delay = Math.max(
						(failure.retryAfterSeconds ?? 0) * 1000,
						100 * 2 ** attempt,
					)
					await new Promise<void>((resolve, reject) => {
						const cancel = () => {
							clearTimeout(wait)
							reject(
								new LiteraryUniverseApiError(
									'CANCELLED',
									'API request cancelled',
								),
							)
						}
						const wait = setTimeout(() => {
							controller.signal.removeEventListener('abort', cancel)
							resolve()
						}, delay)
						controller.signal.addEventListener('abort', cancel, { once: true })
					})
				}
			}
		} catch (error) {
			if (controller.signal.aborted)
				throw new LiteraryUniverseApiError(
					timedOut ? 'TIMEOUT' : 'CANCELLED',
					timedOut ? 'API request timed out' : 'API request cancelled',
				)
			throw error
		} finally {
			clearTimeout(timer)
			options.signal?.removeEventListener('abort', abort)
		}
	}

	private async request<T extends { result: unknown }>(
		requestBody: string | Uint8Array,
		signal: AbortSignal,
		transfer?: Transfer,
	): Promise<Result<T>> {
		const token = await this.credential(signal)
		if (signal.aborted)
			throw new LiteraryUniverseApiError('CANCELLED', 'API request cancelled')
		const response = await this.fetcher(transfer?.endpoint ?? this.endpoint, {
			method: transfer?.rest ? 'PUT' : 'POST',
			headers: {
				Authorization: `Bearer ${token}`,
				'Content-Type': transfer?.type ?? 'application/json',
				...(this.clientName ? { 'X-LU-Client': this.clientName } : {}),
			},
			body: requestBody as BodyInit,
			signal,
			credentials: 'omit',
			redirect: 'manual',
		})
		const headerId = response.headers.get('x-request-id') ?? undefined
		if (
			response.type === 'opaqueredirect' ||
			(response.status >= 300 && response.status < 400)
		) {
			await response.body?.cancel().catch(() => {})
			const location = response.headers
				.get('location')
				?.replaceAll(token, '[redacted]')
				.slice(0, 200)
			throw new LiteraryUniverseApiError(
				'REDIRECTED',
				`The deployment redirected this request${location ? ` to ${location}` : ''}; use its final base URL`,
				headerId,
				response.status,
			)
		}
		const retryHeader = response.headers.get('retry-after')
		const retryAfter = retryHeader
			? /^\d+$/.test(retryHeader)
				? Number(retryHeader)
				: Math.max(0, Math.ceil((Date.parse(retryHeader) - Date.now()) / 1000))
			: undefined
		const body = await readResponseBytes(response, headerId)
		let envelope: Envelope | undefined
		try {
			envelope = JSON.parse(new TextDecoder().decode(body)) as Envelope
		} catch {
			/* Non-JSON HTTP failures still receive a typed status error. */
		}
		if (transfer?.rest && envelope)
			envelope = restEnvelope(envelope, response.status)
		const firstError = envelope?.errors?.[0]
		const requestId =
			firstError?.extensions?.requestId ??
			envelope?.extensions?.requestId ??
			headerId
		if (firstError || !response.ok) {
			const code =
				firstError?.extensions?.code ??
				(response.status === 401
					? 'UNAUTHENTICATED'
					: response.status === 403
						? 'FORBIDDEN'
						: response.status === 413
							? 'PAYLOAD_TOO_LARGE'
							: response.status === 429
								? 'RATE_LIMITED'
								: response.status === 503
									? 'SERVICE_UNAVAILABLE'
									: response.status >= 500
										? 'INTERNAL_SERVER_ERROR'
										: response.status === 400
											? 'BAD_USER_INPUT'
											: 'INVALID_RESPONSE')
			const message = String(firstError?.message ?? 'API request was rejected')
				.replaceAll(token, '[redacted]')
				.slice(0, 500)
			const currentRevision = firstError?.extensions?.currentRevision
			const ids = firstError?.extensions?.unavailableStoryIds
			const unavailableStoryIds =
				code === 'BAD_USER_INPUT' &&
				Array.isArray(ids) &&
				ids.length > 0 &&
				ids.length <= 200 &&
				ids.every(
					(id) =>
						typeof id === 'string' &&
						/^[23456789ABCDEFGHJKLMNPQRSTWXYZabcdefghijkmnopqrstuvwxyz]{17}$/.test(id) &&
						!id.includes(token),
				)
					? ids
					: undefined
			throw new LiteraryUniverseApiError(
				code,
				message,
				requestId,
				response.status,
				Number.isFinite(retryAfter) ? retryAfter : undefined,
				Number.isInteger(currentRevision) ? currentRevision : undefined,
				typeof firstError?.extensions?.entryId === 'string'
					? firstError.extensions.entryId
					: undefined,
				unavailableStoryIds,
			)
		}
		const result = envelope?.data?.result
		if (!result || typeof result !== 'object')
			throw new LiteraryUniverseApiError(
				'INVALID_RESPONSE',
				'API response does not contain the requested result',
				requestId,
				response.status,
			)
		return result as Result<T>
	}

	private async credential(signal: AbortSignal) {
		if (this.#token) return this.#token
		const credential = await providedCredential(this.#credentials, signal)
		if (
			credential?.kind !== 'api-key' ||
			typeof credential.token !== 'string' ||
			!/^[\x21-\x7e]+$/.test(credential.token)
		)
			throw new LiteraryUniverseApiError(
				'INVALID_CONFIGURATION',
				'Credential provider must return a valid API key',
			)
		return credential.token
	}
}

const tooLarge = (response: Response, requestId?: string) =>
	new LiteraryUniverseApiError(
		'PAYLOAD_TOO_LARGE',
		'API response exceeds the read size limit',
		requestId,
		response.status,
	)

/** Streams when the body has a reader; a polyfilled Response without one is read whole. */
async function readResponseBytes(response: Response, requestId?: string) {
	if (typeof response.body?.getReader !== 'function') {
		const whole = new Uint8Array(await response.arrayBuffer())
		if (whole.byteLength > MAX_RESPONSE_BYTES)
			throw tooLarge(response, requestId)
		return whole
	}
	const reader = response.body.getReader()
	let bytes = 0
	const chunks: Uint8Array[] = []
	try {
		while (true) {
			const chunk = await reader.read()
			if (chunk.done) break
			bytes += chunk.value.byteLength
			if (bytes > MAX_RESPONSE_BYTES) {
				await reader.cancel()
				throw tooLarge(response, requestId)
			}
			chunks.push(chunk.value)
		}
	} finally {
		reader.releaseLock()
	}
	const body = new Uint8Array(bytes)
	let offset = 0
	for (const chunk of chunks) {
		body.set(chunk, offset)
		offset += chunk.byteLength
	}
	return body
}

/** REST routes answer `{ error }`; a JSON 404 there is a missing resource, not a wrong mount. */
function restEnvelope(parsed: unknown, status: number): Envelope {
	const { error } = parsed as { error?: unknown }
	if (typeof error !== 'string') return { data: { result: parsed } }
	const code =
		status === 404 ? 'NOT_FOUND' : status === 415 ? 'BAD_USER_INPUT' : undefined
	return { errors: [{ message: error, extensions: { code } }] }
}

function providedCredential(
	provider: CredentialProvider | undefined,
	signal: AbortSignal,
) {
	return new Promise<Awaited<ReturnType<CredentialProvider>> | undefined>(
		(resolve, reject) => {
			const cancel = () =>
				reject(
					new LiteraryUniverseApiError('CANCELLED', 'API request cancelled'),
				)
			if (signal.aborted) return cancel()
			signal.addEventListener('abort', cancel, { once: true })
			Promise.resolve()
				.then(() => provider?.(signal))
				.then(resolve, reject)
				.finally(() => signal.removeEventListener('abort', cancel))
		},
	)
}
