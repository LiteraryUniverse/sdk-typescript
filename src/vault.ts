/**
 * Two-way sync between Literary Universe and a folder of Markdown notes, as
 * the CLI (`lu sync`) and the Obsidian plugin both run it. Notes carry their
 * sync state in `lu_*` frontmatter, so they can be renamed and moved; the
 * rules are the same everywhere:
 *
 * - Pull first, then push what changed locally.
 * - A note edited locally while its item changed on Literary Universe is
 *   kept; the server text is written beside it as `<name> (Literary
 *   Universe).md`, and the note is not pushed while that copy exists.
 * - Every write names the version it is based on, so a sync never replaces
 *   work saved on Literary Universe meanwhile.
 * - Deleting a note deletes nothing on Literary Universe; the next pull
 *   brings it back.
 * - New chapters and entries are notes with `lu_kind` and no `lu_id`.
 * - Covers and entry images are files beside their note. The note names each
 *   file and records where it lives online (`lu_images`), so an image missing
 *   here is fetched again and an image is never taken off Literary Universe
 *   by a sync.
 *
 * Only the files adapter touches storage, so this runs in Node, Bun and
 * Obsidian (desktop and mobile).
 */
import { IMAGE_POLICY } from './imagePolicy.js'
import {
	LiteraryUniverseApiError,
	type LiteraryUniverseClient,
} from './index.js'

/** Storage for the notes; paths are relative to the vault root with `/`. */
export type VaultFiles = {
	/** Every Markdown file under the root. */
	list(): Promise<string[]>
	read(path: string): Promise<string | undefined>
	/** Creates or replaces the file and any missing parent folders. */
	write(path: string, text: string): Promise<void>
	rename(from: string, to: string): Promise<void>
	exists(path: string): Promise<boolean>
	/** Image files; a host without both leaves images on Literary Universe. */
	readBytes?(path: string): Promise<Uint8Array | undefined>
	writeBytes?(path: string, bytes: Uint8Array): Promise<void>
}
/** An encyclopedia image fitted to what Literary Universe accepts, as the SDK's `prepareImage` returns it. */
export type VaultImagePreparer = (
	bytes: Uint8Array,
	purpose: 'encyclopedia-image',
) => Promise<{ bytes: Uint8Array; type: string; policyVersion: string }>
/** Frontmatter is YAML; the host supplies its parser (Obsidian's own, or the `yaml` package). */
export type Yaml = {
	parse(text: string): unknown
	stringify(value: unknown): string
}
export type VaultScope =
	/** A universe with its stories, encyclopedia, series and comics. */
	| { kind: 'universe'; universeId: string }
	/** One story at the root. */
	| { kind: 'story'; storyId: string }
	/** Every story you can write that belongs to no organization, one folder each under `folder`. */
	| { kind: 'workshop'; folder: string }
export type VaultConfig = {
	version: 1
	baseUrl: string
	scope: VaultScope
	/** Only this language's editions are synced when set. */
	language?: string
}
export type SyncReport = {
	created: string[]
	updated: string[]
	pushed: string[]
	conflicts: string[]
	failures: string[]
}
type Client = LiteraryUniverseClient
type Meta = Record<string, unknown>
type Note = { path: string; meta: Meta; body: string }
type Chapter = Awaited<ReturnType<Client['chapters']>>['nodes'][number]
type Entry = NonNullable<Awaited<ReturnType<Client['encyclopediaEntry']>>>
type Story = NonNullable<Awaited<ReturnType<Client['story']>>>
type Universe = NonNullable<Awaited<ReturnType<Client['universe']>>>

export const CONFIG_PATH = '.lu/vault.json'
export const CONFLICT_SUFFIX = ' (Literary Universe)'

/** The vault's scope, or undefined for a folder that is not one. */
export async function readVaultConfig(files: VaultFiles) {
	const text = await files.read(CONFIG_PATH)
	if (!text) return undefined
	const config = JSON.parse(text) as VaultConfig
	if (config.version !== 1 || !config.scope?.kind)
		throw new LiteraryUniverseApiError(
			'INVALID_PROJECT',
			`${CONFIG_PATH} is not a Literary Universe vault configuration`,
		)
	return config
}
export const writeVaultConfig = (files: VaultFiles, config: VaultConfig) =>
	files.write(CONFIG_PATH, `${JSON.stringify(config, null, 2)}\n`)

// --- Notes ---------------------------------------------------------------

export function splitNote(text: string, yaml: Yaml) {
	const match = /^---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/.exec(text)
	if (!match) return { meta: {} as Meta, body: text.trim() }
	const meta = (yaml.parse(match[1]) ?? {}) as Meta
	return {
		meta: typeof meta === 'object' && !Array.isArray(meta) ? meta : {},
		body: text.slice(match[0].length).trim(),
	}
}
const render = (yaml: Yaml, meta: Meta, body: string) => {
	const kept = Object.fromEntries(
		Object.entries(meta).filter(
			([, value]) =>
				value !== undefined &&
				value !== null &&
				!(Array.isArray(value) && !value.length) &&
				!(
					typeof value === 'object' &&
					!Array.isArray(value) &&
					!Object.keys(value).length
				),
		),
	)
	return `---\n${yaml.stringify(kept).trimEnd()}\n---\n\n${body.trim()}\n`
}

export async function sha256(content: string | Uint8Array) {
	const bytes = await crypto.subtle.digest(
		'SHA-256',
		(typeof content === 'string'
			? new TextEncoder().encode(content)
			: content) as BufferSource,
	)
	return Array.from(new Uint8Array(bytes), (b) =>
		b.toString(16).padStart(2, '0'),
	).join('')
}

/** A file or folder name valid on every platform Obsidian runs on. */
export function safeName(name: string, fallback: string) {
	const cleaned = name
		.replace(/[\\/:*?"<>|#^[\]\p{Cc}]/gu, ' ')
		.replace(/\s+/g, ' ')
		.replace(/^[\s.]+|[\s.]+$/g, '')
		.slice(0, 100)
		.trim()
	return cleaned || fallback
}
export const chapterFileName = (sequence: number, title: string) =>
	`${String(sequence).padStart(2, '0')} ${safeName(title, 'Untitled')}`

const dirname = (path: string) => path.split('/').slice(0, -1).join('/')
const basename = (path: string) =>
	(path.split('/').at(-1) ?? '').replace(/\.md$/, '')
const join = (...parts: string[]) => parts.filter(Boolean).join('/')
const str = (value: unknown) =>
	typeof value === 'string' ? value : value == null ? '' : String(value)
const list = (value: unknown) =>
	(Array.isArray(value) ? value : value ? [value] : []).map(str).filter(Boolean)
/** As a value hashes: an empty list or a missing value is no value, as the note writes it. */
const norm = (value: unknown) =>
	value === undefined || (Array.isArray(value) && !value.length) ? null : value
const link = (name: string) => `[[${name}]]`
const unlink = (value: unknown) =>
	str(value)
		.replace(/^\[\[|\]\]$/g, '')
		.split('|')[0]
		.trim()

// --- Images ---

/** What a note records of an image file it names: where it lives online and the bytes last synced. */
/** `was` is the digest of the file here while a newer online image waits to be fetched. */
type ImageState = { id?: string; url?: string; sha?: string; was?: string }
type OnlineImage = {
	/** The image field's title; the cover has none. */
	field?: string
	id?: string | null
	url: string
	aiModel?: string | null
}
const IMAGE_TYPES: Record<string, string> = {
	png: 'image/png',
	jpg: 'image/jpeg',
	jpeg: 'image/jpeg',
	webp: 'image/webp',
}
/** The type the bytes themselves show; Literary Universe checks them, not the name. */
const imageType = (bytes: Uint8Array) =>
	bytes[0] === 0x89 && bytes[1] === 0x50
		? 'image/png'
		: bytes[0] === 0xff && bytes[1] === 0xd8
			? 'image/jpeg'
			: bytes[0] === 0x52 && bytes[8] === 0x57
				? 'image/webp'
				: undefined
const extension = (name: string) =>
	/\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase() ?? ''
const imageStates = (meta: Meta) =>
	(meta.lu_images ?? {}) as Record<string, ImageState>
const imageFields = (meta: Meta) =>
	Object.entries((meta.images ?? {}) as Record<string, unknown>)
		.map(([title, file]) => [title, unlink(file)] as const)
		.filter(([, file]) => file)
const online = (state?: ImageState) => state?.id ?? state?.url
/** A file named alone sits beside its note; a path counts from the folder's root. */
const imagePath = (note: { path: string }, file: string) =>
	file.includes('/') ? file : join(dirname(note.path), file)
/** Names an image file anew wherever the note names it. */
function renameImage(meta: Meta, from: string, to: string) {
	const rekey = (value: unknown) =>
		value &&
		Object.fromEntries(
			Object.entries(value as Meta).map(([key, item]) => [
				key === from ? to : key,
				item,
			]),
		)
	if (unlink(meta.cover) === from) meta.cover = link(to)
	if (meta.images)
		meta.images = Object.fromEntries(
			Object.entries(meta.images as Meta).map(([title, file]) => [
				title,
				unlink(file) === from ? link(to) : file,
			]),
		)
	if (meta.ai_images) meta.ai_images = rekey(meta.ai_images)
	if (meta.lu_images) meta.lu_images = rekey(meta.lu_images)
}
/** The bytes last synced stay known while the file still holds the same online image. */
function keepSynced(meta: Meta, known: Record<string, ImageState>) {
	for (const [file, state] of Object.entries(imageStates(meta))) {
		const prior = known[file]
		if (prior?.sha && online(prior) === online(state)) state.sha = prior.sha
		// The file here still holds the image last synced: its digest stays, so
		// an edit made before the new one is fetched is not written over.
		else if (prior?.sha ?? prior?.was) state.was = prior.sha ?? prior.was
	}
}

/** Entry body: the summary, then a `## Title` section per text field. */
export function entryBody(
	summary: string | null,
	fields: { title: string; private: boolean; text: string | null }[],
) {
	const sections = fields.map((field) =>
		`## ${field.title}${field.private ? ' (private)' : ''}\n\n${field.text ?? ''}`.trim(),
	)
	return [summary ?? '', ...sections].filter(Boolean).join('\n\n')
}
export function parseEntryBody(body: string) {
	const [summary, ...sections] = body.split(/^## /m)
	return {
		summary: summary.trim(),
		fields: sections.map((section) => {
			const [heading, ...rest] = section.split('\n')
			return {
				title: heading.replace(/\s*\(private\)\s*$/, '').trim(),
				text: rest.join('\n').trim(),
			}
		}),
	}
}
const TEXT_FIELDS = ['text', 'textarea']
/** Titles of the sections a body marks `(private)`. */
const privateTitles = (body: string) =>
	new Set(
		[...body.matchAll(/^## (.*?)\s*\(private\)\s*$/gm)].map((match) =>
			match[1].trim(),
		),
	)
/**
 * Sections the API could get wrong are refused before any text is sent: it
 * makes every new section public, keeps an existing one's privacy, and finds
 * sections by title regardless of case. So a section marked private that is
 * public there, a new section that is private or follows a private one (a
 * `## ` line in private text), and a title used twice are refused.
 */
function refuseUnsafeSections(
	body: string,
	fields: { title: string }[],
	current: { title: string; type: string; private: boolean }[],
) {
	const norm = (title: string) => title.trim().toLowerCase()
	const server = new Map(
		current
			.filter((field) => TEXT_FIELDS.includes(field.type))
			.map((field) => [norm(field.title), field]),
	)
	const marked = new Set([...privateTitles(body)].map(norm))
	const hidden = (title: string) =>
		marked.has(norm(title)) || Boolean(server.get(norm(title))?.private)
	const titles = fields.map((field) => norm(field.title))
	const refuse = (message: string) => {
		throw new LiteraryUniverseApiError('BAD_USER_INPUT', message)
	}
	if (titles.some((title, index) => titles.indexOf(title) !== index))
		refuse(
			'Two sections share a title (a line starting with "## " inside a section?); make the titles unique',
		)
	for (const [index, field] of fields.entries()) {
		const known = server.get(norm(field.title))
		if (known && marked.has(norm(field.title)) && !known.private)
			refuse(
				`"${field.title}" is public on Literary Universe; change a section's privacy on the site`,
			)
		if (
			!known &&
			(marked.has(norm(field.title)) ||
				(index > 0 && hidden(fields[index - 1].title)))
		)
			refuse(
				`New sections are public on Literary Universe, and "${field.title}" is new: add private sections on the site, and add public ones above any private section`,
			)
	}
}

// --- Engine --------------------------------------------------------------

/**
 * Errors that stop the whole sync instead of one item. FORBIDDEN isn't one:
 * an item you can read but not edit must not block the rest.
 */
const fatal = (error: unknown) =>
	error instanceof LiteraryUniverseApiError &&
	[
		'UNAUTHENTICATED',
		'RATE_LIMITED',
		'REDIRECTED',
		'INVALID_CONFIGURATION',
	].includes(error.code)
const describe = (error: unknown) =>
	error instanceof LiteraryUniverseApiError
		? `${error.code}: ${error.message}${error.requestId ? ` (request ${error.requestId})` : ''}`
		: String(error)

async function all<T>(
	page: (after?: string) => Promise<{
		nodes: T[]
		pageInfo: { endCursor?: string | null; hasNextPage: boolean }
	}>,
) {
	const nodes: T[] = []
	let after: string | undefined
	do {
		const result = await page(after)
		nodes.push(...result.nodes)
		after = result.pageInfo.hasNextPage
			? (result.pageInfo.endCursor ?? undefined)
			: undefined
	} while (after)
	return nodes
}

type Options = {
	client: Client
	files: VaultFiles
	yaml: Yaml
	scope: VaultScope
	language?: string
	/** Fits a new encyclopedia image before it is sent; without it the file is sent as it is. Covers always go as they are: Literary Universe crops them. */
	prepareImage?: VaultImagePreparer
}

/** Pull, never overwriting an edited note, then push what changed locally. */
export async function syncVault(options: Options): Promise<SyncReport> {
	return new Sync(options).run()
}

export type NoteStatus = {
	path: string
	kind: string
	/** `edited` is pushed by the next sync; `conflict` waits for its copy to go; `new` is created. */
	state: 'edited' | 'conflict' | 'new'
}
/** What the next sync would push, read offline from the notes alone. */
export async function vaultStatus(
	options: Omit<Options, 'client' | 'language'>,
): Promise<NoteStatus[]> {
	const sync = new Sync({ ...options, client: undefined as unknown as Client })
	await sync.index()
	const found: NoteStatus[] = []
	for (const note of sync.notes.values()) {
		const kind = str(note.meta.lu_kind) || 'chapter'
		if (['series', 'comic'].includes(kind)) continue
		const conflict = str(note.meta.lu_conflict)
		if (conflict && (await options.files.exists(conflict)))
			found.push({ path: note.path, kind, state: 'conflict' })
		else if (await sync.edited(kind, note))
			found.push({ path: note.path, kind, state: 'edited' })
	}
	for (const note of sync.fresh)
		found.push({ path: note.path, kind: str(note.meta.lu_kind), state: 'new' })
	return found.sort((a, b) => a.path.localeCompare(b.path))
}

class Sync {
	report: SyncReport = {
		created: [],
		updated: [],
		pushed: [],
		conflicts: [],
		failures: [],
	}
	/** Notes with sync state, by `kind:id:language`. */
	notes = new Map<string, Note>()
	/** Notes asking to become a chapter or entry. */
	fresh: Note[] = []
	/** Where each story's notes live. */
	storyDirs = new Map<string, string>()
	/** Server titles of each story's chapters in order, for reordering. */
	chapterOrder = new Map<string, Chapter[]>()
	/** The text last read or written for each note, to spot typing during the sync. */
	texts = new Map<string, string>()
	/** Notes the pull left out for their language; they are not pushed either. */
	skipped = new Set<string>()
	/** Chapter notes renamed on both sides; their title waits for the next sync. */
	heldTitles = new Set<Note>()
	/** Notes typed into while a write was due; they sit out the rest of this sync. */
	deferred = new Set<Note>()
	/** Stories and entries the universe's pull listed; only they push. */
	listed = new Set<string>()
	storyLanguages = new Map<string, string>()
	/** Image files uploaded for a note in this push, to record once it is saved. */
	sentImages = new Map<Note, Record<string, ImageState>>()

	constructor(readonly o: Options) {}

	key = (kind: string, id: string, language = '') => `${kind}:${id}:${language}`
	wanted = (language: string) =>
		!this.o.language || this.o.language === language

	async run() {
		await this.index()
		const { scope } = this.o
		if (scope.kind === 'universe') {
			await this.attempt('Universe', () => this.pullUniverse(scope.universeId))
			const stories = await all((after) =>
				this.o.client.stories({
					first: 100,
					after,
					universeId: scope.universeId,
				}),
			)
			for (const story of stories)
				if (story.universeId === scope.universeId) {
					this.listed.add(story.id)
					await this.attempt(story.title, () =>
						this.pullStory(
							story.id,
							join('Stories', safeName(story.title, story.id)),
						),
					)
				}
			await this.attempt('Encyclopedia', () =>
				this.pullEntries(scope.universeId),
			)
			await this.attempt('Series', () => this.pullSeries(scope.universeId))
			await this.attempt('Comics', () => this.pullComics(scope.universeId))
		} else if (scope.kind === 'story') {
			await this.attempt('Story', () => this.pullStory(scope.storyId, ''))
		} else {
			const stories = await all((after) =>
				this.o.client.stories({ first: 100, after }),
			)
			// The listing leaves out organization stories; one already in the folder keeps syncing.
			// It goes first, so a listed story of the same title cannot take its folder.
			const pulled = new Set(stories.map((story) => story.id))
			for (const note of [...this.notes.values()]) {
				const id = str(
					note.meta.lu_kind === 'story' ? note.meta.lu_id : note.meta.lu_story,
				)
				if (!id || pulled.has(id)) continue
				pulled.add(id)
				await this.attempt(note.path, () =>
					this.pullStory(id, dirname(note.path)).catch((error) => {
						// Deleted or no longer readable: the notes stay as they are, and an edit still fails on push.
						if (error?.code !== 'NOT_FOUND') throw error
					}),
				)
			}
			for (const story of stories)
				await this.attempt(story.title, () =>
					this.pullStory(
						story.id,
						join(scope.folder, safeName(story.title, story.id)),
					),
				)
		}
		await this.push()
		return this.report
	}

	async attempt(label: string, work: () => Promise<unknown>) {
		try {
			await work()
		} catch (error) {
			if (fatal(error)) throw error
			this.report.failures.push(`${label}: ${describe(error)}`)
		}
	}

	async index() {
		const root = this.o.scope.kind === 'workshop' ? this.o.scope.folder : ''
		for (const path of await this.o.files.list()) {
			if (root && !path.startsWith(`${root}/`)) continue
			if (basename(path).endsWith(CONFLICT_SUFFIX)) continue
			const text = await this.o.files.read(path)
			if (text === undefined) continue
			const { meta, body } = splitNote(text, this.o.yaml)
			// Chapter notes from plugin versions before `lu_kind` carry `lu_story`.
			const kind = str(meta.lu_kind) || (meta.lu_story ? 'chapter' : '')
			if (!kind) continue
			this.texts.set(path, text)
			const note = { path, meta, body }
			if (!meta.lu_id) this.fresh.push(note)
			else
				this.notes.set(
					this.key(kind, str(meta.lu_id), str(meta.lu_language)),
					note,
				)
		}
	}

	/**
	 * Writes the note; false when it was left alone. A file typed into since it
	 * was read keeps its text and takes only the frontmatter this write
	 * changes (sync state, a new ID, a title or order from the server). A write
	 * that would replace the text is skipped, so the next sync weighs the
	 * typing against the server's text as a conflict.
	 */
	async save(note: Note) {
		if (this.deferred.has(note)) return false
		const last = this.texts.get(note.path)
		const current =
			last === undefined ? undefined : await this.o.files.read(note.path)
		if (current !== undefined && current !== last) {
			const read = splitNote(last as string, this.o.yaml)
			const typed = splitNote(current, this.o.yaml)
			// Through render, so values it leaves out compare as absent.
			const wanted = splitNote(
				render(this.o.yaml, note.meta, note.body),
				this.o.yaml,
			)
			const same = (a: unknown, b: unknown) =>
				JSON.stringify(a) === JSON.stringify(b)
			const skip = () => {
				// The note in memory goes back to the file as last read, typing aside.
				note.meta = read.meta
				note.body = read.body
				this.deferred.add(note)
				this.report.failures.push(
					`${note.path}: changed during sync; sync again`,
				)
				return false
			}
			if (wanted.body !== read.body) return skip()
			const meta = { ...typed.meta }
			for (const name of new Set([
				...Object.keys(wanted.meta),
				...Object.keys(read.meta),
			])) {
				if (same(wanted.meta[name], read.meta[name])) continue
				// Both sides changed this key: a new note keeps what was typed,
				// a synced one waits for the next sync to weigh them.
				if (
					!same(typed.meta[name], read.meta[name]) &&
					!same(typed.meta[name], wanted.meta[name])
				) {
					if (read.meta.lu_id) return skip()
					continue
				}
				if (wanted.meta[name] === undefined) delete meta[name]
				else meta[name] = wanted.meta[name]
			}
			note.meta = meta
			note.body = typed.body
		}
		const text = render(this.o.yaml, note.meta, note.body)
		await this.o.files.write(note.path, text)
		this.texts.set(note.path, text)
		return true
	}
	async move(note: Note, target: string) {
		await this.o.files.rename(note.path, target)
		const text = this.texts.get(note.path)
		this.texts.delete(note.path)
		if (text !== undefined) this.texts.set(target, text)
		// The note's images follow it to another folder.
		let renamed = false
		for (const file of Object.keys(imageStates(note.meta))) {
			const from = imagePath(note, file)
			let to = imagePath({ path: target }, file)
			if (from === to || !(await this.o.files.exists(from))) continue
			// A file of that name already there is another image: this one goes beside it.
			let name = file
			for (let count = 2; await this.o.files.exists(to); count++) {
				name = file.replace(/(\.[^.]*)?$/, ` ${count}$1`)
				to = imagePath({ path: target }, name)
			}
			await this.o.files.rename(from, to)
			if (name === file) continue
			renameImage(note.meta, file, name)
			renamed = true
		}
		note.path = target
		// True when the note names a file anew and has to be saved to say so.
		return renamed
	}
	/** A path not taken yet; two items can share a title. */
	async freePath(folder: string, name: string, id: string) {
		for (const suffix of ['', ` (${id.slice(0, 6)})`, ` (${id})`]) {
			const path = join(folder, `${name}${suffix}.md`)
			if (!(await this.o.files.exists(path))) return path
		}
		for (let count = 2; ; count++) {
			const path = join(folder, `${name} (${id}) ${count}.md`)
			if (!(await this.o.files.exists(path))) return path
		}
	}
	/** Keeps the note's file name in line with its title, in its own folder. */
	async rename(note: Note, name: string, id: string) {
		if (basename(note.path) === name) return
		await this.move(note, await this.freePath(dirname(note.path), name, id))
	}

	/**
	 * The shared rule for a note backed by a versioned item: create it, keep a
	 * local edit, take the server's, or keep both on a conflict. True when the
	 * note now holds the server's state.
	 */
	async merge(
		key: string,
		label: string,
		server: { meta: Meta; body: string; version: string; path?: string },
		edit: (note: Note) => Promise<string>,
		place: () => Promise<string>,
	) {
		const known = imageStates(this.notes.get(key)?.meta ?? {})
		const took = await this.mergeNote(key, label, server, edit, place)
		const note = this.notes.get(key)
		if (note) await this.pullImages(note, known)
		return took
	}
	async mergeNote(
		key: string,
		label: string,
		server: { meta: Meta; body: string; version: string; path?: string },
		edit: (note: Note) => Promise<string>,
		place: () => Promise<string>,
	) {
		server = { ...server, body: server.body.trim() }
		const note = this.notes.get(key)
		const serverHash = await edit({
			path: server.path ?? '',
			meta: server.meta,
			body: server.body,
		})
		const state = {
			...server.meta,
			lu_version: server.version,
			lu_hash: serverHash,
		}
		if (!note) {
			const created = { path: await place(), meta: state, body: server.body }
			await this.save(created)
			this.notes.set(key, created)
			this.report.created.push(created.path)
			return true
		}
		const local = await edit(note)
		const edited = local !== note.meta.lu_hash && local !== serverHash
		if (str(note.meta.lu_version) === server.version && edited) return false
		if (edited && serverHash === note.meta.lu_hash) {
			// Only the version moved (say, another language was saved): keep the
			// edit and take the server's sync state, so the push names the new version.
			// The folder stays where the author has it, so its category does too.
			const {
				lu_conflict: _,
				lu_category: __,
				lu_images: ___,
				...synced
			} = Object.fromEntries(
				Object.entries(state).filter(([name]) => name.startsWith('lu_')),
			)
			note.meta = { ...note.meta, ...synced }
			await this.save(note)
			return false
		}
		if (!edited) {
			// Text the server has, but a conflict or an old hash still to record.
			if (
				local === serverHash &&
				str(note.meta.lu_version) === server.version &&
				note.meta.lu_hash === serverHash &&
				!note.meta.lu_conflict
			)
				return true
			note.meta = { ...note.meta, ...state }
			delete note.meta.lu_conflict
			note.body = server.body
			if (!(await this.save(note))) return false
			this.report.updated.push(note.path)
			return true
		}
		// The copy from an earlier conflict is replaced; anyone else's file is not.
		let copy = join(
			dirname(note.path),
			`${basename(note.path)}${CONFLICT_SUFFIX}.md`,
		)
		for (
			let count = 2;
			copy !== note.meta.lu_conflict && (await this.o.files.exists(copy));
			count++
		)
			copy = join(
				dirname(note.path),
				`${basename(note.path)}${CONFLICT_SUFFIX} ${count}.md`,
			)
		const shown = Object.fromEntries(
			Object.entries(server.meta).filter(([name]) => !name.startsWith('lu_')),
		)
		// The files here are the author's; the copy says where the other images are.
		const urls = Object.entries(imageStates(server.meta)).map(
			([file, state]) => [file, state.url],
		)
		if (urls.length) shown.online_images = Object.fromEntries(urls)
		await this.o.files.write(copy, render(this.o.yaml, shown, server.body))
		// Rebase on the server version; the note waits while the copy exists.
		note.meta = { ...note.meta, lu_version: server.version, lu_conflict: copy }
		await this.save(note)
		this.report.conflicts.push(`${label}: ${note.path}`)
		return false
	}

	// --- Universe and story details ---

	async universeMeta(universe: Universe, dir: string): Promise<Meta> {
		return {
			lu_kind: 'universe',
			lu_id: universe.id,
			title: universe.title,
			genre: universe.genre ?? undefined,
			rating: universe.rating ?? undefined,
			license: universe.license ?? undefined,
			ai_model: universe.aiModel ?? undefined,
			...(await this.imageMeta(
				this.notes.get(this.key('universe', universe.id)),
				dir,
				'Universe',
				universe.coverUrl ? [{ url: universe.coverUrl }] : [],
			)),
		}
	}
	async storyMeta(story: Story, dir: string): Promise<Meta> {
		return {
			lu_kind: 'story',
			lu_id: story.id,
			title: story.title,
			genres: story.genres,
			tags: story.tags,
			rating: story.rating ?? undefined,
			license: story.license ?? undefined,
			ai_model: story.aiModel ?? undefined,
			...(await this.imageMeta(
				this.notes.get(this.key('story', story.id)),
				dir,
				'Story',
				story.coverUrl ? [{ url: story.coverUrl }] : [],
			)),
		}
	}
	detailsHash = (fields: string[]) => async (note: Note) =>
		sha256(
			JSON.stringify([
				fields.map((field) => norm(note.meta[field])),
				note.body,
				...(await this.imagesHash(note)),
			]),
		)

	// --- Images ---

	get images() {
		return Boolean(this.o.files.readBytes && this.o.files.writeBytes)
	}

	/**
	 * The frontmatter for the images an item has online: `cover` and `images`
	 * name a file each, under the name the note already uses for that image.
	 */
	async imageMeta(
		prior: Note | undefined,
		dir: string,
		base: string,
		images: OnlineImage[],
	): Promise<Meta> {
		// A host without image files takes part only where another host began.
		if (!this.images && !prior?.meta.lu_images) return {}
		// What the note recorded, and what this sync just sent for it.
		const known = {
			...imageStates(prior?.meta ?? {}),
			...(prior && this.sentImages.get(prior)),
		}
		const fields = Object.fromEntries(imageFields(prior?.meta ?? {}))
		let cover: string | undefined
		const named: Record<string, string> = {}
		const models: Record<string, string> = {}
		const states: Record<string, ImageState> = {}
		for (const image of images) {
			const identity = image.id ?? image.url
			const mine =
				image.field === undefined
					? unlink(prior?.meta.cover)
					: fields[image.field]
			// The file the note names for this image, once it was synced. One it
			// names that never was is the author's change, still to be sent: the
			// online image is not that file.
			let file =
				(mine && known[mine] ? mine : undefined) ||
				Object.keys(known).find((name) => online(known[name]) === identity)
			if (!file) {
				const type = extension(new URL(image.url, 'https://x.invalid').pathname)
				const name =
					image.field === undefined
						? base
						: `${base} - ${safeName(image.field, 'image')}`
				// Another file of that name is the author's own; this one goes beside it.
				for (let count = 1; ; count++) {
					file = `${name}${count > 1 ? ` ${count}` : ''}.${type in IMAGE_TYPES || type === 'gif' ? type : 'jpg'}`
					if (!states[file] && !(await this.o.files.exists(join(dir, file))))
						break
				}
			}
			if (image.field === undefined) cover = link(file)
			else named[image.field] = link(file)
			if (image.aiModel) models[file] = image.aiModel
			states[file] = { id: image.id ?? undefined, url: image.url }
		}
		// Every key, so an image taken off Literary Universe leaves the note too;
		// an empty one is undefined, as a note read back has none.
		const filled = <T extends object>(value: T) =>
			Object.keys(value).length ? value : undefined
		return {
			cover,
			images: filled(named),
			ai_images: filled(models),
			lu_images: filled(states),
		}
	}

	/**
	 * What an image file stands for when the note is compared: the online
	 * image while the file holds the bytes last synced or is not here, else
	 * the file's own bytes.
	 */
	async imageToken(note: Note, file: string) {
		const state = imageStates(note.meta)[file]
		if (state && !state.sha) return `online:${online(state)}`
		const bytes = await this.o.files.readBytes?.(imagePath(note, file))
		if (!bytes) return state ? `online:${online(state)}` : 'missing'
		const sha = await sha256(bytes)
		return state?.sha === sha ? `online:${online(state)}` : `local:${sha}`
	}
	/** Counts only where a note names images, so notes without any keep their hash. */
	async imagesHash(note: Note) {
		const named = [
			...(note.meta.cover
				? [['cover', unlink(note.meta.cover)] as const]
				: []),
			...imageFields(note.meta),
		]
		if (!named.length && !note.meta.ai_images) return []
		// Without image files, `cover` is the author's own property unless synced as one.
		if (!this.images && !note.meta.lu_images) return []
		const tokens = []
		for (const [role, file] of named)
			tokens.push([role, file, await this.imageToken(note, file)])
		return [[tokens, norm(note.meta.ai_images)]]
	}

	/**
	 * Fetches the images the note names that are missing here or changed
	 * online. `known` is what the note recorded before it took the server's state.
	 */
	async pullImages(note: Note, known: Record<string, ImageState>) {
		const { writeBytes } = this.o.files
		const states = imageStates(note.meta)
		const before = JSON.stringify(states)
		keepSynced(note.meta, known)
		// A host without image files keeps the record and fetches nothing.
		for (const [file, state] of Object.entries(writeBytes ? states : {})) {
			if (!this.images || !writeBytes) break
			const path = imagePath(note, file)
			const here = await this.o.files.exists(path)
			if ((state.sha && here) || !state.url) continue
			const url = state.url
			await this.attempt(path, async () => {
				const { bytes } = await this.o.client.downloadImage(url)
				const sha = await sha256(bytes)
				// Read after the download, so a file that arrived meanwhile counts.
				const mine = await this.o.files.readBytes?.(path)
				const held = mine ? await sha256(mine) : undefined
				// A file is written over only while it holds the image last synced.
				// One that was here before the image was ever fetched is the author's.
				if (held && held !== sha && held !== state.was)
					throw new LiteraryUniverseApiError(
						'BAD_USER_INPUT',
						state.was
							? `"${file}" changed here and on Literary Universe; rename your file to keep it, and the next sync fetches the online image`
							: `"${file}" is in the folder already and is not the image on Literary Universe; rename your file to keep it, and the next sync fetches the online image`,
					)
				if (held !== sha) {
					await writeBytes(path, bytes)
					;(mine ? this.report.updated : this.report.created).push(path)
				}
				state.sha = sha
				delete state.was
			})
		}
		if (JSON.stringify(states) !== before) await this.save(note)
	}

	/** Sends a new or changed image file; the same bytes sent again name the same upload. */
	async readImage(note: Note, file: string, cover = false) {
		const bytes = await this.o.files.readBytes?.(imagePath(note, file))
		if (!bytes)
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				`The image "${file}" is not in the folder`,
			)
		if (this.o.prepareImage && !cover)
			return this.o.prepareImage(bytes, 'encyclopedia-image')
		const type = imageType(bytes)
		if (!type)
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				`"${file}" is not a JPEG, PNG or WebP image`,
			)
		return { bytes, type, policyVersion: IMAGE_POLICY.version }
	}

	/** A new image named where image files cannot be read: the text waits with it. */
	cannotSend = (file: string) =>
		new LiteraryUniverseApiError(
			'BAD_USER_INPUT',
			`"${file}" is a new image and this app cannot send image files; sync this folder with the lu command line tool`,
		)

	/** Replaces a story's or universe's cover when its file changed here. */
	async pushCover(kind: 'story' | 'universe', note: Note, id: string) {
		const file = unlink(note.meta.cover)
		// A host without image files leaves alone what was never synced as images.
		if (!this.images && !note.meta.lu_images) return
		if (note.meta.ai_images)
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				`Literary Universe keeps no AI disclosure for a ${kind} cover; remove ai_images from this note`,
			)
		if (!file) return
		if (!this.images) {
			if (!imageStates(note.meta)[file]) throw this.cannotSend(file)
			return
		}
		const token = await this.imageToken(note, file)
		if (token === 'missing')
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				`The image "${file}" is not in the folder`,
			)
		if (!token.startsWith('local:')) return
		const image = await this.readImage(note, file, true)
		const cover = await this.o.client.setCover({ kind, id, ...image })
		// The cover is the one image of a story or universe: an earlier file's
		// record goes, so that file is not fetched again.
		note.meta.lu_images = { [file]: { url: cover.url, sha: token.slice(6) } }
		return true
	}

	/**
	 * Checks the images an entry note names, before anything is sent: every
	 * refusal comes here, so a note that is wrong in one place sends nothing.
	 */
	async entryImagePlan(note: Note, current?: Entry | null) {
		// A host without image files leaves alone what was never synced as images.
		if (!this.images && !note.meta.lu_images) return
		const invalid = (message: string): never => {
			throw new LiteraryUniverseApiError('BAD_USER_INPUT', message)
		}
		const titled = (title: string) => title.trim().toLowerCase()
		const map = note.meta.images
		if (
			map != null &&
			(typeof map !== 'object' ||
				Array.isArray(map) ||
				Object.values(map).some(
					(file) => file != null && typeof file !== 'string',
				))
		)
			invalid(
				'images takes one line per image field, with the file in quotes: <field title>: "[[file]]"',
			)
		const fields = imageFields(note.meta)
		// Literary Universe reads a title without its case: two lines would
		// name one field.
		const again = fields.find(
			([title], index) =>
				fields.findIndex(([other]) => titled(other) === titled(title)) !== index,
		)
		if (again)
			invalid(
				`images names the field "${again[0]}" twice; give each image field one line`,
			)
		const cover = unlink(note.meta.cover)
		const files = [...(cover ? [cover] : []), ...fields.map(([, file]) => file)]
		// One record per file: a file named twice would lose one of its two images.
		const twice = files.find((file, index) => files.indexOf(file) !== index)
		if (twice)
			invalid(
				`"${twice}" is named for two images of this entry; copy it under another name to use it twice`,
			)
		const ai = Object.fromEntries(
			Object.entries((note.meta.ai_images ?? {}) as Meta).map(
				([file, model]) => [unlink(file), str(model) || undefined],
			),
		)
		const states = imageStates(note.meta)
		// A disclosure that names no image would be dropped without a word. One
		// for a synced image whose line was deleted comes back with that line,
		// unless a new file is named: that may be the same image under a new name.
		const stray = Object.keys(ai).find(
			(file) =>
				!files.includes(file) &&
				!(states[file] && files.every((name) => states[name])),
		)
		if (stray)
			invalid(
				`ai_images names "${stray}", which no cover or images line names; name it there by its file name, or remove the line`,
			)
		// Literary Universe takes an image under a text field's title only where
		// an image field of that title exists; it would refuse after the upload.
		const stored = current?.fields ?? []
		const sections = parseEntryBody(note.body).fields.map((field) =>
			titled(field.title),
		)
		const clash = fields.find(
			([title]) =>
				!stored.some(
					(item) => item.type === 'image' && titled(item.title) === titled(title),
				) &&
				(sections.includes(titled(title)) ||
					stored.some((item) => titled(item.title) === titled(title))),
		)
		if (clash)
			invalid(
				`"${clash[0]}" is another field of this entry; give the image another title`,
			)
		const held = [
			current?.cover,
			...(current?.fields ?? []).map((field) => field.image),
		]
		const places = [
			...(cover
				? [{ file: cover, title: undefined, place: 'cover', server: current?.cover }]
				: []),
			...fields.map(([title, file]) => ({
				file,
				title,
				place: `field ${titled(title)}`,
				server: current?.fields.find(
					(item) => item.type === 'image' && titled(item.title) === titled(title),
				)?.image,
			})),
		]
		const plan = []
		for (const { file, title, place, server } of places) {
			const token = await this.imageToken(note, file)
			const aiModel = ai[file]
			if (token === 'missing')
				throw this.images
					? new LiteraryUniverseApiError(
							'BAD_USER_INPUT',
							`The image "${file}" is not in the folder`,
						)
					: this.cannotSend(file)
			if (token.startsWith('local:')) {
				plan.push({
					title,
					place,
					file,
					aiModel,
					sha: token.slice(6),
					image: await this.readImage(note, file),
				})
				continue
			}
			const state = states[file]
			const id = state?.id
			// An upload has one place on its entry: Literary Universe deletes the
			// file when that place gives it up.
			if (
				id &&
				id !== server?.fileId &&
				held.some((image) => image?.fileId === id)
			)
				invalid(
					`"${file}" is already another image of this entry; copy it under another name to use it here too`,
				)
			// An image from before file IDs cannot be named in a write. One that
			// changed on Literary Universe is neither a move nor a new disclosure.
			if (
				state &&
				!id &&
				(state.url === server?.url
					? aiModel && aiModel !== server?.aiModel
					: held.some((image) => image?.url === state.url))
			)
				invalid(
					`"${file}" was added before images had file IDs: it cannot move to another place or change its AI disclosure from here; replace the file, or change it on Literary Universe`,
				)
			if (id && id === server?.fileId && aiModel && aiModel !== server.aiModel)
				plan.push({ title, place, file, aiModel, fileId: id })
		}
		return plan
	}

	/**
	 * The image changes an entry note asks for: files new or changed here are
	 * uploaded, and an image under a newly named model gets that disclosure. An
	 * image the note no longer names stays on Literary Universe.
	 */
	async entryImageChanges(
		note: Note,
		entryId: string,
		current?: Entry | null,
		plan?: Awaited<ReturnType<Sync['entryImagePlan']>>,
	) {
		plan ??= await this.entryImagePlan(note, current)
		const sent: Record<string, ImageState> = {}
		let cover: { fileId: string; aiModel?: string } | undefined
		const fields = []
		for (const { title, place, file, aiModel, image, sha, ...kept } of plan ??
			[]) {
			let { fileId } = kept
			if (image) {
				const uploaded = await this.o.client.uploadImage({
					...image,
					purpose: 'encyclopedia-image',
					targetId: entryId,
					// What is sent and where it goes: the same file in a second
					// place, or fitted anew, is another upload.
					operationId: await sha256(
						[
							place,
							await sha256(image.bytes),
							image.type,
							image.policyVersion,
						].join('\n'),
					),
				})
				fileId = uploaded.fileId
				sent[file] = { id: fileId, url: uploaded.url, sha }
			}
			if (!fileId) continue
			if (title === undefined) cover = { fileId, aiModel }
			else fields.push({ title, fileId, aiModel })
		}
		return {
			changes: {
				...(cover
					? { coverFileId: cover.fileId, coverAiModel: cover.aiModel }
					: {}),
				...(fields.length ? { imageFields: fields } : {}),
			},
			sent,
		}
	}
	/** An entry's images as its note names them. */
	entryImages(entry: Entry, prior: Note | undefined, dir: string) {
		return this.imageMeta(prior, dir, safeName(entry.name, entry.id), [
			...(entry.cover
				? [
						{
							id: entry.cover.fileId,
							url: entry.cover.url,
							aiModel: entry.cover.aiModel,
						},
					]
				: []),
			...entry.fields.flatMap((field, index) =>
				field.image &&
				// A title names one image field, the first, as it does for a
				// write; a second field of that title stays on Literary Universe.
				entry.fields.findIndex(
					(other) =>
						other.type === 'image' &&
						other.title.trim().toLowerCase() ===
							field.title.trim().toLowerCase(),
				) === index
					? [
							{
								field: field.title,
								id: field.image.fileId,
								url: field.image.url,
								aiModel: field.image.aiModel,
							},
						]
					: [],
			),
		])
	}
	universeHash = this.detailsHash([
		'title',
		'genre',
		'rating',
		'license',
		'ai_model',
	])
	storyHash = this.detailsHash([
		'title',
		'genres',
		'tags',
		'rating',
		'license',
		'ai_model',
	])
	translationHash = this.detailsHash(['title'])

	/** The AI model counts only when set, so notes without one keep their hash. */
	chapterHash = (note: Note) =>
		note.meta.ai_model
			? sha256(`${str(note.meta.ai_model)}\n${note.body}`)
			: sha256(note.body)

	/** Whether the note changed since its last sync. */
	async edited(kind: string, note: Note) {
		if (kind === 'chapter') {
			const original = note.meta.sequence !== undefined
			const meta = await this.chapterMetaHash(
				note.meta.title,
				original ? note.meta.sequence : 0,
			)
			return (
				(await this.chapterHash(note)) !== note.meta.lu_hash ||
				Boolean(note.meta.lu_meta && meta !== note.meta.lu_meta)
			)
		}
		const hasher =
			kind === 'entry'
				? this.entryHash
				: kind === 'story'
					? this.storyHash
					: kind === 'universe'
						? this.universeHash
						: this.translationHash
		return (await hasher(note)) !== note.meta.lu_hash
	}

	async pullUniverse(id: string) {
		const universe = await this.o.client.universe({ id })
		if (!universe)
			throw new LiteraryUniverseApiError('NOT_FOUND', 'Universe not found')
		if (!this.wanted(universe.language))
			this.skipped.add(this.key('universe', id))
		else
			await this.merge(
				this.key('universe', id),
				'Universe',
				{
					meta: await this.universeMeta(
						universe,
						dirname(this.notes.get(this.key('universe', id))?.path ?? ''),
					),
					body: universe.description ?? '',
					version: universe.version,
				},
				this.universeHash,
				() => this.freePath('', 'Universe', id),
			)
		for (const translation of universe.translations)
			if (this.wanted(translation.language))
				await this.merge(
					this.key('universe-translation', id, translation.language),
					`Universe (${translation.language})`,
					{
						meta: {
							lu_kind: 'universe-translation',
							lu_id: id,
							lu_language: translation.language,
							title: translation.title,
						},
						body: translation.description ?? '',
						version: String(translation.revision),
					},
					this.translationHash,
					() => this.freePath('', `Universe.${translation.language}`, id),
				)
	}

	async pullStory(id: string, folder: string) {
		const story = await this.o.client.story({ id })
		if (!story)
			throw new LiteraryUniverseApiError('NOT_FOUND', 'Story not found')
		const key = this.key('story', id)
		const existing = this.notes.get(key)
		// Two stories can share a title; each gets its own folder. A folder is
		// another story's while its Story.md or any of its chapter notes is there.
		// A disk that ignores case sees two such names as one folder.
		const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase()
		const owned = (dir: string) =>
			[...this.storyDirs.values()].some((taken) => same(taken, dir)) ||
			[...this.notes.values()].some((note) => {
				const owner = str(
					note.meta.lu_kind === 'story' ? note.meta.lu_id : note.meta.lu_story,
				)
				return owner && owner !== id && same(dirname(note.path), dir)
			})
		let dir = existing ? dirname(existing.path) : folder
		if (!existing && folder && owned(folder)) {
			// The second story of a title is named by its slug. A slug is unique only
			// within a universe, so the id names the folder when the slug is taken too.
			// A story placed before slugs named folders stays where its chapter notes are.
			const placed = [...this.notes.values()].find(
				(note) => str(note.meta.lu_story) === id,
			)
			const named = [safeName(story.slug ?? '', id.slice(0, 6)), id].map(
				(name) => `${folder} (${name})`,
			)
			const free = named.find((candidate) => !owned(candidate))
			if (!placed && !free)
				throw new LiteraryUniverseApiError(
					'BAD_USER_INPUT',
					`The folder "${named[0]}" holds another story's notes; move them out`,
				)
			dir = placed ? dirname(placed.path) : (free as string)
		}
		this.storyDirs.set(id, dir)
		this.storyLanguages.set(id, story.language)
		await this.merge(
			key,
			story.title,
			{
				meta: await this.storyMeta(story, dir),
				body: story.description ?? '',
				version: story.version,
			},
			this.storyHash,
			() => this.freePath(dir, 'Story', id),
		)
		for (const language of [story.language, ...story.translations])
			if (this.wanted(language))
				await this.attempt(`${story.title} (${language})`, () =>
					this.pullChapters(story, language, dir),
				)
	}

	chapterMetaHash = (title: unknown, sequence: unknown) =>
		sha256(JSON.stringify([str(title), Number(sequence) || 0]))

	async pullChapters(story: Story, language: string, dir: string) {
		const original = language === story.language
		const chapters = await all((after) =>
			this.o.client.chapters({
				storyId: story.id,
				language,
				first: 100,
				after,
			}),
		)
		// The API pages chapters by ID; their order is `sequence`.
		chapters.sort((a, b) => a.sequence - b.sequence)
		if (original) this.chapterOrder.set(story.id, chapters)
		for (const chapter of chapters) {
			if (!chapter.hasDraft) continue
			await this.attempt(`${story.title} / ${chapter.title}`, () =>
				this.pullChapter(story, chapter, language, original, dir),
			)
		}
	}

	async pullChapter(
		story: Story,
		chapter: Chapter,
		language: string,
		original: boolean,
		dir: string,
	) {
		const key = this.key('chapter', chapter.id, language)
		const note = this.notes.get(key)
		const sequence = chapter.sequence + 1
		const name = `${chapterFileName(sequence, chapter.title)}${original ? '' : `.${language}`}`
		const serverMeta = await this.chapterMetaHash(
			chapter.title,
			original ? sequence : 0,
		)
		if (note) {
			// Title and order: whichever side changed since the last sync wins.
			const localMeta = await this.chapterMetaHash(
				note.meta.title,
				original ? note.meta.sequence : 0,
			)
			const base = note.meta.lu_meta
			if (!base || (localMeta === base && serverMeta !== base)) {
				note.meta.title = chapter.title
				if (original) note.meta.sequence = sequence
				note.meta.lu_meta = serverMeta
				if (await this.save(note)) await this.rename(note, name, chapter.id)
			} else if (
				original &&
				serverMeta !== base &&
				Number(note.meta.sequence) !== sequence &&
				(await this.chapterMetaHash(chapter.title, note.meta.sequence)) ===
					base
			) {
				// Renamed here, reordered there: take the order, keep the new title.
				note.meta.sequence = sequence
				note.meta.lu_meta = serverMeta
				if (await this.save(note))
					await this.rename(
						note,
						chapterFileName(sequence, str(note.meta.title)),
						chapter.id,
					)
			} else if (
				original &&
				serverMeta !== base &&
				str(note.meta.title) !== chapter.title &&
				(await this.chapterMetaHash(note.meta.title, sequence)) === base
			) {
				// Reordered here, renamed there: take the title, keep the new order
				// (the reorder push records it and renames the file).
				note.meta.title = chapter.title
				note.meta.lu_meta = serverMeta
				await this.save(note)
			} else if (
				serverMeta !== base &&
				localMeta !== base &&
				str(note.meta.title) !== chapter.title
			) {
				// Renamed on both sides: keep this title, say so, and send it only
				// on the next sync, so the author can take the site's instead.
				this.report.conflicts.push(
					`${story.title} / ${chapter.title}: renamed "${str(note.meta.title)}" here and "${chapter.title}" on Literary Universe; sync again to keep "${str(note.meta.title)}"`,
				)
				this.heldTitles.add(note)
				note.meta.lu_meta = serverMeta
				await this.save(note)
			}
		}
		if (note && this.deferred.has(note)) return
		const fresh =
			!note ||
			!note.meta.lu_updated ||
			// A resolved conflict is merged again against the server's text.
			Boolean(note.meta.lu_conflict) ||
			note.meta.lu_updated !== chapter.updatedAt ||
			// One version for every language: a save in another one moves it.
			str(note.meta.lu_version) !== chapter.version
		if (!fresh) return
		const draft = await this.o.client.draft({ id: chapter.id, language })
		// Plugin 0.2.1 hashed the body alone; with the server on the same model,
		// such a note is as synced.
		if (
			note?.meta.ai_model &&
			str(note.meta.ai_model) === str(draft.aiModel) &&
			note.meta.lu_hash === (await sha256(note.body))
		)
			note.meta.lu_hash = await this.chapterHash(note)
		await this.merge(
			key,
			`${story.title} / ${chapter.title}`,
			{
				meta: {
					lu_kind: 'chapter',
					lu_id: draft.id,
					lu_story: story.id,
					lu_language: draft.language,
					lu_updated: chapter.updatedAt,
					title: note?.meta.title ?? draft.title,
					sequence: original ? (note?.meta.sequence ?? sequence) : undefined,
					lu_meta: note?.meta.lu_meta ?? serverMeta,
					ai_model: draft.aiModel ?? undefined,
					// The chapter's model as last synced: a note sends its own only if changed.
					lu_ai: draft.aiModel ?? undefined,
				},
				body: draft.markdown ?? '',
				version: draft.version,
			},
			this.chapterHash,
			async () => this.freePath(dir, name, chapter.id),
		)
		// A header seen as is needs no fetch next time, even when the note was kept.
		const kept = this.notes.get(key)
		if (kept && kept.meta.lu_updated !== chapter.updatedAt) {
			kept.meta.lu_updated = chapter.updatedAt
			await this.save(kept)
		}
	}

	// --- Encyclopedia ---

	entryHash = async (note: Note) =>
		sha256(
			JSON.stringify([
				['name', 'pronunciation', 'tags', 'parent', 'related', 'ai_model'].map(
					(field) => norm(note.meta[field]),
				),
				note.meta.lu_language ? null : basename(dirname(note.path)),
				note.body,
				...(await this.imagesHash(note)),
			]),
		)

	entryNote(entry: Entry, original: boolean): { meta: Meta; body: string } {
		const fields = entry.fields.filter((field) =>
			TEXT_FIELDS.includes(field.type),
		)
		return {
			meta: {
				lu_kind: 'entry',
				lu_id: entry.id,
				lu_language: original ? undefined : entry.language,
				// The category the note's folder stands for; a move here changes the folder.
				lu_category: original
					? (entry.categoryTitle ?? 'Uncategorized')
					: undefined,
				lu_released: Object.fromEntries(
					entry.released
						.filter((release) => release.language === entry.language)
						.map((release) => [
							release.audience.toLowerCase(),
							release.version === entry.version
								? release.revision
								: `${release.revision} (draft changed since)`,
						]),
				),
				name: entry.name,
				pronunciation: entry.pronunciation ?? undefined,
				tags: entry.tags,
				parent: original && entry.parent ? link(entry.parent.name) : undefined,
				related: original
					? entry.related.map((item) => link(item.name))
					: undefined,
				ai_model: entry.aiModel ?? undefined,
			},
			body: entryBody(entry.summary, fields),
		}
	}

	async pullEntries(universeId: string) {
		const headers = await all((after) =>
			this.o.client.encyclopediaEntries({ universeId, first: 100, after }),
		)
		for (const header of headers) this.listed.add(header.id)
		for (const header of headers)
			for (const edition of header.editions) {
				const original = edition.language === header.language
				const key = this.key(
					'entry',
					header.id,
					original ? '' : edition.language,
				)
				if (!this.wanted(edition.language)) {
					this.skipped.add(key)
					continue
				}
				const note = this.notes.get(key)
				if (
					note &&
					!note.meta.lu_conflict &&
					str(note.meta.lu_version) === edition.version &&
					// A folder synced before images were files has the version, not the images.
					!(
						this.images &&
						original &&
						header.hasImages &&
						!note.meta.lu_images
					)
				) {
					// A release leaves the draft alone; refresh only `lu_released`.
					const revisions = Object.values(
						(note.meta.lu_released ?? {}) as Meta,
					)
						.map((value) => Number.parseInt(str(value), 10))
						.filter(Number.isFinite)
					const newest = revisions.length ? Math.max(...revisions) : null
					if ((edition.releasedRevision ?? null) !== newest)
						await this.attempt(`Encyclopedia / ${header.name}`, async () => {
							const entry = await this.o.client.encyclopediaEntry({
								id: header.id,
								language: original ? undefined : edition.language,
							})
							if (!entry) return
							note.meta.lu_released = this.entryNote(
								entry,
								original,
							).meta.lu_released
							if (await this.save(note)) this.report.updated.push(note.path)
						})
					// An image file deleted here comes back, as a deleted note does.
					await this.pullImages(note, imageStates(note.meta))
					continue
				}
				await this.attempt(`Encyclopedia / ${header.name}`, async () => {
					const entry = await this.o.client.encyclopediaEntry({
						id: header.id,
						language: original ? undefined : edition.language,
					})
					if (!entry) return
					const category = safeName(
						entry.categoryTitle ?? 'Uncategorized',
						'Uncategorized',
					)
					const originalNote = this.notes.get(this.key('entry', header.id, ''))
					// The category is the folder: an entry moved on the site moves here.
					const folder = join(
						originalNote ? dirname(dirname(originalNote.path)) : 'Encyclopedia',
						category,
					)
					const name = safeName(entry.name, entry.id)
					const pulled = this.entryNote(entry, original)
					if (original)
						Object.assign(
							pulled.meta,
							await this.entryImages(
								entry,
								note,
								note ? dirname(note.path) : folder,
							),
						)
					if (!original) {
						const source = await this.o.client.encyclopediaEntry({
							id: header.id,
						})
						pulled.meta.lu_fields = Object.fromEntries(
							entry.fields.map((field) => [
								field.title,
								source?.fields.find((item) => item.id === field.id)?.title ??
									field.title,
							]),
						)
					}
					const took = await this.merge(
						key,
						`Encyclopedia / ${entry.name}`,
						{
							...pulled,
							version: entry.version,
							path: join(folder, 'entry.md'),
						},
						this.entryHash,
						async () =>
							this.freePath(
								originalNote && !original ? dirname(originalNote.path) : folder,
								original ? name : `${name}.${edition.language}`,
								entry.id,
							),
					)
					// A note kept for its local edit stays where the author put it.
					const merged = this.notes.get(key)
					if (
						original &&
						took &&
						merged &&
						dirname(merged.path) !== folder &&
						(await this.move(
							merged,
							await this.freePath(folder, basename(merged.path), entry.id),
						))
					) {
						// An image renamed on the way is the same image under its new name.
						merged.meta.lu_hash = await this.entryHash(merged)
						await this.save(merged)
					}
				})
			}
	}

	// --- Read-only notes ---

	async pullSeries(universeId: string) {
		const series = await this.o.client.series({ universeId })
		const stories = new Map(
			[...this.notes.values()]
				.filter((note) => note.meta.lu_kind === 'story')
				.map((note) => [
					str(note.meta.lu_id),
					basename(dirname(note.path)) || str(note.meta.title),
				]),
		)
		const body = series
			.map(
				(item) =>
					`## ${item.title}\n\n${item.storyIds
						.map(
							(id, index) =>
								`${index + 1}. ${stories.has(id) ? link(stories.get(id) as string) : id}`,
						)
						.join('\n')}`,
			)
			.join('\n\n')
		await this.readOnly(
			this.notes.get(this.key('series', universeId))?.path ??
				(await this.freePath('', 'Series', universeId)),
			{ lu_kind: 'series', lu_id: universeId },
			body,
		)
	}

	async pullComics(universeId: string) {
		const comics = await all((after) =>
			this.o.client.comics({ first: 100, after, universeId }),
		)
		for (const comic of comics.filter(
			(item) => item.universeId === universeId,
		)) {
			const key = this.key('comic', comic.id)
			const path =
				this.notes.get(key)?.path ??
				(await this.freePath(
					'Comics',
					safeName(comic.title, comic.id),
					comic.id,
				))
			await this.readOnly(
				path,
				{
					lu_kind: 'comic',
					lu_id: comic.id,
					title: comic.title,
					format: comic.format,
					genres: comic.genres,
					chapters: comic.chaptersCount,
					pages: comic.pageCountTotal,
					ai_model: comic.aiModel ?? undefined,
				},
				comic.description,
			)
		}
	}

	/** Written from Literary Universe on every sync; edit these there. */
	async readOnly(path: string, meta: Meta, body: string) {
		const text = render(
			this.o.yaml,
			{
				...meta,
				lu_read_only: 'Edit this on Literary Universe; sync replaces it.',
			},
			body,
		)
		if ((await this.o.files.read(path)) === text) return
		const existed = await this.o.files.exists(path)
		await this.o.files.write(path, text)
		;(existed ? this.report.updated : this.report.created).push(path)
	}

	// --- Push ---

	/** Push only what the pull covers: the wanted languages and, in story scope, that story. */
	inScope(kind: string, note: Note, key: string) {
		const language = str(note.meta.lu_language)
		if (language ? !this.wanted(language) : this.skipped.has(key)) return false
		const { scope } = this.o
		const id = str(note.meta.lu_id)
		if (scope.kind === 'universe') {
			// A note copied in from another universe's folder stays out.
			if (kind === 'universe' || kind === 'universe-translation')
				return id === scope.universeId
			return this.listed.has(kind === 'chapter' ? str(note.meta.lu_story) : id)
		}
		if (scope.kind !== 'story') return true
		if (kind === 'chapter') return str(note.meta.lu_story) === scope.storyId
		return kind === 'story' && id === scope.storyId
	}

	async push() {
		for (const [key, note] of [...this.notes]) {
			const kind = str(note.meta.lu_kind) || 'chapter'
			if (['series', 'comic'].includes(kind)) continue
			if (!this.inScope(kind, note, key) || this.deferred.has(note)) continue
			if (note.meta.lu_conflict) {
				if (await this.o.files.exists(str(note.meta.lu_conflict))) {
					if (!this.report.conflicts.some((line) => line.endsWith(note.path)))
						this.report.conflicts.push(`Unresolved: ${note.path}`)
					continue
				}
				delete note.meta.lu_conflict
			}
			await this.attempt(note.path, () => this.pushNote(kind, note))
		}
		await this.pushOrder()
		for (const note of this.fresh)
			await this.attempt(note.path, () => this.create(note))
	}

	async pushNote(kind: string, note: Note) {
		const { client } = this.o
		const id = str(note.meta.lu_id)
		const aiModel = str(note.meta.ai_model) || undefined
		if (kind === 'chapter') {
			const original = note.meta.sequence !== undefined
			const title = str(note.meta.title)
			const metaHash = await this.chapterMetaHash(
				title,
				original ? note.meta.sequence : 0,
			)
			if (
				note.meta.lu_meta &&
				metaHash !== note.meta.lu_meta &&
				title &&
				!this.heldTitles.has(note)
			) {
				const header = this.chapterOrder
					.get(str(note.meta.lu_story))
					?.find((chapter) => chapter.id === id)
				if (!header || header.title !== title || !original) {
					await client.renameChapter({
						id,
						title,
						language: original ? undefined : str(note.meta.lu_language),
					})
					// pushOrder records the title in `lu_meta` only once the server has it.
					if (header) header.title = title
				}
				if (!original) {
					note.meta.lu_meta = metaHash
					await this.save(note)
				}
				// The original's new sequence is saved after the reorder.
			}
			const hash = await this.chapterHash(note)
			if (hash === note.meta.lu_hash) return
			const expectedVersion = str(note.meta.lu_version)
			const language = str(note.meta.lu_language)
			// The model is the chapter's: a note sends it only when the author
			// changed it there, so another language's edit can't undo it.
			const changed = (item: Note) =>
				str(item.meta.ai_model) !== str(item.meta.lu_ai)
			const model = changed(note) ? aiModel : undefined
			const saved = await client.saveDraft({
				id,
				language,
				expectedVersion,
				markdown: note.body,
				aiModel: model,
				operationId: await sha256(
					`${id}:${language}:${expectedVersion}:${hash}`,
				),
			})
			note.meta.lu_version = saved.version
			note.meta.lu_hash = hash
			note.meta.lu_updated = saved.draft.updatedAt
			if (model) note.meta.lu_ai = model
			await this.save(note)
			this.report.pushed.push(note.path)
			// The server took expectedVersion, so no other language changed meanwhile.
			for (const [key, other] of this.notes)
				if (
					other !== note &&
					key.startsWith(`chapter:${id}:`) &&
					str(other.meta.lu_version) === expectedVersion &&
					this.inScope('chapter', other, key) &&
					!this.deferred.has(other)
				) {
					// A language whose model the author left alone takes the new one.
					if (model && !changed(other)) {
						const unedited =
							(await this.chapterHash(other)) === other.meta.lu_hash
						other.meta.ai_model = model
						other.meta.lu_ai = model
						if (unedited) other.meta.lu_hash = await this.chapterHash(other)
					}
					other.meta.lu_version = saved.version
					await this.save(other)
				}
			return
		}
		const hasher =
			kind === 'entry'
				? this.entryHash
				: kind === 'story'
					? this.storyHash
					: kind === 'universe'
						? this.universeHash
						: this.translationHash
		let hash = await hasher(note)
		if (hash === note.meta.lu_hash) return
		const expectedVersion = str(note.meta.lu_version) || undefined
		/** The version read back, unless an edit on the site landed after the push. */
		const holds = async (meta: Meta, body: string | null | undefined) =>
			(await hasher({ path: note.path, meta, body: (body ?? '').trim() })) === hash
		const readBack = async (
			meta: Meta,
			body: string | null | undefined,
			version: string,
		) => ((await holds(meta, body)) ? version : note.meta.lu_version)
		// The cover goes first: a refused image leaves the text unsent too, and
		// both go together once the image is right. When only the cover changed,
		// the details are not sent: a cover artist may not change them.
		if (kind === 'story') {
			const sent = await this.pushCover('story', note, id)
			hash = await hasher(note)
			let story = sent ? await client.story({ id }) : null
			if (
				!story ||
				!(await holds(
					await this.storyMeta(story, dirname(note.path)),
					story.description,
				))
			) {
				await client.updateStory({
					storyId: id,
					expectedVersion,
					input: {
						title: str(note.meta.title),
						description: note.body,
						...(list(note.meta.genres).length
							? { genres: list(note.meta.genres) }
							: {}),
						tags: list(note.meta.tags),
						...(note.meta.rating ? { rating: str(note.meta.rating) } : {}),
						...(note.meta.license ? { license: str(note.meta.license) } : {}),
						aiModel,
					},
				})
				story = await client.story({ id })
			}
			if (story)
				note.meta.lu_version = await readBack(
					await this.storyMeta(story, dirname(note.path)),
					story.description,
					story.version,
				)
		} else if (kind === 'universe') {
			const sent = await this.pushCover('universe', note, id)
			hash = await hasher(note)
			let universe = sent ? await client.universe({ id }) : null
			if (
				!universe ||
				!(await holds(
					await this.universeMeta(universe, dirname(note.path)),
					universe.description,
				))
			) {
				await client.updateUniverse({
					universeId: id,
					expectedVersion,
					input: {
						title: str(note.meta.title),
						description: note.body,
						...(note.meta.genre ? { genre: str(note.meta.genre) } : {}),
						...(note.meta.rating ? { rating: str(note.meta.rating) } : {}),
						...(note.meta.license ? { license: str(note.meta.license) } : {}),
						aiModel,
					},
				})
				universe = await client.universe({ id })
			}
			if (universe)
				note.meta.lu_version = await readBack(
					await this.universeMeta(universe, dirname(note.path)),
					universe.description,
					universe.version,
				)
		} else if (kind === 'universe-translation') {
			const saved = await client.updateUniverseTranslation({
				universeId: id,
				language: str(note.meta.lu_language),
				expectedRevision: Number(note.meta.lu_version),
				input: { title: str(note.meta.title), description: note.body },
			})
			note.meta.lu_version = String(saved.revision)
		} else if (kind === 'entry') {
			// The note shows what the server kept, such as a section deleted here.
			const entry = await this.pushEntry(note, id, expectedVersion, aiModel)
			const pulled = this.entryNote(entry, !note.meta.lu_language)
			if (!note.meta.lu_language)
				Object.assign(
					pulled.meta,
					await this.entryImages(entry, note, dirname(note.path)),
				)
			const known = {
				...imageStates(note.meta),
				...this.sentImages.get(note),
			}
			const sent = { meta: note.meta, body: note.body }
			// A category renamed on the site leaves the folder as it is, and with it
			// the category it stands for.
			if (
				note.meta.lu_category !== undefined &&
				safeName(str(pulled.meta.lu_category), 'Uncategorized') !==
					basename(dirname(note.path))
			)
				pulled.meta.lu_category = note.meta.lu_category
			note.meta = { ...note.meta, ...pulled.meta, lu_version: entry.version }
			keepSynced(note.meta, known)
			note.body = pulled.body
			// ponytail: the hash reads the image files again, so one saved once more
			// while it was being sent counts as synced until it next changes; hash
			// with the digests as sent if that ever bites.
			note.meta.lu_hash = await this.entryHash(note)
			await this.record(note, sent)
			this.report.pushed.push(note.path)
			return
		}
		note.meta.lu_hash = hash
		await this.save(note)
		this.report.pushed.push(note.path)
	}

	/**
	 * Saves an entry note rewritten from the server's answer. One typed into
	 * meanwhile keeps its text, recorded as sent, so the typing pushes next.
	 */
	async record(note: Note, sent: { meta: Meta; body: string }) {
		const state = Object.fromEntries(
			Object.entries(note.meta).filter(([name]) => name.startsWith('lu_')),
		)
		const failures = this.report.failures.length
		if (await this.save(note)) return
		this.report.failures.length = failures
		this.deferred.delete(note)
		// The text and frontmatter as sent, with the new sync state.
		note.meta = {
			...Object.fromEntries(
				Object.entries(sent.meta).filter(([name]) => !name.startsWith('lu_')),
			),
			...state,
		}
		note.body = sent.body
		note.meta.lu_hash = await this.entryHash(note)
		await this.save(note)
	}

	async pushEntry(
		note: Note,
		id: string,
		expectedVersion: string | undefined,
		aiModel: string | undefined,
	) {
		const { client } = this.o
		const parsed = parseEntryBody(note.body)
		const language = str(note.meta.lu_language)
		const current = await client.encyclopediaEntry({
			id,
			language: language || undefined,
		})
		// A body as pulled sends no text: a `## ` line inside a field would split it.
		const pulled = current && this.entryNote(current, !language).body.trim()
		const same = current && note.body === pulled
		// Where the server's own text doesn't parse back to its fields, an edit
		// can't be told apart from a split field, which would become a new
		// (public) field: leave such an entry to the site.
		if (
			current &&
			!same &&
			JSON.stringify(parseEntryBody(pulled as string)) !==
				JSON.stringify({
					summary: (current.summary ?? '').trim(),
					fields: current.fields
						.filter((field) => TEXT_FIELDS.includes(field.type))
						.map((field) => ({
							title: field.title,
							text: (field.text ?? '').trim(),
						})),
				})
		)
			throw new LiteraryUniverseApiError(
				'BAD_USER_INPUT',
				'A section of this entry has a line starting with "## " inside its text; edit the entry on Literary Universe',
			)
		// Only text that changed: the server rebuilds rich text from what it gets.
		const summary =
			!same && parsed.summary !== (current?.summary ?? '').trim()
				? parsed.summary
				: undefined
		const fields = parsed.fields.filter(
			(field) =>
				!same &&
				field.text !==
				(
					current?.fields.find((item) => item.title === field.title)?.text ??
					''
				).trim(),
		)
		// For a translation, `current` is that edition: its titles and privacy.
		if (!same)
			refuseUnsafeSections(note.body, parsed.fields, current?.fields ?? [])
		if (language) {
			// The server finds a section by its original title: map each heading
			// through this edition's sections as they are now, by ID.
			const titles = (note.meta.lu_fields ?? {}) as Record<string, string>
			const source = fields.length
				? await client.encyclopediaEntry({ id })
				: undefined
			const lower = (title: string) => title.trim().toLowerCase()
			const originalTitle = (title: string) => {
				const field = current?.fields.find(
					(item) => lower(item.title) === lower(title),
				)
				return (
					(field && source?.fields.find((item) => item.id === field.id)?.title) ??
					titles[title] ??
					title
				)
			}
			// Two headings naming one section would leave only the last text.
			const targets = parsed.fields.map((field) =>
				lower(originalTitle(field.title)),
			)
			if (targets.some((title, index) => targets.indexOf(title) !== index))
				throw new LiteraryUniverseApiError(
					'BAD_USER_INPUT',
					'Two headings in this translation name the same section; keep one',
				)
			return client.translateEncyclopediaEntry({
				id,
				language,
				expectedVersion,
				name: str(note.meta.name) || undefined,
				pronunciation: str(note.meta.pronunciation),
				summary,
				fields: fields.map((field) => ({
					title: originalTitle(field.title),
					translatedTitle: field.title,
					text: field.text,
				})),
			})
		}
		const parent = unlink(note.meta.parent)
		const related = list(note.meta.related).map(unlink)
		// The folder is the category as a file name; send it only when the note moved.
		const folder = basename(dirname(note.path))
		// Against the category last synced: one renamed on the site is no move.
		const category = safeName(
			str(note.meta.lu_category) || current?.categoryTitle || 'Uncategorized',
			'Uncategorized',
		)
		const images = await this.entryImageChanges(note, id, current)
		this.sentImages.set(note, images.sent)
		return client.updateEncyclopediaEntry({
			id,
			expectedVersion,
			changes: {
				...images.changes,
				relatedRemove: (current?.related ?? [])
					.map((item) => item.name)
					.filter((name) => !related.includes(name)),
				name: str(note.meta.name) || basename(note.path),
				pronunciation: str(note.meta.pronunciation),
				tags: list(note.meta.tags),
				categoryTitle: folder !== category ? folder : undefined,
				parentName: parent || null,
				relatedAdd: related,
				summary,
				fields,
				aiModel,
			},
		})
	}

	/** Chapters whose `sequence` changed locally go where it says; the rest keep their order. */
	async pushOrder() {
		for (const [storyId, chapters] of this.chapterOrder)
			await this.attempt(
				`Chapter order of ${this.storyDirs.get(storyId) || storyId}`,
				() => this.pushStoryOrder(storyId, chapters),
			)
	}

	async pushStoryOrder(storyId: string, chapters: Chapter[]) {
		const notes = chapters.map((chapter) =>
			this.notes.get(this.key('chapter', chapter.id, chapter.language)),
		)
		// A note waiting on its conflict copy neither moves nor is moved.
		const held = (note?: Note) =>
			Boolean(
				note?.meta.lu_conflict ||
					(note && (this.deferred.has(note) || this.heldTitles.has(note))),
			)
		// Moved: a numeric `sequence` other than the chapter's place. A new title is no move.
		const targets = chapters.map((chapter, index) => {
			const sequence = notes[index]?.meta.sequence
			return !held(notes[index]) &&
				typeof sequence === 'number' &&
				Number.isFinite(sequence) &&
				sequence !== chapter.sequence + 1
				? sequence
				: undefined
		})
		const indexes = chapters.map((_, index) => index)
		const moved = indexes
			.filter((index) => targets[index] !== undefined)
			.sort(
				(a, b) => Number(targets[a]) - Number(targets[b]) || a - b,
			)
		if (moved.length) {
			// Fill the places in turn: a moved chapter once its place is reached, else the next unmoved.
			const unmoved = indexes.filter((index) => targets[index] === undefined)
			const order = indexes.map((position) => {
				const next =
					moved.length &&
					(!unmoved.length || Number(targets[moved[0]]) <= position + 1)
						? moved.shift()
						: unmoved.shift()
				return chapters[next as number].id
			})
			if (order.some((id, index) => id !== chapters[index].id)) {
				await this.o.client.reorderChapters({ storyId, chapterIds: order })
				this.report.pushed.push(
					`Chapter order of ${this.storyDirs.get(storyId) || storyId}`,
				)
			}
			order.forEach((id, index) => {
				const note = this.notes.get(
					this.key('chapter', id, chapters[0].language),
				)
				if (note && !held(note)) note.meta.sequence = index + 1
			})
		}
		for (const [index, note] of notes.entries()) {
			// A title the server doesn't have yet (its rename failed) stays pending.
			if (
				!note ||
				held(note) ||
				chapters[index].title !== str(note.meta.title) ||
				!Number.isFinite(note.meta.sequence)
			)
				continue
			const hash = await this.chapterMetaHash(
				note.meta.title,
				note.meta.sequence,
			)
			// A move that left the order as it was still rewrites its `sequence`.
			if (hash === note.meta.lu_meta && targets[index] === undefined) continue
			note.meta.lu_meta = hash
			if (await this.save(note))
				await this.rename(
					note,
					chapterFileName(Number(note.meta.sequence), str(note.meta.title)),
					str(note.meta.lu_id),
				)
		}
	}

	/** A note with `lu_kind` and no `lu_id` becomes a new chapter or entry. */
	async create(note: Note) {
		const { client } = this.o
		const kind = str(note.meta.lu_kind)
		const aiModel = str(note.meta.ai_model) || undefined
		if (kind === 'chapter') {
			const dir = dirname(note.path)
			const storyId = [...this.storyDirs].find(
				([, folder]) => folder === dir,
			)?.[0]
			if (!storyId)
				throw new LiteraryUniverseApiError(
					'BAD_USER_INPUT',
					'A new chapter belongs in a story folder, next to its Story.md',
				)
			const language = this.storyLanguages.get(storyId) ?? ''
			const asked = str(note.meta.lu_language)
			if (asked && asked !== language)
				throw new LiteraryUniverseApiError(
					'BAD_USER_INPUT',
					`A new chapter is created in the story's language (${language}); create it there first, then translate it`,
				)
			if (!this.wanted(language)) return
			const title =
				str(note.meta.title) || basename(note.path).replace(/^\d+\s+/, '')
			const created = await client.createChapter({
				storyId,
				title,
				markdown: note.body,
				aiModel,
				operationId: await sha256(`${storyId}:${note.path}:${note.body}`),
			})
			const draft = await client.draft({
				id: created.id,
				language: created.language,
			})
			note.meta = {
				...note.meta,
				lu_id: created.id,
				lu_story: storyId,
				lu_language: created.language,
				lu_version: created.version,
				lu_ai: aiModel,
				lu_hash: await this.chapterHash(note),
				lu_updated: draft.updatedAt,
				title: created.title,
				sequence: created.sequence + 1,
				lu_meta: await this.chapterMetaHash(
					created.title,
					created.sequence + 1,
				),
			}
			if (await this.save(note))
				await this.rename(
					note,
					chapterFileName(created.sequence + 1, created.title),
					created.id,
				)
			this.report.pushed.push(note.path)
			return
		}
		if (kind === 'entry' && this.o.scope.kind === 'universe') {
			// A new entry is written in the universe's language.
			if (this.skipped.has(this.key('universe', this.o.scope.universeId)))
				return
			const parsed = parseEntryBody(note.body)
			refuseUnsafeSections(note.body, parsed.fields, [])
			const name = str(note.meta.name) || basename(note.path)
			const parent = unlink(note.meta.parent)
			// A note whose images are refused creates nothing.
			const plan = await this.entryImagePlan(note)
			let entry = await client.createEncyclopediaEntry({
				universeId: this.o.scope.universeId,
				name,
				categoryTitle: basename(dirname(note.path)),
				pronunciation: str(note.meta.pronunciation) || undefined,
				tags: list(note.meta.tags),
				parentName: parent || undefined,
				relatedAdd: list(note.meta.related).map(unlink),
				summary: parsed.summary,
				fields: parsed.fields,
				aiModel,
			})
			// An image upload names the entry, so images follow once it exists.
			let uploaded: Record<string, ImageState> = {}
			let failure: unknown
			try {
				const images = await this.entryImageChanges(note, entry.id, entry, plan)
				if (Object.keys(images.changes).length)
					entry = await client.updateEncyclopediaEntry({
						id: entry.id,
						expectedVersion: entry.version,
						changes: images.changes,
					})
				uploaded = images.sent
				this.sentImages.set(note, uploaded)
			} catch (error) {
				failure = error
			}
			const pulled = this.entryNote(entry, true)
			Object.assign(
				pulled.meta,
				await this.entryImages(entry, note, dirname(note.path)),
			)
			const sent = { meta: note.meta, body: note.body }
			const { cover, images, ai_images } = note.meta
			note.meta = { ...pulled.meta, lu_version: entry.version }
			keepSynced(note.meta, uploaded)
			note.body = pulled.body
			note.meta.lu_hash = await this.entryHash(note)
			// Images that did not go up stay named and unsynced: the next sync sends them.
			// So do the ones named where image files cannot be read.
			if (failure || !this.images)
				Object.assign(note.meta, { cover, images, ai_images })
			await this.record(note, sent)
			this.report.pushed.push(note.path)
			if (failure) throw failure
			return
		}
		throw new LiteraryUniverseApiError(
			'BAD_USER_INPUT',
			`Only chapters and, in a universe, encyclopedia entries can be created from a note (lu_kind: ${kind})`,
		)
	}
}
