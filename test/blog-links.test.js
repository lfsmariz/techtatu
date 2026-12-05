import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

const BLOG_DIR = new URL('../src/content/blog/', import.meta.url);

function listBlogFiles(dir) {
	const files = [];
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const fullPath = join(dir, entry.name);
		if (entry.isDirectory()) {
			files.push(...listBlogFiles(fullPath));
		} else if (/\.(md|mdx)$/i.test(entry.name)) {
			files.push(fullPath);
		}
	}
	return files;
}

function extractInternalBlogLinks(markdown) {
	const links = [];
	const markdownPattern = /\[[^\]]*\]\((\/(?:en\/)?blog\/[^)\s#?]+)\/?(?:[#?][^)]*)?\)/g;
	const htmlPattern = /href=["'](\/(?:en\/)?blog\/[^"'\s#?]+)\/?(?:[#?][^"']*)?["']/g;

	for (const pattern of [markdownPattern, htmlPattern]) {
		for (const match of markdown.matchAll(pattern)) {
			links.push(match[1]);
		}
	}
	return links;
}

test('all internal /blog/ and /en/blog/ links resolve to existing blog posts', () => {
	const blogRoot = BLOG_DIR.pathname;
	const files = listBlogFiles(blogRoot);
	assert.ok(files.length > 0, 'Expected blog post files');

	for (const filePath of files) {
		const content = readFileSync(filePath, 'utf8');
		assert.doesNotMatch(
			content,
			/(?<!\[)\bLINK\b/,
			`Unlinked placeholder "LINK" found in ${filePath}`,
		);

		const links = extractInternalBlogLinks(content);
		for (const target of links) {
			const isEnglish = target.startsWith('/en/blog/');
			const slug = target.replace(/^\/(?:en\/)?blog\//, '').replace(/\/$/, '');
			const targetBase = isEnglish ? join(blogRoot, 'en', slug) : join(blogRoot, slug);
			const exists = existsSync(`${targetBase}.md`) || existsSync(`${targetBase}.mdx`);
			assert.ok(exists, `Broken internal blog link "${target}" in ${filePath}`);
		}
	}
});

test('base-code articles are linked in PT-BR and EN and marked as drafts', () => {
	const blogRoot = BLOG_DIR.pathname;
	const pairs = [
		{ article: '000002-criando-um-gerador', target: '000002-base-code' },
		{ article: '000003-economizando-tokens', target: '000003-base-code' },
	];

	for (const { article, target } of pairs) {
		const ptArticle = readFileSync(join(blogRoot, `${article}.md`), 'utf8');
		const enArticle = readFileSync(join(blogRoot, 'en', `${article}.md`), 'utf8');
		const ptBaseCode = readFileSync(join(blogRoot, `${target}.md`), 'utf8');
		const enBaseCode = readFileSync(join(blogRoot, 'en', `${target}.md`), 'utf8');

		assert.ok(ptArticle.includes(`[LINK](/blog/${target}/)`), `Missing PT-BR link to ${target}`);
		assert.ok(enArticle.includes(`[LINK](/en/blog/${target}/)`), `Missing EN link to ${target}`);
		assert.match(ptBaseCode, /^draft:\s*true$/m);
		assert.match(enBaseCode, /^draft:\s*true$/m);
	}
});
