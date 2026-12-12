import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { beforeEach, test } from 'node:test'
import {
	entryBody,
	parseEntryBody,
	readVaultConfig,
	splitNote,
	syncVault,
	vaultStatus,
	writeVaultConfig,
} from '../dist/esm/vault.js'

// YAML is a superset of JSON: one `key: <json>` line per value is enough here.
const yaml = {
	stringify: (value) =>
		Object.entries(value)
			.map(([key, item]) => `${key}: ${JSON.stringify(item)}`)
			.join('\n'),
	parse: (text) =>
		Object.fromEntries(
			text
				.split('\n')
				.filter(Boolean)
				.map((line) => {
					const at = line.indexOf(': ')
					return [line.slice(0, at), JSON.parse(line.slice(at + 2))]
				}),
		),
}

function memoryFiles(initial = {}) {
	const store = new Map(Object.entries(initial))
	return {
		store,
		list: async () => [...store.keys()].filter((path) => path.endsWith('.md')),
		read: async (path) => store.get(path),
		write: async (path, text) => void store.set(path, text),
		rename: async (from, to) => {
			store.set(to, store.get(from))
			store.delete(from)
		},
		exists: async (path) => store.has(path),
	}
}

/** Just enough of Literary Universe for the engine, with every call recorded. */
function fakeServer() {
	const calls = []
	const listed = []
	const page = (nodes) => ({
		nodes,
		pageInfo: { endCursor: null, hasNextPage: false },
	})
	const state = {
		universe: {
			id: 'u1',
			title: 'Struggle',
			language: 'en',
			description: 'A galaxy.',
			genre: 'scifi',
			rating: 'teen',
			license: 'cc-by',
			aiModel: null,
			version: 'uv1',
			translations: [],
		},
		story: {
			id: 's1',
			universeId: 'u1',
			title: 'Balance',
			language: 'en',
			description: 'War.',
			genres: ['scifi'],
			tags: [],
			rating: 'teen',
			license: 'cc-by',
			aiModel: null,
			version: 'sv1',
			translations: ['cs'],
		},
		chapters: [
			{
				id: 'c1',
				sequence: 0,
				title: 'One',
				markdown: 'First.',
				version: 'v1',
				updatedAt: 't1',
			},
			{
				id: 'c2',
				sequence: 1,
				title: 'Two',
				markdown: 'Second.',
				version: 'v1',
				updatedAt: 't1',
			},
		],
		translations: {
			c1: {
				title: 'Jedna',
				markdown: 'První.',
				updatedAt: 't1',
			},
		},
		entry: {
			id: 'e1',
			universeId: 'u1',
			name: 'Nemo',
			categoryTitle: 'Characters',
			language: 'en',
			pronunciation: null,
			tags: ['captain'],
			summary: 'A captain.',
			parent: null,
			related: [{ id: 'e2', name: 'Nautilus' }],
			fields: [
				{
					id: 'f1',
					title: 'Biography',
					type: 'textarea',
					private: false,
					text: 'Born a prince.',
				},
				{ id: 'f2', title: 'Map', type: 'image', private: false, text: null },
			],
			aiModel: null,
			version: 'ev1',
			released: [
				{
					language: 'en',
					audience: 'READERS',
					revision: 1,
					version: 'ev1',
					publishedAt: 'x',
				},
			],
		},
	}
	const chapterHeader = (chapter, language) => ({
		id: chapter.id,
		storyId: 's1',
		sequence: chapter.sequence,
		title:
			language === 'en' ? chapter.title : state.translations[chapter.id]?.title,
		language,
		hasDraft: language === 'en' || Boolean(state.translations[chapter.id]),
		// One version for every language of a chapter, as on the server.
		version: chapter.version,
		updatedAt:
			language === 'en'
				? chapter.updatedAt
				: state.translations[chapter.id]?.updatedAt,
		publishedAt: null,
	})
	const record = (name, input) => calls.push([name, input])
	const client = {
		universe: async () => state.universe,
		stories: async (input) => {
			listed.push(['stories', input.universeId])
			return page([
				{ id: 's1', title: state.story.title, universeId: 'u1' },
				{ id: 'other', title: 'Elsewhere', universeId: null },
			])
		},
		story: async ({ id }) => (id === 's1' ? state.story : null),
		chapters: async ({ language }) =>
			page(
				// Paged by ID, as the API does, not in reading order.
				[...state.chapters]
					.sort((a, b) => b.id.localeCompare(a.id))
					.map((chapter) => chapterHeader(chapter, language))
					.filter((chapter) => chapter.hasDraft),
			),
		draft: async ({ id, language }) => {
			const chapter = state.chapters.find((item) => item.id === id)
			const edition = language === 'en' ? chapter : state.translations[id]
			return {
				id,
				storyId: 's1',
				sequence: chapter.sequence,
				language,
				...edition,
				version: chapter.version,
				aiModel: chapter.aiModel ?? null,
			}
		},
		saveDraft: async (input) => {
			record('saveDraft', input)
			const chapter = state.chapters.find((item) => item.id === input.id)
			if (chapter.version !== input.expectedVersion)
				throw Object.assign(new Error('stale'), { code: 'VERSION_CONFLICT' })
			const edition =
				input.language === 'en' ? chapter : state.translations[input.id]
			edition.markdown = input.markdown
			if (input.aiModel) chapter.aiModel = input.aiModel
			chapter.version = `${chapter.version}+`
			edition.updatedAt = `${edition.updatedAt}+`
			return {
				version: chapter.version,
				draft: { updatedAt: edition.updatedAt },
			}
		},
		renameChapter: async (input) => {
			record('renameChapter', input)
			state.chapters.find((item) => item.id === input.id).title = input.title
		},
		reorderChapters: async (input) => {
			record('reorderChapters', input)
			input.chapterIds.forEach((id, index) => {
				state.chapters.find((item) => item.id === id).sequence = index
			})
		},
		createChapter: async (input) => {
			record('createChapter', input)
			const chapter = {
				id: 'c3',
				sequence: state.chapters.length,
				title: input.title,
				markdown: input.markdown,
				version: 'v1',
				updatedAt: 't1',
			}
			state.chapters.push(chapter)
			return {
				id: 'c3',
				storyId: 's1',
				language: 'en',
				sequence: chapter.sequence,
				title: chapter.title,
				version: 'v1',
			}
		},
		updateStory: async (input) => {
			record('updateStory', input)
			const { title, description, tags, genres } = input.input
			Object.assign(state.story, { title, description, tags, genres })
			state.story.version = `${state.story.version}+`
		},
		updateUniverse: async (input) => record('updateUniverse', input),
		encyclopediaEntries: async () =>
			page([
				{
					...state.entry,
					hasImages: Boolean(state.entry.cover),
					editions: [
						{ language: 'en', version: state.entry.version, releasedRevision: 1 },
					],
				},
			]),
		encyclopediaEntry: async () => state.entry,
		updateEncyclopediaEntry: async (input) => {
			record('updateEncyclopediaEntry', input)
			state.entry.version = 'ev2'
			return state.entry
		},
		createEncyclopediaEntry: async (input) => {
			record('createEncyclopediaEntry', input)
			return {
				...state.entry,
				id: 'e9',
				name: input.name,
				version: 'n1',
				related: [],
				tags: [],
				summary: input.summary,
				fields: [],
			}
		},
		series: async () => [
			{ id: 'r1', title: 'Reading order', storyIds: ['s1'] },
		],
		comics: async (input) => {
			listed.push(['comics', input.universeId])
			return page([
				{
					id: 'k1',
					title: 'Skyward',
					universeId: 'u1',
					format: 'webtoon',
					genres: [],
					chaptersCount: 1,
					pageCountTotal: 3,
					description: 'Up.',
					aiModel: null,
				},
			])
		},
	}
	return { client, state, calls, listed }
}

let server
let files
const sync = (extra = {}) =>
	syncVault({
		client: server.client,
		files,
		yaml,
		scope: { kind: 'universe', universeId: 'u1' },
		...extra,
	})
const note = (path) => splitNote(files.store.get(path), yaml)
const edit = (path, change) => {
	const { meta, body } = note(path)
	const next = change({ meta, body }) ?? { meta, body }
	files.store.set(
		path,
		`---\n${yaml.stringify(next.meta)}\n---\n\n${next.body}\n`,
	)
}

beforeEach(() => {
	server = fakeServer()
	files = memoryFiles({ 'Notes/plan.md': '# My own notes' })
})

test('pulls a universe as notes and changes nothing on a second sync', async () => {
	const first = await sync()
	assert.deepEqual(first.failures, [])
	assert.deepEqual([...files.store.keys()].sort(), [
		'Comics/Skyward.md',
		'Encyclopedia/Characters/Nemo.md',
		'Notes/plan.md',
		'Series.md',
		'Stories/Balance/01 Jedna.cs.md',
		'Stories/Balance/01 One.md',
		'Stories/Balance/02 Two.md',
		'Stories/Balance/Story.md',
		'Universe.md',
	])
	const chapter = note('Stories/Balance/01 One.md')
	assert.equal(chapter.body, 'First.')
	assert.equal(chapter.meta.title, 'One')
	assert.equal(chapter.meta.sequence, 1)
	assert.equal(note('Stories/Balance/01 Jedna.cs.md').meta.sequence, undefined)
	const entry = note('Encyclopedia/Characters/Nemo.md')
	assert.equal(entry.body, 'A captain.\n\n## Biography\n\nBorn a prince.')
	assert.deepEqual(entry.meta.related, ['[[Nautilus]]'])
	assert.deepEqual(entry.meta.lu_released, { readers: 1 })
	assert.match(files.store.get('Series.md'), /1\. \[\[Balance\]\]/)
	assert.equal(files.store.get('Notes/plan.md'), '# My own notes')
	// The server filters by universe; listing everything the account can write is slow.
	assert.deepEqual(server.listed, [
		['stories', 'u1'],
		['comics', 'u1'],
	])

	const second = await sync()
	assert.deepEqual(
		[second.created, second.updated, second.pushed, second.conflicts],
		[[], [], [], []],
	)
	assert.deepEqual(server.calls, [])
})

test('pushes an edited chapter with its version and AI disclosure', async () => {
	await sync()
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, ai_model: 'claude-opus-5-5' },
		body: `${body}\n\nMore.`,
	}))
	const report = await sync()
	assert.deepEqual(report.pushed, ['Stories/Balance/02 Two.md'])
	const [[name, input]] = server.calls
	assert.equal(name, 'saveDraft')
	assert.deepEqual(
		{
			id: input.id,
			expectedVersion: input.expectedVersion,
			markdown: input.markdown,
			aiModel: input.aiModel,
		},
		{
			id: 'c2',
			expectedVersion: 'v1',
			markdown: 'Second.\n\nMore.',
			aiModel: 'claude-opus-5-5',
		},
	)
	server.calls.length = 0
	assert.deepEqual((await sync()).pushed, [])
	assert.deepEqual(server.calls, [])
})

test('keeps both sides when a chapter changed here and on Literary Universe', async () => {
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta }) => ({ meta, body: 'Mine.' }))
	Object.assign(server.state.chapters[0], {
		markdown: 'Theirs.',
		version: 'v2',
		updatedAt: 't2',
	})
	const report = await sync()
	assert.equal(report.conflicts.length, 1)
	assert.equal(note('Stories/Balance/01 One.md').body, 'Mine.')
	assert.equal(
		note('Stories/Balance/01 One (Literary Universe).md').body,
		'Theirs.',
	)
	assert.deepEqual(server.calls, [])
	// Held back while the copy exists, then pushed on the server's version.
	files.store.delete('Stories/Balance/01 One (Literary Universe).md')
	await sync()
	assert.equal(server.calls[0][1].expectedVersion, 'v2')
	assert.equal(server.state.chapters[0].markdown, 'Mine.')
})

test('takes a change made only on Literary Universe and brings back a deleted note', async () => {
	await sync()
	Object.assign(server.state.chapters[1], {
		markdown: 'Rewritten.',
		version: 'v2',
		updatedAt: 't2',
	})
	files.store.delete('Stories/Balance/01 One.md')
	const report = await sync()
	assert.deepEqual(report.updated, ['Stories/Balance/02 Two.md'])
	assert.deepEqual(report.created, ['Stories/Balance/01 One.md'])
	assert.equal(note('Stories/Balance/02 Two.md').body, 'Rewritten.')
	assert.deepEqual(server.calls, [])
})

test('renames and reorders chapters from their frontmatter', async () => {
	await sync()
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, title: 'Prologue', sequence: 1 },
		body,
	}))
	await sync()
	assert.deepEqual(
		server.calls.map(([name]) => name),
		['renameChapter', 'reorderChapters'],
	)
	assert.deepEqual(server.calls[1][1].chapterIds, ['c2', 'c1'])
	assert.ok(files.store.has('Stories/Balance/01 Prologue.md'))
	assert.equal(note('Stories/Balance/01 Prologue.md').meta.sequence, 1)
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('creates a chapter from a note that asks for it', async () => {
	await sync()
	files.store.set(
		'Stories/Balance/Draft.md',
		`---\n${yaml.stringify({ lu_kind: 'chapter', title: 'Three', ai_model: 'claude-opus-5-5' })}\n---\n\nThird.\n`,
	)
	const report = await sync()
	assert.deepEqual(report.failures, [])
	const [name, input] = server.calls[0]
	assert.equal(name, 'createChapter')
	assert.deepEqual(
		{
			storyId: input.storyId,
			title: input.title,
			markdown: input.markdown,
			aiModel: input.aiModel,
		},
		{
			storyId: 's1',
			title: 'Three',
			markdown: 'Third.',
			aiModel: 'claude-opus-5-5',
		},
	)
	assert.equal(note('Stories/Balance/03 Three.md').meta.lu_id, 'c3')
	server.calls.length = 0
	assert.deepEqual((await sync()).created, [])
	assert.deepEqual(server.calls, [])
})

test('pushes entry edits, a category move and removed links', async () => {
	await sync()
	edit('Encyclopedia/Characters/Nemo.md', ({ meta, body }) => ({
		meta: { ...meta, related: [] },
		body: `${body}\n\n## Secrets\n\nHe hides.`,
	}))
	files.store.set(
		'Encyclopedia/Villains/Nemo.md',
		files.store.get('Encyclopedia/Characters/Nemo.md'),
	)
	files.store.delete('Encyclopedia/Characters/Nemo.md')
	await sync()
	const [[name, input]] = server.calls
	assert.equal(name, 'updateEncyclopediaEntry')
	assert.equal(input.expectedVersion, 'ev1')
	assert.equal(input.changes.categoryTitle, 'Villains')
	assert.deepEqual(input.changes.relatedRemove, ['Nautilus'])
	// Only what changed: untouched text keeps its formatting on the server.
	assert.equal(input.changes.summary, undefined)
	assert.deepEqual(input.changes.fields, [
		{ title: 'Secrets', text: 'He hides.' },
	])
	assert.equal(note('Encyclopedia/Villains/Nemo.md').meta.lu_version, 'ev2')
})

test('creates an entry from a note in a category folder', async () => {
	await sync()
	files.store.set(
		'Encyclopedia/Ships/Nautilus II.md',
		`---\n${yaml.stringify({ lu_kind: 'entry', tags: ['ship'] })}\n---\n\nA submarine.\n\n## Crew\n\nForty.\n`,
	)
	await sync()
	const [name, input] = server.calls[0]
	assert.equal(name, 'createEncyclopediaEntry')
	assert.deepEqual(
		{
			name: input.name,
			categoryTitle: input.categoryTitle,
			summary: input.summary,
			fields: input.fields,
		},
		{
			name: 'Nautilus II',
			categoryTitle: 'Ships',
			summary: 'A submarine.',
			fields: [{ title: 'Crew', text: 'Forty.' }],
		},
	)
	assert.equal(note('Encyclopedia/Ships/Nautilus II.md').meta.lu_id, 'e9')
})

test('pushes story details with their version', async () => {
	await sync()
	edit('Stories/Balance/Story.md', ({ meta }) => ({
		meta: { ...meta, tags: ['war'] },
		body: 'War and peace.',
	}))
	await sync()
	assert.deepEqual(server.calls[0], [
		'updateStory',
		{
			storyId: 's1',
			expectedVersion: 'sv1',
			input: {
				title: 'Balance',
				description: 'War and peace.',
				genres: ['scifi'],
				tags: ['war'],
				rating: 'teen',
				license: 'cc-by',
				aiModel: undefined,
			},
		},
	])
})

test('adopts chapter notes from earlier plugin versions', async () => {
	files.store.set(
		'Stories/Balance/1 Old name.md',
		`---\n${yaml.stringify({ lu_id: 'c1', lu_story: 's1', lu_language: 'en', lu_version: 'v1', lu_updated: 't1', lu_hash: createHash('sha256').update('First.').digest('hex') })}\n---\n\nFirst.\n`,
	)
	await sync()
	assert.ok(!files.store.has('Stories/Balance/1 Old name.md'))
	assert.deepEqual(note('Stories/Balance/01 One.md').meta.title, 'One')
	assert.deepEqual(server.calls, [])
})

test('syncs only the chosen language', async () => {
	await sync({ language: 'cs' })
	assert.deepEqual(
		[...files.store.keys()]
			.filter((path) => path.startsWith('Stories/'))
			.sort(),
		['Stories/Balance/01 Jedna.cs.md', 'Stories/Balance/Story.md'],
	)
})

test('entry bodies round-trip and the config is checked', async () => {
	const body = entryBody('Sum.', [
		{ title: 'A', private: false, text: 'x' },
		{ title: 'B', private: true, text: 'y\n\nz' },
	])
	assert.deepEqual(parseEntryBody(body), {
		summary: 'Sum.',
		fields: [
			{ title: 'A', text: 'x' },
			{ title: 'B', text: 'y\n\nz' },
		],
	})
	const store = memoryFiles()
	assert.equal(await readVaultConfig(store), undefined)
	await writeVaultConfig(store, {
		version: 1,
		baseUrl: 'https://x',
		scope: { kind: 'story', storyId: 's1' },
	})
	assert.equal((await readVaultConfig(store)).scope.storyId, 's1')
	await store.write('.lu/vault.json', '{"version":2}')
	await assert.rejects(readVaultConfig(store), { code: 'INVALID_PROJECT' })
})

test('reports offline what the next sync would push', async () => {
	await sync()
	const status = () =>
		vaultStatus({ files, yaml, scope: { kind: 'universe', universeId: 'u1' } })
	assert.deepEqual(await status(), [])
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta,
		body: `${body} More.`,
	}))
	edit('Encyclopedia/Characters/Nemo.md', ({ meta, body }) => ({
		meta: { ...meta, tags: [] },
		body,
	}))
	files.store.set(
		'Stories/Balance/New.md',
		'---\nlu_kind: "chapter"\n---\n\nText.\n',
	)
	assert.deepEqual(
		(await status()).map(({ path, state }) => [path, state]),
		[
			['Encyclopedia/Characters/Nemo.md', 'edited'],
			['Stories/Balance/02 Two.md', 'edited'],
			['Stories/Balance/New.md', 'new'],
		],
	)
})

test('a save in one language does not wedge another edited in the same sync', async () => {
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta }) => ({ meta, body: 'Again.' }))
	edit('Stories/Balance/01 Jedna.cs.md', ({ meta }) => ({
		meta,
		body: 'Znovu.',
	}))
	const report = await sync()
	assert.deepEqual([report.conflicts, report.failures], [[], []])
	assert.equal(server.state.chapters[0].markdown, 'Again.')
	assert.equal(server.state.translations.c1.markdown, 'Znovu.')
	assert.ok(
		!files.store.has('Stories/Balance/01 Jedna.cs (Literary Universe).md'),
	)
	server.calls.length = 0
	assert.deepEqual((await sync()).failures, [])
	assert.deepEqual(server.calls, [])
})

test('moves a chapter later to the place its sequence names', async () => {
	server.state.chapters.push({
		id: 'c3',
		sequence: 2,
		title: 'Three',
		markdown: 'Third.',
		version: 'v1',
		updatedAt: 't1',
	})
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta, body }) => ({
		meta: { ...meta, sequence: 3 },
		body,
	}))
	await sync()
	assert.deepEqual(server.calls[0][1].chapterIds, ['c2', 'c3', 'c1'])
	assert.equal(note('Stories/Balance/03 One.md').meta.sequence, 3)
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('pushes only changed entry text and keeps a category with punctuation', async () => {
	server.state.entry.categoryTitle = 'Places: Cities'
	await sync()
	const path = 'Encyclopedia/Places Cities/Nemo.md'
	edit(path, ({ meta, body }) => ({
		meta,
		body: body.replace('A captain.', 'A sailor.'),
	}))
	const report = await sync()
	assert.deepEqual(report.failures, [])
	const [[name, input]] = server.calls
	assert.equal(name, 'updateEncyclopediaEntry')
	assert.equal(input.changes.categoryTitle, undefined)
	assert.equal(input.changes.summary, 'A sailor.')
	assert.deepEqual(input.changes.fields, [])
})

test('does not overwrite a note typed into during the sync', async () => {
	await sync()
	const path = 'Stories/Balance/02 Two.md'
	edit(path, ({ meta, body }) => ({ meta, body: `${body} More.` }))
	const save = server.client.saveDraft
	server.client.saveDraft = async (input) => {
		const saved = await save(input)
		edit(path, ({ meta, body }) => ({ meta, body: `${body} Typing.` }))
		return saved
	}
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.equal(note(path).body, 'Second. More. Typing.')
	// The push is recorded, so the typing is a plain edit on the new version.
	assert.equal(note(path).meta.lu_version, 'v1+')
	server.client.saveDraft = save
	server.calls.length = 0
	assert.deepEqual((await sync()).conflicts, [])
	assert.deepEqual(
		server.calls.map(([name, input]) => [name, input.expectedVersion]),
		[['saveDraft', 'v1+']],
	)
})

test('does not record a pulled change over typing during the sync', async () => {
	await sync()
	const path = 'Stories/Balance/02 Two.md'
	Object.assign(
		server.state.chapters.find((chapter) => chapter.id === 'c2'),
		{ markdown: 'Second, revised.', version: 'v2', updatedAt: 't2' },
	)
	const draft = server.client.draft
	server.client.draft = async (input) => {
		const fetched = await draft(input)
		edit(path, ({ meta, body }) => ({ meta, body: `${body} Typing.` }))
		return fetched
	}
	const report = await sync()
	server.client.draft = draft
	assert.deepEqual(report.failures, [`${path}: changed during sync; sync again`])
	assert.equal(note(path).body, 'Second. Typing.')
	assert.equal(note(path).meta.lu_version, 'v1')
	// Both texts survive: the next sync keeps the typing and shows the server's.
	assert.equal((await sync()).conflicts.length, 1)
	assert.equal(note(path).body, 'Second. Typing.')
})

test('keeps an existing file where a note would go', async () => {
	files.store.set('Universe.md', '# My own universe notes')
	await sync()
	assert.equal(files.store.get('Universe.md'), '# My own universe notes')
	assert.equal(note('Universe (u1).md').meta.lu_id, 'u1')
	assert.deepEqual((await sync()).created, [])
})

const addChapters = (...titles) => {
	for (const title of titles)
		server.state.chapters.push({
			id: `c${server.state.chapters.length + 1}`,
			sequence: server.state.chapters.length,
			title,
			markdown: `${title}.`,
			version: 'v1',
			updatedAt: 't1',
		})
}

test('swaps two chapters', async () => {
	addChapters('Three', 'Four')
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta, body }) => ({
		meta: { ...meta, sequence: 2 },
		body,
	}))
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, sequence: 1 },
		body,
	}))
	await sync()
	assert.deepEqual(server.calls[0][1].chapterIds, ['c2', 'c1', 'c3', 'c4'])
	assert.ok(files.store.has('Stories/Balance/01 Two.md'))
	assert.ok(files.store.has('Stories/Balance/02 One.md'))
})

test('a renamed chapter is not moved', async () => {
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta, body }) => ({
		meta: { ...meta, title: 'Uno' },
		body,
	}))
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, sequence: 1 },
		body,
	}))
	await sync()
	assert.deepEqual(
		server.calls.map(([name]) => name),
		['renameChapter', 'reorderChapters'],
	)
	assert.deepEqual(server.calls[1][1].chapterIds, ['c2', 'c1'])
	assert.ok(files.store.has('Stories/Balance/02 Uno.md'))
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('an AI edit after another language was saved is no conflict', async () => {
	await sync()
	await server.client.saveDraft({
		id: 'c1',
		language: 'cs',
		expectedVersion: 'v1',
		markdown: 'Upraveno.',
	})
	server.calls.length = 0
	edit('Stories/Balance/01 One.md', ({ meta }) => ({
		meta: { ...meta, ai_model: 'claude-opus-5-5' },
		body: 'Drafted.',
	}))
	const report = await sync()
	assert.deepEqual([report.conflicts, report.failures], [[], []])
	assert.deepEqual(
		server.calls.map(([name, input]) => [name, input.expectedVersion, input.aiModel]),
		[['saveDraft', 'v1+', 'claude-opus-5-5']],
	)
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('workshop scope keeps syncing a story the listing no longer names', async () => {
	const scope = { kind: 'workshop', folder: 'Workshop' }
	const listing = (nodes) => async () => ({
		nodes,
		pageInfo: { endCursor: null, hasNextPage: false },
	})
	server.client.stories = listing([{ id: 's1', title: 'Balance' }])
	assert.deepEqual((await sync({ scope })).failures, [])
	// An organization's story drops out of the listing; its notes are still here.
	server.client.stories = listing([])
	Object.assign(server.state.chapters[1], {
		markdown: 'Rewritten.',
		version: 'v2',
		updatedAt: 't2',
	})
	const report = await sync({ scope })
	assert.deepEqual(report.failures, [])
	assert.deepEqual(report.updated, ['Workshop/Balance/02 Two.md'])
	assert.equal(note('Workshop/Balance/02 Two.md').body, 'Rewritten.')
	// Chapter notes alone name the story, and the pull brings its Story.md back.
	files.store.delete('Workshop/Balance/Story.md')
	assert.deepEqual((await sync({ scope })).created, [
		'Workshop/Balance/Story.md',
	])
	// A newly listed story of the same title gets its own folder, not this one's,
	// even when the first note found for this story was moved somewhere else.
	const moved = files.store.get('Workshop/Balance/02 Two.md')
	const rest = [...files.store].filter(
		([path]) => !/Story\.md$|02 Two\.md$/.test(path),
	)
	files.store.clear()
	for (const [path, text] of [['Workshop/Elsewhere/02 Two.md', moved], ...rest])
		files.store.set(path, text)
	const { story, chapters } = server.client
	server.client.stories = listing([{ id: 's2', title: 'Balance' }])
	server.client.story = async ({ id }) => ({
		...(await story({ id: 's1' })),
		id,
		slug: `balance-${id}`,
	})
	server.client.chapters = async (input) =>
		input.storyId === 's1' ? chapters(input) : await listing([])()
	assert.deepEqual((await sync({ scope })).failures, [])
	assert.equal(note('Workshop/Elsewhere/Story.md').meta.lu_id, 's1')
	assert.equal(note('Workshop/Balance (balance-s2)/Story.md').meta.lu_id, 's2')
	assert.equal(files.store.has('Workshop/Balance/Story.md'), false)
	// A story whose title folder is another's stays where its chapter notes are.
	const move = (from, to) => {
		files.store.set(to, files.store.get(from))
		files.store.delete(from)
	}
	move('Workshop/Balance (balance-s2)/Story.md', 'Workshop/Balance/Story.md')
	files.store.delete('Workshop/Elsewhere/Story.md')
	const titled = (...ids) => listing(ids.map((id) => ({ id, title: 'Balance' })))
	server.client.stories = titled('s1', 's2')
	const placed = await sync({ scope })
	assert.deepEqual(placed.failures, [])
	assert.deepEqual(placed.created, ['Workshop/Elsewhere/Story.md'])
	// A slug folder that holds another story's notes, in any letter case, is not
	// shared: the id names the folder, and with that one taken too the pull is refused.
	move('Workshop/Balance/Story.md', 'Workshop/BALANCE (BALANCE-S3)/Story.md')
	server.client.stories = titled('s1', 's2', 's3')
	assert.deepEqual((await sync({ scope })).failures, [])
	assert.equal(note('Workshop/Balance (s3)/Story.md').meta.lu_id, 's3')
	move(
		'Workshop/BALANCE (BALANCE-S3)/Story.md',
		'Workshop/Balance (balance-s4)/Story.md',
	)
	move('Workshop/Balance (s3)/Story.md', 'Workshop/Balance (s4)/Story.md')
	server.client.stories = titled('s1', 's2', 's3', 's4')
	const refused = await sync({ scope })
	assert.equal(refused.failures.length, 1)
	assert.match(refused.failures[0], /\(balance-s4\)" holds another story's notes/)
	// A story that was deleted or lost stays a quiet archive.
	server.client.stories = listing([])
	server.client.story = async () => null
	assert.deepEqual((await sync({ scope })).failures, [])
})

test('story scope pushes only that story and creates originals only', async () => {
	await sync()
	edit('Universe.md', ({ meta }) => ({ meta, body: 'Changed.' }))
	edit('Encyclopedia/Characters/Nemo.md', ({ meta }) => ({
		meta: { ...meta, tags: [] },
		body: 'Changed.',
	}))
	files.store.set(
		'Stories/Balance/Nová.md',
		`---\n${yaml.stringify({ lu_kind: 'chapter', lu_language: 'cs' })}\n---\n\nText.\n`,
	)
	const report = await sync({ scope: { kind: 'story', storyId: 's1' } })
	assert.deepEqual(server.calls, [])
	assert.equal(report.failures.length, 1)
	assert.match(report.failures[0], /Nová\.md: .*story's language \(en\)/)
})

test('pushed story details take the version read back only when it holds them', async () => {
	await sync()
	edit('Stories/Balance/Story.md', ({ meta }) => ({ meta, body: 'Peace.' }))
	await sync()
	assert.equal(note('Stories/Balance/Story.md').meta.lu_version, 'sv1+')
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])

	// An edit on the site right after the push is pulled, not overwritten.
	const update = server.client.updateStory
	server.client.updateStory = async (input) => {
		await update(input)
		server.state.story.description = 'Edited on the site.'
		server.state.story.version = 'sv9'
	}
	edit('Stories/Balance/Story.md', ({ meta }) => ({ meta, body: 'War.' }))
	await sync()
	assert.equal(note('Stories/Balance/Story.md').meta.lu_version, 'sv1+')
	server.client.updateStory = update
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.updated, ['Stories/Balance/Story.md'])
	assert.equal(note('Stories/Balance/Story.md').body, 'Edited on the site.')
	assert.deepEqual(server.calls, [])
})

test('a conflict resolved either way is settled', async () => {
	const conflict = async () => {
		await sync()
		edit('Stories/Balance/01 One.md', ({ meta }) => ({ meta, body: 'Mine.' }))
		Object.assign(server.state.chapters[0], {
			markdown: 'Theirs.',
			version: `${server.state.chapters[0].version}+`,
			updatedAt: `${server.state.chapters[0].updatedAt}+`,
		})
		assert.equal((await sync()).conflicts.length, 1)
	}
	// Taking the server's text, copy still there.
	await conflict()
	edit('Stories/Balance/01 One.md', ({ meta }) => ({ meta, body: 'Theirs.' }))
	let report = await sync()
	assert.deepEqual(report.conflicts, [])
	assert.equal(note('Stories/Balance/01 One.md').meta.lu_conflict, undefined)
	assert.deepEqual(server.calls, [])

	// Going back to the text before the edit, copy deleted.
	server.state.chapters[0].markdown = 'First.'
	server.state.chapters[0].version = 'v5'
	await conflict()
	edit('Stories/Balance/01 One.md', ({ meta }) => ({ meta, body: 'First.' }))
	files.store.delete('Stories/Balance/01 One (Literary Universe).md')
	report = await sync()
	assert.deepEqual(report.conflicts, [])
	assert.equal(note('Stories/Balance/01 One.md').body, 'Theirs.')
	assert.deepEqual(server.calls, [])
})

test('typing in a new chapter note while it is created records it once', async () => {
	await sync()
	const draft = 'Stories/Balance/Draft.md'
	files.store.set(
		draft,
		`---\n${yaml.stringify({ lu_kind: 'chapter', title: 'Three' })}\n---\n\nThird.\n`,
	)
	const create = server.client.createChapter
	server.client.createChapter = async (input) => {
		const created = await create(input)
		edit(draft, ({ meta, body }) => ({ meta, body: `${body} Typing.` }))
		return created
	}
	const report = await sync()
	server.client.createChapter = create
	assert.deepEqual(report.failures, [])
	const created = note('Stories/Balance/03 Three.md')
	assert.equal(created.meta.lu_id, 'c3')
	assert.equal(created.body, 'Third. Typing.')
	server.calls.length = 0
	await sync()
	assert.deepEqual(
		server.calls.map(([name]) => name),
		['saveDraft'],
	)
})

test('a rename here keeps a reorder made on the site', async () => {
	await sync()
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, title: 'Deux' },
		body,
	}))
	const [one, two] = server.state.chapters
	one.sequence = 1
	two.sequence = 0
	await sync()
	assert.deepEqual(
		server.calls.map(([name]) => name),
		['renameChapter'],
	)
	assert.equal(note('Stories/Balance/01 Deux.md').meta.sequence, 1)
})

test('a note copied in from another universe stays out of the push', async () => {
	await sync()
	files.store.set(
		'Encyclopedia/Characters/Stranger.md',
		`---\n${yaml.stringify({ lu_kind: 'entry', lu_id: 'e77', lu_version: 'x', lu_hash: 'x' })}\n---\n\nFrom elsewhere.\n`,
	)
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('an entry whose section text has a "## " line is left to the site', async () => {
	server.state.entry.fields[0].text = 'Born a prince.\n## Later\nA captain.'
	await sync()
	edit('Encyclopedia/Characters/Nemo.md', ({ meta, body }) => ({
		meta,
		body: body.replace('A captain.', 'The captain.'),
	}))
	server.calls.length = 0
	const report = await sync()
	assert.equal(report.failures.length, 1)
	assert.match(report.failures[0], /edit the entry on Literary Universe/)
	assert.ok(!server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
})

test('a new private section is refused, as the API would make it public', async () => {
	await sync()
	edit('Encyclopedia/Characters/Nemo.md', ({ meta, body }) => ({
		meta,
		body: `${body}\n\n## Secrets (private)\n\nHe hides.`,
	}))
	server.calls.length = 0
	const report = await sync()
	assert.match(report.failures[0], /New sections are public/)
	assert.ok(!server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
})

test('a fallback path already taken is not overwritten', async () => {
	files.store.set('Encyclopedia/Characters/Nemo.md', '# Mine')
	files.store.set('Encyclopedia/Characters/Nemo (e1).md', '# Mine too')
	await sync()
	assert.equal(files.store.get('Encyclopedia/Characters/Nemo.md'), '# Mine')
	assert.equal(
		files.store.get('Encyclopedia/Characters/Nemo (e1).md'),
		'# Mine too',
	)
})

test('a reorder here keeps a rename made on the site', async () => {
	await sync()
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, sequence: 1 },
		body,
	}))
	server.state.chapters[1].title = 'Deux'
	await sync()
	assert.ok(!server.calls.some(([name]) => name === 'renameChapter'))
	assert.deepEqual(
		server.calls.find(([name]) => name === 'reorderChapters')[1].chapterIds,
		['c2', 'c1'],
	)
	assert.equal(note('Stories/Balance/01 Deux.md').meta.title, 'Deux')
})

test('a category renamed on the site is no move', async () => {
	await sync()
	server.state.entry.categoryTitle = 'People'
	edit('Encyclopedia/Characters/Nemo.md', ({ meta, body }) => ({
		meta,
		body: body.replace('A captain.', 'The captain.'),
	}))
	server.calls.length = 0
	await sync()
	const [, input] = server.calls.find(
		([name]) => name === 'updateEncyclopediaEntry',
	)
	assert.equal(input.changes.categoryTitle, undefined)
})

test('a title typed during a sync that brings one from the site waits', async () => {
	await sync()
	const path = 'Stories/Balance/02 Two.md'
	server.state.chapters[1].title = 'Deux'
	const chapters = server.client.chapters
	server.client.chapters = async (input) => {
		const page = await chapters(input)
		edit(path, ({ meta, body }) => ({ meta: { ...meta, title: 'Dva' }, body }))
		return page
	}
	const report = await sync()
	server.client.chapters = chapters
	assert.deepEqual(report.failures, [`${path}: changed during sync; sync again`])
	assert.equal(note(path).meta.title, 'Dva')
	assert.ok(!server.calls.some(([name]) => name === 'renameChapter'))
})

test('a translation edit does not undo a new AI model set in the original', async () => {
	server.state.chapters[0].aiModel = 'model-x'
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta, body }) => ({
		meta: { ...meta, ai_model: 'model-y' },
		body: `${body} More.`,
	}))
	edit('Stories/Balance/01 Jedna.cs.md', ({ meta, body }) => ({
		meta,
		body: `${body} Víc.`,
	}))
	const report = await sync()
	assert.deepEqual([report.conflicts, report.failures], [[], []])
	assert.equal(server.state.chapters[0].aiModel, 'model-y')
	assert.equal(note('Stories/Balance/01 Jedna.cs.md').meta.ai_model, 'model-y')
})

test('sections that could leak private text are refused', async () => {
	server.state.entry.fields[0].private = true
	server.state.entry.fields.push({
		id: 'f3',
		title: 'Ship',
		type: 'textarea',
		private: false,
		text: 'Nautilus.',
	})
	await sync()
	const path = 'Encyclopedia/Characters/Nemo.md'
	const original = files.store.get(path)
	for (const change of [
		// A `## ` line in private text naming a public section.
		(body) => body.replace('Born a prince.', 'Born a prince.\n\n## Ship\n\nSecret.'),
		// A public section marked private here.
		(body) => body.replace('## Ship', '## Ship (private)'),
	]) {
		files.store.set(path, original)
		edit(path, ({ meta, body }) => ({ meta, body: change(body) }))
		server.calls.length = 0
		const report = await sync()
		assert.equal(report.failures.length, 1, report.failures.join())
		assert.ok(!server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
	}
})

test('a conflict copy does not overwrite a file of that name', async () => {
	await sync()
	const copy = 'Stories/Balance/02 Two (Literary Universe).md'
	files.store.set(copy, '# My notes')
	edit('Stories/Balance/02 Two.md', ({ meta }) => ({ meta, body: 'Mine.' }))
	Object.assign(server.state.chapters[1], {
		markdown: 'Theirs.',
		version: 'v2',
		updatedAt: 't2',
	})
	const report = await sync()
	assert.equal(report.conflicts.length, 1)
	assert.equal(files.store.get(copy), '# My notes')
	assert.match(
		files.store.get('Stories/Balance/02 Two (Literary Universe) 2.md'),
		/Theirs\./,
	)
})

test('a chapter renamed on both sides keeps this title and says so', async () => {
	await sync()
	edit('Stories/Balance/02 Two.md', ({ meta, body }) => ({
		meta: { ...meta, title: 'Dva' },
		body,
	}))
	server.state.chapters[1].title = 'Deux'
	server.calls.length = 0
	const report = await sync()
	assert.equal(report.conflicts.length, 1)
	assert.ok(!server.calls.some(([name]) => name === 'renameChapter'))
	server.calls.length = 0
	await sync()
	assert.deepEqual(
		server.calls
			.filter(([name]) => name === 'renameChapter')
			.map(([, input]) => input.title),
		['Dva'],
	)
})

test('a translation cannot move private text into a public section', async () => {
	const czech = {
		...server.state.entry,
		language: 'cs',
		name: 'Nemo',
		summary: 'Kapitán.',
		version: 'cv1',
		released: [],
		fields: [
			{ id: 'f1', title: 'Tajemství', type: 'textarea', private: true, text: 'Princ.' },
			{ id: 'f3', title: 'Loď', type: 'textarea', private: false, text: 'Nautilus.' },
		],
	}
	const list = server.client.encyclopediaEntries
	server.client.encyclopediaEntries = async (input) => {
		const result = await list(input)
		result.nodes[0].editions.push({ language: 'cs', version: 'cv1', releasedRevision: null })
		return result
	}
	server.client.encyclopediaEntry = async ({ language }) =>
		language === 'cs' ? czech : server.state.entry
	server.client.translateEncyclopediaEntry = async (input) => {
		server.calls.push(['translateEncyclopediaEntry', input])
		return czech
	}
	await sync()
	const path = 'Encyclopedia/Characters/Nemo.cs.md'
	edit(path, ({ meta, body }) => ({
		meta,
		body: body.replace('Princ.', 'Princ.\n\n## Loď\n\nTajný plán.'),
	}))
	server.calls.length = 0
	const report = await sync()
	assert.equal(report.failures.length, 1, report.failures.join())
	assert.ok(!server.calls.some(([name]) => name === 'translateEncyclopediaEntry'))
})

test('an AI model set on a chapter without one reaches its other languages', async () => {
	await sync()
	edit('Stories/Balance/01 One.md', ({ meta, body }) => ({
		meta: { ...meta, ai_model: 'model-y' },
		body,
	}))
	await sync()
	assert.equal(server.state.chapters[0].aiModel, 'model-y')
	assert.equal(note('Stories/Balance/01 Jedna.cs.md').meta.ai_model, 'model-y')
	server.calls.length = 0
	await sync()
	assert.deepEqual(server.calls, [])
})

test('a translation heading naming another section by its original title is refused', async () => {
	server.state.entry.fields.push({
		id: 'f3',
		title: 'Ship',
		type: 'textarea',
		private: false,
		text: 'Nautilus.',
	})
	const czech = {
		...server.state.entry,
		language: 'cs',
		summary: 'Kapitán.',
		version: 'cv1',
		released: [],
		fields: [
			{ id: 'f1', title: 'Životopis', type: 'textarea', private: false, text: 'Princ.' },
			{ id: 'f3', title: 'Loď', type: 'textarea', private: false, text: 'Nautilus.' },
		],
	}
	const list = server.client.encyclopediaEntries
	server.client.encyclopediaEntries = async (input) => {
		const result = await list(input)
		result.nodes[0].editions.push({ language: 'cs', version: 'cv1', releasedRevision: null })
		return result
	}
	server.client.encyclopediaEntry = async ({ language }) =>
		language === 'cs' ? czech : server.state.entry
	server.client.translateEncyclopediaEntry = async (input) => {
		server.calls.push(['translateEncyclopediaEntry', input])
		return czech
	}
	await sync()
	const path = 'Encyclopedia/Characters/Nemo.cs.md'
	edit(path, ({ meta, body }) => ({
		meta,
		body: body.replace('Princ.', 'Princ, později kapitán.\n\n## Ship\n\nJiný.'),
	}))
	server.calls.length = 0
	const report = await sync()
	assert.match(report.failures.join(), /name the same section/)
	assert.ok(!server.calls.some(([name]) => name === 'translateEncyclopediaEntry'))
	// A plain edit still maps the heading to its original title by ID.
	edit(path, ({ meta, body }) => ({
		meta,
		body: body.replace('\n\n## Ship\n\nJiný.', ''),
	}))
	server.calls.length = 0
	await sync()
	const [, input] = server.calls.find(([name]) => name === 'translateEncyclopediaEntry')
	assert.deepEqual(input.fields, [
		{ title: 'Biography', translatedTitle: 'Životopis', text: 'Princ, později kapitán.' },
	])
})

// --- Images ---

const bytesOf = (text) => new TextEncoder().encode(text)
/** Bytes that start as a PNG does: the type is read from them, not from the name. */
const pngOf = (text) => new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...bytesOf(text)])
const decoded = (bytes) => new TextDecoder().decode(bytes)
/** A folder that holds image files too, and a server that serves and takes them. */
function withImages() {
	files.readBytes = async (path) => files.store.get(path)
	files.writeBytes = async (path, bytes) => void files.store.set(path, bytes)
	const { state, calls, client } = server
	const hosted = { 'https://img.example/nemo.webp': 'nemo', 'https://img.example/map.png': 'map', 'https://img.example/story.webp': 'story' }
	state.entry.cover = { fileId: 'img-nemo', url: 'https://img.example/nemo.webp', isAIGenerated: false, aiModel: null }
	state.entry.fields[1].image = { fileId: 'img-map', url: 'https://img.example/map.png', isAIGenerated: true, aiModel: 'image-model' }
	state.story.coverUrl = 'https://img.example/story.webp'
	client.downloadImage = async (url) => {
		calls.push(['downloadImage', url])
		return { bytes: bytesOf(hosted[url]), type: 'image/webp' }
	}
	client.uploadImage = async (input) => {
		calls.push(['uploadImage', { ...input, bytes: new TextDecoder().decode(input.bytes) }])
		const url = `https://img.example/${input.operationId.slice(0, 6)}.png`
		hosted[url] = new TextDecoder().decode(input.bytes)
		return { fileId: `up-${input.operationId.slice(0, 6)}`, url }
	}
	client.setCover = async (input) => {
		calls.push(['setCover', { kind: input.kind, id: input.id, type: input.type }])
		state.story.coverUrl = 'https://img.example/story-2.webp'
		return { url: state.story.coverUrl, handle: 'h', size: 1 }
	}
	const update = client.updateEncyclopediaEntry
	client.updateEncyclopediaEntry = async (input) => {
		const { coverFileId, coverAiModel, imageFields } = input.changes
		if (coverFileId)
			state.entry.cover = { fileId: coverFileId, url: `https://img.example/${coverFileId.slice(3)}.png`, isAIGenerated: Boolean(coverAiModel), aiModel: coverAiModel ?? null }
		for (const field of imageFields ?? [])
			state.entry.fields.push({ id: `f-${field.title}`, title: field.title, type: 'image', private: false, text: null, image: { fileId: field.fileId, url: `https://img.example/${field.fileId.slice(3)}.png`, isAIGenerated: Boolean(field.aiModel), aiModel: field.aiModel ?? null } })
		return update(input)
	}
}
const ENTRY = 'Encyclopedia/Characters/Nemo.md'
const text = (path) => new TextDecoder().decode(files.store.get(path))

test('pulls covers and entry images as files and records where they live online', async () => {
	withImages()
	const first = await sync()
	assert.deepEqual(first.failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'nemo')
	assert.equal(text('Encyclopedia/Characters/Nemo - Map.png'), 'map')
	assert.equal(text('Stories/Balance/Story.webp'), 'story')
	const { meta } = note(ENTRY)
	assert.equal(meta.cover, '[[Nemo.webp]]')
	assert.deepEqual(meta.images, { Map: '[[Nemo - Map.png]]' })
	assert.deepEqual(meta.ai_images, { 'Nemo - Map.png': 'image-model' })
	assert.equal(meta.lu_images['Nemo.webp'].id, 'img-nemo')
	assert.equal(meta.lu_images['Nemo.webp'].url, 'https://img.example/nemo.webp')
	assert.equal(note('Stories/Balance/Story.md').meta.cover, '[[Story.webp]]')

	server.calls.length = 0
	const second = await sync()
	assert.deepEqual(
		[second.created, second.updated, second.pushed, second.conflicts, second.failures],
		[[], [], [], [], []],
	)
	assert.deepEqual(server.calls, [])
	assert.deepEqual(await vaultStatus({ files, yaml, scope: { kind: 'universe', universeId: 'u1' } }), [])
})

test('an image file deleted here comes back and nothing is removed online', async () => {
	withImages()
	await sync()
	files.store.delete('Encyclopedia/Characters/Nemo.webp')
	edit(ENTRY, ({ meta, body }) => {
		const { cover: _, ...rest } = meta
		return { meta: rest, body }
	})
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'nemo')
	assert.equal(note(ENTRY).meta.cover, '[[Nemo.webp]]')
	const update = server.calls.find(([name]) => name === 'updateEncyclopediaEntry')
	assert.ok(!('coverFileId' in update[1].changes))
	assert.ok(!('imageFields' in update[1].changes))
})

test('a new image named in an entry note is uploaded with its AI disclosure', async () => {
	withImages()
	await sync()
	files.store.set('Encyclopedia/Characters/Nemo sheet.png', pngOf('sheet'))
	edit(ENTRY, ({ meta, body }) => ({
		meta: {
			...meta,
			images: { ...meta.images, Sheet: '[[Nemo sheet.png]]' },
			ai_images: { ...meta.ai_images, 'Nemo sheet.png': 'scenario-model' },
		},
		body,
	}))
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.failures, [])
	const upload = server.calls.find(([name]) => name === 'uploadImage')[1]
	assert.equal(upload.purpose, 'encyclopedia-image')
	assert.equal(upload.targetId, 'e1')
	assert.equal(upload.bytes, decoded(pngOf('sheet')))
	const { changes } = server.calls.find(([name]) => name === 'updateEncyclopediaEntry')[1]
	assert.deepEqual(changes.imageFields, [
		{ title: 'Sheet', fileId: upload.operationId && `up-${upload.operationId.slice(0, 6)}`, aiModel: 'scenario-model' },
	])
	assert.ok(!('coverFileId' in changes))
	const { meta } = note(ENTRY)
	assert.equal(meta.images.Sheet, '[[Nemo sheet.png]]')
	assert.match(meta.lu_images['Nemo sheet.png'].id, /^up-/)
	assert.ok(meta.lu_images['Nemo sheet.png'].sha)
	// The author's file is the image now: nothing is fetched over it or sent again.
	server.calls.length = 0
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
	assert.deepEqual(server.calls, [])
	assert.equal(text('Encyclopedia/Characters/Nemo sheet.png'), decoded(pngOf('sheet')))
})

test('a replaced cover file is sent as the story cover', async () => {
	withImages()
	await sync()
	// A PNG saved over the .webp file: the bytes say what it is, not the name.
	const png = pngOf('new cover')
	files.store.set('Stories/Balance/Story.webp', png)
	server.calls.length = 0
	// Covers go as they are: Literary Universe crops them, a local fit would refuse the shape.
	const report = await sync({
		prepareImage: async () => assert.fail('a cover is not prepared'),
	})
	assert.deepEqual(report.failures, [])
	assert.deepEqual(
		server.calls.find(([name]) => name === 'setCover')[1],
		{ kind: 'story', id: 's1', type: 'image/png' },
	)
	// Only the cover changed, so the details are not sent: a cover artist
	// may not change them.
	assert.ok(!server.calls.some(([name]) => name === 'updateStory'))
	assert.deepEqual(files.store.get('Stories/Balance/Story.webp'), png)
	server.calls.length = 0
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
	assert.deepEqual(server.calls, [])
})

test('a cover replaced along with the title goes before the details', async () => {
	withImages()
	await sync()
	files.store.set('Stories/Balance/Story.webp', pngOf('new cover'))
	edit('Stories/Balance/Story.md', ({ meta, body }) => ({
		meta: { ...meta, title: 'Balance, again' },
		body,
	}))
	server.calls.length = 0
	assert.deepEqual((await sync()).failures, [])
	// A refused image leaves both unsent.
	const sent = server.calls.map(([name]) => name)
	assert.ok(sent.includes('updateStory'))
	assert.ok(sent.indexOf('setCover') < sent.indexOf('updateStory'))
})

test('a file that arrives while its image downloads is not written over', async () => {
	withImages()
	const { downloadImage } = server.client
	server.client.downloadImage = async (url) => {
		if (url.endsWith('/nemo.webp'))
			files.store.set('Encyclopedia/Characters/Nemo.webp', bytesOf('mine'))
		return downloadImage(url)
	}
	const report = await sync()
	assert.match(report.failures.join(), /"Nemo.webp" is in the folder already/)
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'mine')
})

test('a file put where a failed download left none is not written over', async () => {
	withImages()
	const { downloadImage } = server.client
	server.client.downloadImage = async () => {
		throw new Error('offline')
	}
	assert.ok((await sync()).failures.length)
	server.client.downloadImage = downloadImage
	// The author's own files, under the names the note gave the images. One
	// holds the very image.
	files.store.set('Encyclopedia/Characters/Nemo.webp', bytesOf('mine'))
	files.store.set('Encyclopedia/Characters/Nemo - Map.png', bytesOf('map'))
	const report = await sync()
	assert.match(report.failures.join(), /"Nemo.webp" is in the folder already/)
	assert.equal(report.failures.length, 1)
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'mine')
	assert.ok(note(ENTRY).meta.lu_images['Nemo - Map.png'].sha)
	// Renamed, the author's file stays and the online image arrives.
	files.store.set('Encyclopedia/Characters/mine.webp', files.store.get('Encyclopedia/Characters/Nemo.webp'))
	files.store.delete('Encyclopedia/Characters/Nemo.webp')
	assert.deepEqual((await sync()).failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'nemo')
	assert.equal(text('Encyclopedia/Characters/mine.webp'), 'mine')
	server.calls.length = 0
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
	assert.deepEqual(server.calls, [])
})

test('an image named in a note but missing from the folder is refused', async () => {
	withImages()
	await sync()
	edit(ENTRY, ({ meta, body }) => ({
		meta: { ...meta, images: { ...meta.images, Sheet: '[[nowhere.png]]' } },
		body,
	}))
	const report = await sync()
	assert.match(report.failures.join(), /"nowhere.png" is not in the folder/)
})

test('a folder synced before images were files gets them once it can hold them', async () => {
	// As an earlier CLI left it: the entry's version is recorded, its images are not.
	server.state.entry.cover = { fileId: 'img-nemo', url: 'https://img.example/nemo.webp', isAIGenerated: false, aiModel: null }
	await sync()
	assert.equal(note(ENTRY).meta.cover, undefined)
	withImages()
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'nemo')
	assert.equal(note(ENTRY).meta.lu_images['Nemo.webp'].id, 'img-nemo')
	assert.deepEqual(report.pushed, [])
})

test('a folder with images opened where image files cannot be read stays as it is', async () => {
	withImages()
	await sync()
	const before = files.store.get(ENTRY)
	delete files.readBytes
	delete files.writeBytes
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual([report.pushed, report.updated, report.failures], [[], [], []])
	assert.equal(files.store.get(ENTRY), before)
	assert.ok(!server.calls.some(([name]) => /^update|^setCover|^uploadImage/.test(name)))
})

test('one image file cannot stand in two places of an entry', async () => {
	withImages()
	await sync()
	edit(ENTRY, ({ meta, body }) => ({
		meta: { ...meta, images: { ...meta.images, Portrait: '[[Nemo.webp]]' } },
		body,
	}))
	server.calls.length = 0
	const report = await sync()
	assert.match(report.failures.join(), /"Nemo.webp" is named for two images of this entry/)
	assert.ok(!server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
	assert.equal(note(ENTRY).meta.images.Portrait, '[[Nemo.webp]]')
})

test('a story cover takes no AI disclosure line', async () => {
	withImages()
	await sync()
	edit('Stories/Balance/Story.md', ({ meta, body }) => ({
		meta: { ...meta, ai_images: { 'Story.webp': 'image-model' } },
		body,
	}))
	const report = await sync()
	assert.match(report.failures.join(), /keeps no AI disclosure for a story cover/)
})

test('an entry moved to a folder that has a file of the same name keeps its own image', async () => {
	withImages()
	await sync()
	files.store.set('Encyclopedia/Places/Nemo.webp', bytesOf('someone else'))
	server.state.entry.categoryTitle = 'Places'
	server.state.entry.version = 'ev-moved'
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.ok(!server.calls.some(([name]) => name === 'uploadImage'))
	assert.equal(text('Encyclopedia/Places/Nemo.webp'), 'someone else')
	const moved = note('Encyclopedia/Places/Nemo.md').meta
	assert.equal(moved.cover, '[[Nemo 2.webp]]')
	assert.equal(text('Encyclopedia/Places/Nemo 2.webp'), 'nemo')
	assert.equal(moved.lu_images['Nemo 2.webp'].id, 'img-nemo')
	// The new name is on disk at once, with nothing sent to say so.
	assert.ok(!server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
})

test('a new image named where image files cannot be read waits for a host that can send it', async () => {
	withImages()
	await sync()
	files.store.set('Encyclopedia/Characters/mine.png', pngOf('mine'))
	edit(ENTRY, ({ meta, body }) => ({ meta: { ...meta, cover: '[[mine.png]]' }, body }))
	const { readBytes, writeBytes } = files
	delete files.readBytes
	delete files.writeBytes
	const blind = await sync()
	assert.match(blind.failures.join(), /"mine.png" is a new image and this app cannot send image files/)
	assert.equal(note(ENTRY).meta.cover, '[[mine.png]]')
	assert.equal(note(ENTRY).meta.lu_images['mine.png'], undefined)
	Object.assign(files, { readBytes, writeBytes })
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.equal(server.calls.find(([name]) => name === 'uploadImage')[1].bytes, decoded(pngOf('mine')))
	assert.equal(text('Encyclopedia/Characters/mine.png'), decoded(pngOf('mine')))
	assert.match(note(ENTRY).meta.lu_images['mine.png'].id, /^up-/)
})

test('two image fields of one title leave the text free to sync', async () => {
	withImages()
	server.state.entry.fields.push({ id: 'f-map-2', title: 'Map', type: 'image', private: false, text: null, image: { fileId: 'img-map-2', url: 'https://img.example/map.png', isAIGenerated: false, aiModel: null } })
	await sync()
	// The note names the first; the second stays on Literary Universe.
	assert.equal(note(ENTRY).meta.lu_images['Nemo - Map.png'].id, 'img-map')
	edit(ENTRY, ({ meta, body }) => ({ meta, body: `${body}\n\nMore.` }))
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.ok(server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
})

test('an AI disclosure that names no image of the note is refused', async () => {
	withImages()
	await sync()
	edit(ENTRY, ({ meta, body }) => ({
		meta: { ...meta, ai_images: { 'Renamed map.png': 'image-model' } },
		body,
	}))
	const report = await sync()
	assert.match(report.failures.join(), /ai_images names "Renamed map.png", which no cover or images line names/)
})

/** Replaces the entry's cover on the server, as an edit on the site would. */
function replaceCoverOnline(fileId = 'img-new') {
	const { state, client } = server
	const url = 'https://img.example/new.webp'
	state.entry.cover = { fileId, url, isAIGenerated: false, aiModel: null }
	state.entry.version = `${state.entry.version}+`
	const download = client.downloadImage
	client.downloadImage = async (from) =>
		from === url ? { bytes: bytesOf('new'), type: 'image/webp' } : download(from)
}

test('an image edited here after a sync that could not read image files is not written over', async () => {
	withImages()
	await sync()
	replaceCoverOnline()
	const { readBytes, writeBytes } = files
	delete files.readBytes
	delete files.writeBytes
	assert.deepEqual((await sync()).failures, [])
	Object.assign(files, { readBytes, writeBytes })
	files.store.set('Encyclopedia/Characters/Nemo.webp', bytesOf('painted'))
	const report = await sync()
	assert.match(report.failures.join(), /"Nemo.webp" changed here and on Literary Universe/)
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'painted')
	// Renamed, the author's file stays and the online image arrives.
	files.store.set('Encyclopedia/Characters/painted.webp', files.store.get('Encyclopedia/Characters/Nemo.webp'))
	files.store.delete('Encyclopedia/Characters/Nemo.webp')
	assert.deepEqual((await sync()).failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'new')
	assert.equal(text('Encyclopedia/Characters/painted.webp'), 'painted')
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
})

test('an image replaced online is fetched after a sync that could not read image files', async () => {
	withImages()
	await sync()
	replaceCoverOnline()
	const { readBytes, writeBytes } = files
	delete files.readBytes
	delete files.writeBytes
	await sync()
	Object.assign(files, { readBytes, writeBytes })
	assert.deepEqual((await sync()).failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'new')
	assert.equal(note(ENTRY).meta.lu_images['Nemo.webp'].was, undefined)
})

test('a note whose images are refused sends nothing', async () => {
	withImages()
	await sync()
	// Two lines for one field, read without its case.
	files.store.set('Encyclopedia/Characters/second.png', pngOf('second'))
	edit(ENTRY, ({ meta, body }) => ({
		meta: { ...meta, images: { ...meta.images, map: '[[second.png]]' } },
		body,
	}))
	server.calls.length = 0
	let report = await sync()
	assert.match(report.failures.join(), /images names the field "map" twice/)
	// A list where a file name belongs, beside a text edit.
	edit(ENTRY, ({ meta, body }) => ({ meta: { ...meta, images: { Map: ['Nemo - Map.png'] } }, body: `${body}\n\nMore.` }))
	report = await sync()
	assert.match(report.failures.join(), /images takes one/)
	// A new note that names one file twice creates no entry.
	files.store.set('Encyclopedia/Ships/Nautilus.png', pngOf('ship'))
	files.store.set(
		'Encyclopedia/Ships/Nautilus II.md',
		`---\n${yaml.stringify({ lu_kind: 'entry', cover: '[[Nautilus.png]]', images: { Deck: '[[Nautilus.png]]' } })}\n---\n\nA submarine.\n`,
	)
	report = await sync()
	assert.match(report.failures.join(), /"Nautilus.png" is named for two images/)
	assert.ok(!server.calls.some(([name]) => /^create|^update|^uploadImage/.test(name)))
})

test('an image line deleted here comes back, with or without its AI line', async () => {
	withImages()
	await sync()
	// `images:` left empty reads as null; the AI line of the deleted image stays.
	edit(ENTRY, ({ meta, body }) => ({ meta: { ...meta, images: null }, body: `${body}\n\nMore.` }))
	const report = await sync()
	assert.deepEqual(report.failures, [])
	assert.deepEqual(note(ENTRY).meta.images, { Map: '[[Nemo - Map.png]]' })
	assert.deepEqual(note(ENTRY).meta.ai_images, { 'Nemo - Map.png': 'image-model' })
})

test('an image from before file IDs that changed online does not hold the text back', async () => {
	withImages()
	server.state.entry.cover.fileId = null
	await sync()
	edit(ENTRY, ({ meta, body }) => ({ meta, body: `${body}\n\nMine.` }))
	replaceCoverOnline(null)
	assert.equal((await sync()).conflicts.length, 1)
	// The author keeps their text and deletes the copy.
	files.store.delete('Encyclopedia/Characters/Nemo (Literary Universe).md')
	server.calls.length = 0
	const report = await sync()
	assert.deepEqual([report.conflicts, report.failures], [[], []])
	assert.ok(server.calls.some(([name]) => name === 'updateEncyclopediaEntry'))
	// The file here was not edited, so the next sync fetches the new image.
	assert.deepEqual((await sync()).failures, [])
	assert.equal(text('Encyclopedia/Characters/Nemo.webp'), 'new')
	const again = await sync()
	assert.deepEqual([again.pushed, again.updated, again.failures], [[], [], []])
})

test('a renamed AI image keeps its disclosure or is refused', async () => {
	withImages()
	await sync()
	files.store.set('Encyclopedia/Characters/Atlas.png', files.store.get('Encyclopedia/Characters/Nemo - Map.png'))
	files.store.delete('Encyclopedia/Characters/Nemo - Map.png')
	// The images line follows the rename; the ai_images key was forgotten.
	edit(ENTRY, ({ meta, body }) => ({ meta: { ...meta, images: { Map: '[[Atlas.png]]' } }, body }))
	server.calls.length = 0
	const report = await sync()
	assert.match(report.failures.join(), /ai_images names "Nemo - Map.png", which no cover or images line names/)
	assert.ok(!server.calls.some(([name]) => /^update|^uploadImage/.test(name)))
})

test('an image under the title of a text section is refused before anything is sent', async () => {
	withImages()
	await sync()
	files.store.set('Encyclopedia/Ships/ship.png', pngOf('ship'))
	files.store.set(
		'Encyclopedia/Ships/Nautilus II.md',
		`---\n${yaml.stringify({ lu_kind: 'entry', images: { Deck: '[[ship.png]]' } })}\n---\n\nA submarine.\n\n## Deck\n\nTeak.\n`,
	)
	server.calls.length = 0
	const report = await sync()
	assert.match(report.failures.join(), /"Deck" is another field of this entry/)
	assert.ok(!server.calls.some(([name]) => /^create|^uploadImage/.test(name)))
})
