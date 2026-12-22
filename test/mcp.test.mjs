import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import test from 'node:test'
import { Client } from '@modelcontextprotocol/sdk/client/index.js'
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js'
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import sharp from 'sharp'
import { LiteraryUniverseClient } from '../dist/esm/index.js'
import {
	DEFAULT_TOOL_SELECTION,
	registerLiteraryUniverseTools,
	selectTools,
	TOOL_CATEGORIES,
} from '../dist/esm/mcp.js'

const NOT_SIGNED_IN =
	'Not signed in to Literary Universe. Run `lu login` (or set LU_TOKEN) and restart the agent.'
const draft = {
	id: 'chapter',
	storyId: 'story',
	sequence: 3,
	title: 'Three',
	language: 'en',
	version: 'v1',
	content: { type: 'doc', content: [] },
	html: '<p>Hi</p>',
	text: 'Hi',
	markdown: 'Hi *there*',
}
const results = {
	LuIdentity: { version: '1', kind: 'PERSONAL_API_KEY', userId: 'writer' },
	LuStory: { id: 'story', title: 'A story' },
	LuDraft: draft,
	LuSaveDraft: { version: 'v2', recoveryId: 'r', warnings: [], draft },
	LuCreateStory: { id: 'new-story', slug: 'my-story' },
	LuPublishChapter: { id: 'chapter', version: 'v2', audience: 'READERS' },
}

/** An MCP client talking to a server with the SDK tools over a fake deployment. */
async function connect(options = {}, respond) {
	const sent = []
	const lu = new LiteraryUniverseClient({
		baseUrl: 'https://example.test',
		token: 'lu_test_fixture',
		fetch: async (url, init) => {
			const request =
				init.body instanceof Uint8Array
					? { url: String(url), method: init.method }
					: JSON.parse(init.body)
			sent.push(request)
			if (respond) return respond(request)
			return Response.json({ data: { result: results[request.operationName] } })
		},
	})
	const server = new McpServer({ name: 'test', version: '0' })
	const { registered } = registerLiteraryUniverseTools(server, {
		client: () => lu,
		...options,
	})
	const [clientSide, serverSide] = InMemoryTransport.createLinkedPair()
	await server.connect(serverSide)
	const client = new Client({ name: 'agent', version: '0' })
	await client.connect(clientSide)
	const call = (name, args = {}) => client.callTool({ name, arguments: args })
	return { client, call, sent, registered }
}

test('selectTools expands categories and names, dedupes, and rejects unknown entries', () => {
	const defaults = selectTools(undefined)
	assert.ok(defaults.includes('get-identity'))
	assert.ok(defaults.includes('save-chapter-draft'))
	assert.ok(!defaults.includes('publish-chapter'))
	assert.ok(!defaults.includes('create-universe'))
	assert.ok(TOOL_CATEGORIES.creation.includes('create-universe'))
	assert.deepEqual(selectTools(DEFAULT_TOOL_SELECTION), defaults)
	assert.deepEqual(selectTools(['publish']), [
		'publish-chapter',
		'publish-comic-chapter',
		'publish-encyclopedia-entry',
		'publish-blog-post',
		'unpublish-blog-post',
	])
	assert.ok(defaults.includes('create-blog-post'))
	assert.ok(!defaults.includes('publish-blog-post'))
	assert.deepEqual(selectTools(['get-story', 'stories']), [
		'get-story',
		'list-stories',
		'list-chapters',
		'get-chapter-draft',
	])
	const all = selectTools(['all'])
	assert.equal(all.length, Object.values(TOOL_CATEGORIES).flat().length)
	assert.equal(all.length, 65)
	assert.ok(defaults.includes('list-reading-lists'))
	assert.ok(defaults.includes('save-reading-list'))
	assert.throws(() => selectTools(['nope']), {
		code: 'INVALID_CONFIGURATION',
		message: 'Unknown tool or category: nope',
	})
	assert.deepEqual(TOOL_CATEGORIES.docs, ['search-lu-docs', 'fetch-lu-docs'])
})

test('every registered tool carries a title and all four annotation hints', async () => {
	const { client, registered } = await connect({
		tools: ['all'],
		readLocalFile: async () => new Uint8Array([1]),
	})
	const { tools } = await client.listTools()
	assert.equal(tools.length, 65)
	assert.deepEqual(
		tools.map((tool) => tool.name).sort(),
		[...registered].sort(),
	)
	for (const tool of tools) {
		assert.ok(tool.title, tool.name)
		assert.ok(tool.description, tool.name)
		assert.ok(tool.inputSchema, tool.name)
		for (const hint of [
			'readOnlyHint',
			'destructiveHint',
			'idempotentHint',
			'openWorldHint',
		])
			assert.equal(
				typeof tool.annotations?.[hint],
				'boolean',
				`${tool.name} ${hint}`,
			)
	}
	const saveList = tools.find((tool) => tool.name === 'save-reading-list')
	assert.equal(saveList.annotations.destructiveHint, true)
	assert.equal(saveList.annotations.idempotentHint, false)
	const remove = tools.find((tool) => tool.name === 'remove-chapter')
	assert.equal(remove.annotations.destructiveHint, true)
	const read = tools.find((tool) => tool.name === 'get-story')
	assert.equal(read.annotations.readOnlyHint, true)
	const { resourceTemplates } = await client.listResourceTemplates()
	assert.deepEqual(
		resourceTemplates.map((template) => template.uriTemplate),
		['lu://story/{id}', 'lu://chapter/{id}/draft'],
	)
})

test('tools needing login answer with the sign-in message; docs tools work without', async () => {
	const { call, sent } = await connect({ client: () => null, tools: ['all'] })
	const identity = await call('get-identity')
	assert.equal(identity.isError, true)
	assert.equal(identity.content[0].text, NOT_SIGNED_IN)
	assert.equal(sent.length, 0)
	const docs = await call('search-lu-docs', { query: 'universe' })
	assert.equal(docs.isError, undefined)
	assert.ok(
		docs.structuredContent.results.every((entry) =>
			entry.url.startsWith('https://literaryuniverse.com/'),
		),
	)
	assert.ok(
		docs.structuredContent.results.some((entry) =>
			entry.url.includes('/universe/'),
		),
	)
})

test('publish-chapter without confirm echoes the request and sends nothing', async () => {
	const { call, sent } = await connect({ tools: ['publish'] })
	const dry = await call('publish-chapter', {
		id: 'chapter',
		expectedVersion: 'v1',
	})
	assert.equal(sent.length, 0)
	assert.equal(dry.isError, undefined)
	assert.equal(dry.structuredContent.published, false)
	assert.equal(dry.structuredContent.wouldPublish.audience, 'READERS')
	assert.match(dry.content[0].text, /confirm: true/)
	const real = await call('publish-chapter', {
		id: 'chapter',
		expectedVersion: 'v1',
		confirm: true,
		operationId: 'once',
	})
	assert.equal(sent.length, 1)
	assert.equal(sent[0].operationName, 'LuPublishChapter')
	assert.equal(sent[0].variables.input.operationId, 'once')
	assert.equal(real.structuredContent.published, true)
	assert.equal(real.structuredContent.version, 'v2')
})

test('save-chapter-draft with markdown maps to the saveDraft mutation with a fresh operation ID', async () => {
	const { call, sent } = await connect()
	const saved = await call('save-chapter-draft', {
		chapterId: 'chapter',
		expectedVersion: 'v1',
		markdown: '# One\n\nText.',
	})
	assert.equal(sent[0].operationName, 'LuSaveDraft')
	const { input } = sent[0].variables
	assert.equal(input.id, 'chapter')
	assert.equal(input.expectedVersion, 'v1')
	assert.equal(input.markdown, '# One\n\nText.')
	assert.equal('content' in input, false)
	assert.match(input.operationId, /^[0-9a-f-]{36}$/)
	assert.deepEqual(saved.structuredContent, {
		version: 'v2',
		recoveryId: 'r',
		warnings: [],
	})
	assert.equal(JSON.parse(saved.content[0].text).version, 'v2')
})

test('translate-encyclopedia-entry sends an image caption without text', async () => {
	const { call, sent } = await connect(
		{ tools: ['translate-encyclopedia-entry'] },
		() => Response.json({ data: { result: { id: 'entry', fields: [] } } }),
	)
	const translated = await call('translate-encyclopedia-entry', {
		id: 'entry',
		language: 'en',
		fields: [
			{ title: 'הארון בציור', translatedTitle: 'The Ark, painted' },
			{ title: 'חומר', translatedTitle: 'Material', text: 'Acacia' },
		],
	})
	assert.equal(translated.isError, undefined)
	assert.equal(sent[0].operationName, 'LuTranslateEncyclopediaEntry')
	assert.deepEqual(sent[0].variables.input.fields, [
		{ title: 'הארון בציור', translatedTitle: 'The Ark, painted' },
		{ title: 'חומר', translatedTitle: 'Material', text: 'Acacia' },
	])
})

test('guided story creation requires the author choices before issuing a mutation', async () => {
	const { call, sent } = await connect({ tools: ['creation'] })
	const incomplete = await call('create-story', { title: 'My story' })
	assert.equal(incomplete.isError, true)
	assert.equal(sent.length, 0)
	const input = {
		title: 'My story',
		slug: 'my-story',
		description: 'Description',
		language: 'en',
		genres: ['fantasy', 'mystery'],
		rating: 'teen',
		license: 'cc-by',
		isAIGenerated: false,
	}
	const tooMany = await call('create-story', {
		...input,
		genres: ['fantasy', 'mystery', 'history'],
	})
	assert.equal(tooMany.isError, true)
	assert.equal(sent.length, 0)
	const created = await call('create-story', input)
	assert.equal(sent[0].operationName, 'LuCreateStory')
	assert.deepEqual(sent[0].variables.input, input)
	assert.equal(created.structuredContent.id, 'new-story')
})

test('get-chapter-draft returns Markdown text by default and JSON content on request', async () => {
	const { call } = await connect()
	const markdown = await call('get-chapter-draft', { id: 'chapter' })
	assert.equal(markdown.structuredContent.markdown, 'Hi *there*')
	assert.equal('content' in markdown.structuredContent, false)
	assert.equal(
		markdown.content[0].text,
		'Chapter 3 "Three" (chapter, en, version v1)\n\nHi *there*',
	)
	const json = await call('get-chapter-draft', {
		id: 'chapter',
		format: 'json',
	})
	assert.deepEqual(json.structuredContent.content, { type: 'doc', content: [] })
	assert.equal('markdown' in json.structuredContent, false)
})

test('set-cover is registered only with local file access and reads the given path', async () => {
	const without = await connect({ tools: ['images'] })
	assert.deepEqual(without.registered, ['get-image-policy'])
	const read = []
	const { call, sent, registered } = await connect(
		{
			tools: ['images'],
			readLocalFile: async (path) => {
				read.push(path)
				return new Uint8Array([1, 2, 3])
			},
		},
		() =>
			Response.json({
				cover: { url: 'https://cdn.test/c.webp', handle: 'h', size: 3 },
			}),
	)
	assert.deepEqual(registered, ['get-image-policy', 'set-cover'])
	const result = await call('set-cover', {
		kind: 'story',
		id: 'story',
		path: '/tmp/cover.png',
	})
	assert.deepEqual(read, ['/tmp/cover.png'])
	assert.deepEqual(sent, [
		{ url: 'https://example.test/api/stories/story/cover', method: 'PUT' },
	])
	assert.equal(result.structuredContent.handle, 'h')
})

test('API errors become isError text; BAD_USER_INPUT includes the input schema', async () => {
	const { call } = await connect({ tools: ['stories'] }, () =>
		Response.json({
			errors: [
				{
					message: 'Unknown story',
					extensions: { code: 'BAD_USER_INPUT', requestId: 'req-1' },
				},
			],
		}),
	)
	const result = await call('get-story', { id: 'missing' })
	assert.equal(result.isError, true)
	const [text, schema] = result.content[0].text.split('\nInput schema: ')
	assert.equal(text, 'BAD_USER_INPUT: Unknown story (request req-1)')
	assert.deepEqual(JSON.parse(schema).required, ['id'])
})

test('resources read a story and a draft, and refuse without login', async () => {
	const { client } = await connect()
	const story = await client.readResource({ uri: 'lu://story/story' })
	assert.equal(story.contents[0].mimeType, 'application/json')
	assert.equal(JSON.parse(story.contents[0].text).title, 'A story')
	const chapter = await client.readResource({
		uri: 'lu://chapter/chapter/draft',
	})
	assert.equal(chapter.contents[0].mimeType, 'text/markdown')
	assert.match(chapter.contents[0].text, /Hi \*there\*$/)
	const anonymous = await connect({ client: () => null })
	await assert.rejects(
		anonymous.client.readResource({ uri: 'lu://story/story' }),
		(error) => error.message.includes(NOT_SIGNED_IN),
	)
})

test('fetch-lu-docs reads only llms.txt pages and help articles of the docs origin', async () => {
	const fetched = []
	const { call } = await connect({
		tools: ['docs'],
		docsBaseUrl: 'https://docs.test',
		fetch: async (url) => {
			fetched.push(String(url))
			return new Response('# Story\n\nBody', { status: 200 })
		},
	})
	const page = await call('fetch-lu-docs', {
		url: 'https://docs.test/story/slug/llms.txt',
	})
	assert.deepEqual(fetched, ['https://docs.test/story/slug/llms.txt'])
	assert.equal(page.content[0].text, '# Story\n\nBody')
	assert.equal(page.structuredContent.status, 200)
	const other = await call('fetch-lu-docs', {
		url: 'https://elsewhere.test/story/slug/llms.txt',
	})
	assert.equal(other.isError, true)
	assert.match(
		other.content[0].text,
		/^BAD_USER_INPUT: Only https:\/\/docs.test llms.txt/,
	)
	assert.equal(fetched.length, 1)
	const article = await call('fetch-lu-docs', {
		url: '/feedback/help/article/abc.md',
	})
	assert.equal(article.isError, undefined)
	assert.equal(fetched[1], 'https://docs.test/feedback/help/article/abc.md')
	const html = await call('fetch-lu-docs', {
		url: 'https://docs.test/feedback/help',
	})
	assert.equal(html.isError, true)
})

test('the CommonJS build exposes the same MCP entry', () => {
	const mcp = createRequire(import.meta.url)('../dist/cjs/mcp.js')
	assert.equal(typeof mcp.registerLiteraryUniverseTools, 'function')
	assert.deepEqual(mcp.selectTools(['publish']), [
		'publish-chapter',
		'publish-comic-chapter',
		'publish-encyclopedia-entry',
		'publish-blog-post',
		'unpublish-blog-post',
	])
})

test('inherited object names are rejected as tool selections', () => {
	for (const name of [
		'toString',
		'constructor',
		'__proto__',
		'hasOwnProperty',
	]) {
		assert.throws(() => selectTools([name]), { code: 'INVALID_CONFIGURATION' })
	}
})

test('docs fetch refuses redirects and cancels oversized streams', async () => {
	let cancelled = false
	let reads = 0
	const { call } = await connect({
		tools: ['docs'],
		docsBaseUrl: 'https://docs.test',
		fetch: async (url, init) => {
			assert.equal(init.redirect, 'manual')
			if (String(url).includes('/redirect/')) {
				return new Response(null, {
					status: 302,
					headers: { location: 'http://127.0.0.1/private' },
				})
			}
			return new Response(
				new ReadableStream({
					pull(controller) {
						reads++
						controller.enqueue(new Uint8Array(600_000))
					},
					cancel() {
						cancelled = true
					},
				}),
			)
		},
	})
	assert.match(
		(await call('fetch-lu-docs', { url: '/redirect/llms.txt' })).content[0]
			.text,
		/^REDIRECTED:/,
	)
	assert.match(
		(await call('fetch-lu-docs', { url: '/large/llms.txt' })).content[0].text,
		/^PAYLOAD_TOO_LARGE:/,
	)
	assert.ok(cancelled)
	assert.ok(reads <= 3)
})

test('docs fetch supports a Response polyfill without a body stream', async () => {
	const { call } = await connect({
		tools: ['docs'],
		docsBaseUrl: 'https://docs.test',
		fetch: async () => ({
			status: 200,
			arrayBuffer: async () =>
				new TextEncoder().encode('Polyfilled docs').buffer,
		}),
	})
	const result = await call('fetch-lu-docs', { url: '/story/llms.txt' })
	assert.equal(result.content[0].text, 'Polyfilled docs')
})

test('upload-comic-pages fits each local page to policy, uploads it to the chapter and appends them in order', async () => {
	const without = await connect({ tools: ['comics-write'] })
	assert.ok(!without.registered.includes('upload-comic-pages'))
	const png = await sharp({
		create: { width: 900, height: 1400, channels: 3, background: '#335' },
	})
		.png()
		.toBuffer()
	const read = []
	let uploads = 0
	const { call, sent } = await connect(
		{
			tools: ['comics-write'],
			readLocalFile: async (path) => {
				assert.equal(
					uploads,
					read.length,
					'upload each page before reading the next',
				)
				read.push(path)
				return new Uint8Array(png)
			},
		},
		(request) =>
			request.url
				? Response.json(
						{ data: { result: { fileId: `file-${++uploads}` } } },
						{ status: 201 },
					)
				: Response.json({
						data: {
							result: request.variables.pages.map((page, sequence) => ({
								id: `page-${sequence}`,
								sequence,
							})),
						},
					}),
	)
	const result = await call('upload-comic-pages', {
		chapterId: 'chapter',
		pages: [
			{ path: '/art/01.png', altText: 'A rooftop' },
			{ path: '/art/02.png' },
		],
	})
	assert.equal(result.isError, undefined)
	assert.deepEqual(read, ['/art/01.png', '/art/02.png'])
	const [first, second, attach] = sent
	for (const upload of [first, second]) {
		const url = new URL(upload.url)
		assert.equal(url.pathname, '/api/author/images')
		assert.equal(url.searchParams.get('purpose'), 'comic-page-art')
		assert.equal(url.searchParams.get('targetId'), 'chapter')
		assert.match(url.searchParams.get('operationId'), /^[0-9a-f-]{36}$/)
	}
	assert.equal(attach.operationName, 'LuAddComicPages')
	assert.deepEqual(attach.variables, {
		chapterId: 'chapter',
		pages: [{ fileId: 'file-1', altText: 'A rooftop' }, { fileId: 'file-2' }],
	})
	assert.equal(result.structuredContent.pages.length, 2)
})

test('publish-comic-chapter without confirm echoes the request and sends nothing', async () => {
	const { call, sent } = await connect({ tools: ['publish'] })
	const result = await call('publish-comic-chapter', { id: 'chapter' })
	assert.equal(sent.length, 0)
	assert.deepEqual(result.structuredContent, {
		published: false,
		wouldPublish: { id: 'chapter', audience: 'READERS' },
	})
})

const blogPost = {
	id: 'post',
	version: 'v1',
	data: {
		_id: 'post',
		blogId: 'blog',
		title: 'Tom & Jerry',
		slug: 'tom-and-jerry',
		intro: 'Cats',
		language: 'en',
		tags: ['cats'],
		markdown: 'Hi **there**',
		content: { content: { type: 'doc', content: [] }, html: '<p>Hi</p>' },
		publishedAt: null,
		i18n: {
			cs: { title: 'Tom a Jerry', slug: 'tom', markdown: 'Ahoj', publishedAt: '2026-01-01T00:00:00Z' },
		},
	},
}

test('blog post tools read Markdown per language and map writes to mutateAuthorBlogPost', async () => {
	const { call, sent } = await connect({ tools: ['blogs', 'blogs-write'] }, (request) =>
		Response.json({
			data: {
				result:
					request.operationName === 'LuBlogs'
						? [{ id: 'blog', canPost: true, canManage: false }]
						: request.operationName === 'LuBlogPosts'
							? [blogPost]
							: blogPost,
			},
		}),
	)
	const blogs = await call('list-blogs')
	assert.equal(blogs.structuredContent.blogs[0].id, 'blog')
	const list = await call('list-blog-posts', { blogId: 'blog' })
	assert.deepEqual(list.structuredContent.posts[0].translations, ['cs'])
	assert.equal(list.structuredContent.posts[0].markdown, undefined)
	const czech = await call('get-blog-post', { id: 'post', language: 'cs' })
	assert.equal(czech.structuredContent.markdown, 'Ahoj')
	assert.equal(czech.structuredContent.publishedAt, '2026-01-01T00:00:00Z')
	const json = await call('get-blog-post', { id: 'post', format: 'json' })
	assert.deepEqual(json.structuredContent.content, { type: 'doc', content: [] })
	const legacy = structuredClone(blogPost)
	legacy.data.publishedAt = '2025-05-05T00:00:00Z'
	legacy.data.i18n.de = { title: 'Alt', markdown: 'Alt' }
	legacy.data.content = { type: 'doc', content: [] }
	const old = await connect({ tools: ['blogs'] }, () =>
		Response.json({ data: { result: legacy } }),
	)
	const german = await old.call('get-blog-post', { id: 'post', language: 'de' })
	assert.equal(german.structuredContent.publishedAt, '2025-05-05T00:00:00Z')
	legacy.data.isAIGenerated = true
	legacy.data.aiModel = 'model'
	legacy.data.i18n.cs.isAIGenerated = false
	legacy.data.i18n.cs.aiModel = ''
	const human = await old.call('get-blog-post', { id: 'post', language: 'cs' })
	assert.equal(human.structuredContent.isAIGenerated, false)
	assert.equal(human.structuredContent.aiModel, null)
	// A translation marked AI-generated without a model of its own shows the original's, as readers see it.
	legacy.data.i18n.cs.isAIGenerated = true
	const machine = await old.call('get-blog-post', { id: 'post', language: 'cs' })
	assert.equal(machine.structuredContent.aiModel, 'model')
	assert.equal(german.structuredContent.live, true)
	legacy.data.hiddenAt = '2026-01-01T00:00:00Z'
	const held = await old.call('get-blog-post', { id: 'post' })
	assert.equal(held.structuredContent.live, false)
	const diary = await old.call('get-blog-post', { id: 'post', format: 'json' })
	assert.deepEqual(diary.structuredContent.content, { type: 'doc', content: [] })
	const missing = await call('get-blog-post', { id: 'post', language: 'de' })
	assert.equal(missing.isError, true)

	await call('create-blog-post', {
		blogId: 'blog',
		title: 'New',
		slug: 'new',
		markdown: '# Hi',
	})
	await call('update-blog-post', {
		blogId: 'blog',
		postId: 'post',
		expectedVersion: 'v1',
		coverFileId: null,
	})
	await call('translate-blog-post', {
		blogId: 'blog',
		postId: 'post',
		expectedVersion: 'v1',
		language: 'cs',
		title: 'Tom a Jerry',
	})
	const writes = sent.filter((request) => request.operationName === 'LuMutateBlogPost')
	assert.deepEqual(
		writes.map(({ variables }) => variables.input),
		[
			{
				blogId: 'blog',
				action: 'save',
				expectedVersion: null,
				post: { title: 'New', slug: 'new', markdown: '# Hi' },
			},
			{
				blogId: 'blog',
				postId: 'post',
				action: 'save',
				expectedVersion: 'v1',
				post: { coverFileId: null },
			},
			{
				blogId: 'blog',
				postId: 'post',
				action: 'translate',
				expectedVersion: 'v1',
				language: 'cs',
				post: { title: 'Tom a Jerry' },
			},
		],
	)
})

test('create-universe-blog opens a universe website through createAuthorUniverseBlog', async () => {
	const { call, sent } = await connect({ tools: ['blogs-write'] }, () =>
		Response.json({
			data: { result: { id: 'blog', type: 'universe', ownerId: 'universe', canPost: true, canManage: true } },
		}),
	)
	const opened = await call('create-universe-blog', { universeId: 'universe' })
	assert.equal(opened.structuredContent.id, 'blog')
	assert.equal(sent[0].operationName, 'LuCreateUniverseBlog')
	assert.deepEqual(sent[0].variables, { universeId: 'universe' })
})

test('publish-blog-post without confirm echoes the request and sends nothing', async () => {
	const { call, sent } = await connect({ tools: ['publish'] }, () =>
		Response.json({ data: { result: blogPost } }),
	)
	const input = { blogId: 'blog', postId: 'post', expectedVersion: 'v1' }
	const dry = await call('publish-blog-post', input)
	assert.equal(dry.structuredContent.published, false)
	assert.equal(sent.length, 0)
	const live = await call('publish-blog-post', {
		...input,
		language: 'cs',
		confirm: true,
	})
	// The Czech translation's own date, not the original's (unpublished) one.
	assert.equal(live.structuredContent.published, true)
	assert.equal(live.structuredContent.language, 'cs')
	assert.equal(sent[0].variables.input.action, 'publish')
	const held = await call('unpublish-blog-post', { ...input, confirm: true })
	assert.equal(sent[1].variables.input.action, 'unpublish')
	assert.equal(held.structuredContent.unpublished, true)
	// The Czech date has passed, but its original is still a draft: not live.
	assert.equal(live.structuredContent.live, false)
})

test('list errors carry all 200 unavailable IDs through the SDK and MCP', async () => {
	const ids = Array.from({ length: 200 }, (_, i) =>
		String(i).replaceAll('0', 'a').replaceAll('1', 'b').padStart(17, 'c'),
	)
	const { call } = await connect({ tools: ['save-reading-list'] }, () =>
		Response.json({
			errors: [{
				message: 'Remove unavailable stories before saving',
				extensions: { code: 'BAD_USER_INPUT', unavailableStoryIds: ids },
			}],
		}),
	)
	const result = await call('save-reading-list', {
		universeId: 'a'.repeat(17),
		name: 'Rome',
		isPublic: false,
		isOrdered: true,
		storyIds: ids,
	})
	assert.equal(result.isError, true)
	assert.deepEqual(result.structuredContent.unavailableStoryIds, ids)
	assert.ok(result.content[0].text.includes(ids.join(', ')))
})
