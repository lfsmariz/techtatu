import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import test from 'node:test';
import rehypeTableWrapper from '../src/lib/rehype-table-wrapper.js';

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

function parseFrontmatter(markdown) {
	const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown);
	return match ? match[1] : '';
}

test('rehypeTableWrapper wraps table elements without double-wrapping', () => {
	const tree = {
		type: 'root',
		children: [
			{ type: 'element', tagName: 'p', properties: {}, children: [] },
			{
				type: 'element',
				tagName: 'table',
				properties: {},
				children: [{ type: 'element', tagName: 'tbody', properties: {}, children: [] }],
			},
			{
				type: 'element',
				tagName: 'div',
				properties: { className: ['table-wrapper'] },
				children: [{ type: 'element', tagName: 'table', properties: {}, children: [] }],
			},
			{
				type: 'element',
				tagName: 'div',
				properties: { className: 'custom table-wrapper' },
				children: [{ type: 'element', tagName: 'table', properties: {}, children: [] }],
			},
		],
	};

	rehypeTableWrapper()(tree);

	assert.equal(tree.children[0].tagName, 'p');

	assert.equal(tree.children[1].tagName, 'div');
	assert.deepEqual(tree.children[1].properties.className, ['table-wrapper']);
	assert.equal(tree.children[1].children.length, 1);
	assert.equal(tree.children[1].children[0].tagName, 'table');

	assert.equal(tree.children[2].tagName, 'div');
	assert.equal(tree.children[2].children[0].tagName, 'table');

	assert.equal(tree.children[3].tagName, 'div');
	assert.equal(tree.children[3].children[0].tagName, 'table');
});

test('global.css defines table borders, alignment, wrapper overflow, and dark-mode tokens', () => {
	const css = readFileSync(new URL('../src/styles/global.css', import.meta.url), 'utf8');

	assert.match(css, /table\s*\{[\s\S]*?border-collapse:\s*collapse/);
	assert.match(css, /th,\s*\r?\ntd\s*\{[\s\S]*?border:\s*1px solid var\(--table-border\)/);
	assert.match(css, /th\[align="center"\],\s*\r?\ntd\[align="center"\]\s*\{[\s\S]*?text-align:\s*center/);
	assert.match(css, /th\[align="right"\],\s*\r?\ntd\[align="right"\]\s*\{[\s\S]*?text-align:\s*right/);
	assert.match(css, /\.table-wrapper\s*\{[\s\S]*?overflow-x:\s*auto/);
	assert.match(css, /:root\[data-theme="dark"\]\s*\{[\s\S]*?--table-border:/);
	assert.match(
		css,
		/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{[\s\S]*?:root:not\(\[data-theme="light"\]\)\s*\{[\s\S]*?--table-border:/,
	);
});

test('all published blog posts define a valid heroImage asset', () => {
	const blogRoot = BLOG_DIR.pathname;
	const files = listBlogFiles(blogRoot);
	assert.ok(files.length > 0, 'Expected blog post files');

	for (const filePath of files) {
		const frontmatter = parseFrontmatter(readFileSync(filePath, 'utf8'));
		const isDraft = /^draft:\s*true$/m.test(frontmatter);
		if (isDraft) continue;

		const heroMatch = /^heroImage:\s*['"]?([^'"\r\n]+)['"]?$/m.exec(frontmatter);
		assert.ok(heroMatch, `Published post ${filePath} is missing heroImage`);

		const assetPath = resolve(dirname(filePath), heroMatch[1]);
		assert.ok(existsSync(assetPath), `Missing heroImage asset "${heroMatch[1]}" in ${filePath}`);
	}
});
