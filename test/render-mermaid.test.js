import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import {
	applySvgSizing,
	getMermaidConfig,
	observeMermaidTheme,
	parseMermaidSvg,
	renderMermaid,
	resolveMermaidTheme,
} from '../src/scripts/render-mermaid.js';

function templateDocument({ rootName = 'svg', childElementCount = 1 } = {}) {
	const content = {
		firstElementChild: { nodeName: rootName },
		childElementCount,
	};
	const html = [];
	return { document: {
		createElement: (name) => {
			assert.equal(name, 'template');
			return { content, set innerHTML(value) { html.push(value); } };
		},
	}, html };
}

function createFakeSvgElement(viewBox = '0 0 320 480') {
	const attributes = new Map();
	const styles = new Map();
	return {
		nodeName: 'svg',
		attributes,
		style: {
			setProperty: (key, value) => styles.set(key, value),
			getPropertyValue: (key) => styles.get(key) ?? '',
		},
		setAttribute: (key, value) => attributes.set(key, value),
		getAttribute: (key) => (key === 'viewBox' ? viewBox : attributes.get(key) ?? null),
	};
}

function createMockMermaidDocument({ theme = 'dark', sources = ['flowchart TD\nA --> B'], viewBox = '0 0 320 480' } = {}) {
	const containers = sources.map((source) => {
		const classes = new Set(['mermaid-diagram']);
		let children = [{ className: 'mermaid-source', textContent: source }];

		return {
			dataset: {},
			classList: {
				add: (name) => classes.add(name),
				remove: (name) => classes.delete(name),
				has: (name) => classes.has(name),
			},
			querySelector: (selector) => {
				const className = selector.startsWith('.') ? selector.slice(1) : selector;
				return children.find((child) => child.className === className) ?? null;
			},
			prepend: (node) => {
				children = [node, ...children];
			},
			replaceChildren: (...nodes) => {
				children = nodes;
			},
			get children() {
				return children;
			},
		};
	});

	const doc = {
		documentElement: { dataset: { theme } },
		querySelectorAll: (selector) => (selector === '[data-mermaid-diagram]' ? containers : []),
		createElement: (tagName) => {
			if (tagName === 'template') {
				let parsedSvg = null;
				return {
					set innerHTML(value) {
						const match = /viewBox="([^"]+)"/.exec(value);
						parsedSvg = createFakeSvgElement(match ? match[1] : viewBox);
					},
					get content() {
						return {
							firstElementChild: parsedSvg,
							childElementCount: parsedSvg ? 1 : 0,
						};
					},
				};
			}
			return {
				nodeName: tagName,
				className: '',
				textContent: '',
				attributes: new Map(),
				setAttribute(key, value) {
					this.attributes.set(key, value);
				},
			};
		},
	};

	return { doc, containers };
}

test('parseMermaidSvg accepts HTML-style br output from Mermaid', () => {
	const fixture = templateDocument();
	const svg = parseMermaidSvg('<svg><foreignObject><p>label<br></p></foreignObject></svg>', fixture.document);

	assert.equal(svg.nodeName, 'svg');
	assert.match(fixture.html[0], /<br>/);
});

test('parseMermaidSvg rejects output without exactly one SVG root', () => {
	assert.throws(
		() => parseMermaidSvg('<div>not a diagram</div>', templateDocument({ rootName: 'div' }).document),
		/Invalid SVG/,
	);
	assert.throws(
		() => parseMermaidSvg('<svg></svg><svg></svg>', templateDocument({ childElementCount: 2 }).document),
		/Invalid SVG/,
	);
});

test('resolveMermaidTheme respects explicit data-theme and falls back to system preference', () => {
	assert.equal(
		resolveMermaidTheme({ documentElement: { dataset: { theme: 'dark' } } }, () => ({ matches: false })),
		'dark',
	);
	assert.equal(
		resolveMermaidTheme({ documentElement: { dataset: { theme: 'light' } } }, () => ({ matches: true })),
		'light',
	);
	assert.equal(
		resolveMermaidTheme({ documentElement: { dataset: {} } }, () => ({ matches: true })),
		'dark',
	);
	assert.equal(
		resolveMermaidTheme({ documentElement: { dataset: {} } }, () => { throw new Error('unavailable'); }),
		'light',
	);
});

test('getMermaidConfig provides themed base configuration with legible dark-mode edges', () => {
	const lightConfig = getMermaidConfig('light');
	const darkConfig = getMermaidConfig('dark');

	assert.equal(lightConfig.theme, 'base');
	assert.equal(darkConfig.theme, 'base');
	assert.equal(lightConfig.securityLevel, 'strict');
	assert.equal(darkConfig.securityLevel, 'strict');
	assert.match(lightConfig.fontFamily, /Atkinson/);
	assert.equal(lightConfig.flowchart.curve, 'basis');

	assert.notEqual(darkConfig.themeVariables.lineColor, lightConfig.themeVariables.lineColor);
	assert.notEqual(darkConfig.themeVariables.lineColor, '#333');
	assert.notEqual(darkConfig.themeVariables.lineColor, '#000');
	assert.notEqual(darkConfig.themeVariables.arrowheadColor, '#333');
	assert.notEqual(darkConfig.themeVariables.primaryColor, lightConfig.themeVariables.primaryColor);
	assert.notEqual(darkConfig.themeVariables.primaryTextColor, lightConfig.themeVariables.primaryTextColor);
	assert.notEqual(darkConfig.themeVariables.edgeLabelBackground, lightConfig.themeVariables.edgeLabelBackground);
	assert.equal(darkConfig.themeVariables.darkMode, true);
	assert.equal(lightConfig.themeVariables.darkMode, false);
});

test('applySvgSizing sets --mermaid-natural-width from valid viewBox and ignores malformed values', () => {
	const validSvg = createFakeSvgElement('0 0 640.4 300');
	applySvgSizing(validSvg);
	assert.equal(validSvg.style.getPropertyValue('--mermaid-natural-width'), '641px');

	const invalidSvg = createFakeSvgElement('invalid');
	applySvgSizing(invalidSvg);
	assert.equal(invalidSvg.style.getPropertyValue('--mermaid-natural-width'), '');

	const emptySvg = createFakeSvgElement(null);
	applySvgSizing(emptySvg);
	assert.equal(emptySvg.style.getPropertyValue('--mermaid-natural-width'), '');
});

test('renderMermaid is a no-op when root is missing or contains no diagrams', async () => {
	let loaderCalls = 0;
	const loadMermaid = async () => {
		loaderCalls += 1;
		return {};
	};

	await renderMermaid(null, { loadMermaid });
	const { doc } = createMockMermaidDocument({ sources: [] });
	await renderMermaid(doc, { loadMermaid });

	assert.equal(loaderCalls, 0);
});

test('renderMermaid applies active theme, preserves source, and re-renders with distinct IDs on theme toggle', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'dark',
		sources: ['flowchart LR\nA --> B'],
	});
	const initializedConfigs = [];
	const renderedCalls = [];
	const mockMermaid = {
		initialize: (config) => initializedConfigs.push(config),
		render: async (id, source) => {
			renderedCalls.push({ id, source });
			return { svg: '<svg viewBox="0 0 710 220"></svg>' };
		},
	};

	await renderMermaid(doc, { loadMermaid: async () => mockMermaid });

	assert.equal(initializedConfigs.length, 1);
	assert.equal(initializedConfigs[0].themeVariables.darkMode, true);
	assert.equal(containers[0].dataset.mermaidSource, 'flowchart LR\nA --> B');
	assert.equal(containers[0].dataset.mermaidTheme, 'dark');
	assert.equal(containers[0].children[0].nodeName, 'svg');
	assert.equal(containers[0].children[0].style.getPropertyValue('--mermaid-natural-width'), '710px');

	doc.documentElement.dataset.theme = 'light';
	await renderMermaid(doc, { loadMermaid: async () => mockMermaid });

	assert.equal(initializedConfigs.length, 2);
	assert.equal(initializedConfigs[1].themeVariables.darkMode, false);
	assert.equal(renderedCalls.length, 2);
	assert.equal(renderedCalls[1].source, 'flowchart LR\nA --> B');
	assert.notEqual(renderedCalls[0].id, renderedCalls[1].id);
	assert.equal(containers[0].dataset.mermaidTheme, 'light');
});

test('renderMermaid handles loader failure across all diagram containers', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'dark',
		sources: ['flowchart TD\nA --> B', 'flowchart LR\nC --> D'],
	});

	await renderMermaid(doc, {
		loadMermaid: async () => {
			throw new Error('chunk load failed');
		},
	});

	for (const container of containers) {
		assert.equal(container.classList.has('mermaid-diagram--error'), true);
		assert.equal(container.children[0].className, 'mermaid-error');
		assert.equal(container.children[1].className, 'mermaid-source');
	}
});

test('renderMermaid restores mermaid-source if a re-render fails after initial SVG render', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'dark',
		sources: ['flowchart TD\nA --> B'],
	});
	let shouldFail = false;
	const mockMermaid = {
		initialize: () => {},
		render: async () => {
			if (shouldFail) throw new Error('re-render failed');
			return { svg: '<svg viewBox="0 0 300 400"></svg>' };
		},
	};

	await renderMermaid(doc, { loadMermaid: async () => mockMermaid });
	assert.equal(containers[0].children[0].nodeName, 'svg');

	shouldFail = true;
	doc.documentElement.dataset.theme = 'light';
	await renderMermaid(doc, { loadMermaid: async () => mockMermaid });

	assert.equal(containers[0].classList.has('mermaid-diagram--error'), true);
	assert.equal(containers[0].children.length, 2);
	assert.equal(containers[0].children[0].className, 'mermaid-error');
	assert.equal(containers[0].children[1].className, 'mermaid-source');
	assert.equal(containers[0].children[1].textContent, 'flowchart TD\nA --> B');
});

test('renderMermaid skips superseded concurrent renders on rapid theme switches', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'dark',
		sources: ['flowchart TD\nA --> B'],
	});
	let releaseDarkRender;
	const darkRenderGate = new Promise((resolve) => {
		releaseDarkRender = resolve;
	});
	let darkRenderStarted;
	const darkStartedPromise = new Promise((resolve) => {
		darkRenderStarted = resolve;
	});

	const mockMermaid = {
		initialize: () => {},
		render: async (id) => {
			if (id.includes('-dark-')) {
				darkRenderStarted();
				await darkRenderGate;
				return { svg: '<svg viewBox="0 0 200 200"></svg>' };
			}
			return { svg: '<svg viewBox="0 0 500 200"></svg>' };
		},
	};

	const firstRender = renderMermaid(doc, { theme: 'dark', loadMermaid: async () => mockMermaid });
	await darkStartedPromise;

	doc.documentElement.dataset.theme = 'light';
	const secondRender = renderMermaid(doc, { theme: 'light', loadMermaid: async () => mockMermaid });
	releaseDarkRender();

	await Promise.all([firstRender, secondRender]);

	assert.equal(containers[0].dataset.mermaidTheme, 'light');
	assert.equal(containers[0].children[0].style.getPropertyValue('--mermaid-natural-width'), '500px');
});

test('renderMermaid shows error status without duplicating error banner across repeated failures', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'light',
		sources: ['flowchart TD\nA --> B'],
	});
	const failingMermaid = {
		initialize: () => {},
		render: async () => {
			throw new Error('syntax error');
		},
	};

	await renderMermaid(doc, { loadMermaid: async () => failingMermaid });
	await renderMermaid(doc, { loadMermaid: async () => failingMermaid });

	assert.equal(containers[0].classList.has('mermaid-diagram--error'), true);
	const errorNodes = containers[0].children.filter((node) => node.className === 'mermaid-error');
	assert.equal(errorNodes.length, 1);
	assert.equal(errorNodes[0].textContent, 'Diagram unavailable; source is shown below.');
	const sourceNodes = containers[0].children.filter((node) => node.className === 'mermaid-source');
	assert.equal(sourceNodes.length, 1);
});

test('observeMermaidTheme returns a no-op cleanup when MutationObserver or diagrams are absent', () => {
	const { doc } = createMockMermaidDocument({ sources: ['flowchart TD\nA --> B'] });
	const cleanupWithoutObserver = observeMermaidTheme(doc);
	assert.equal(typeof cleanupWithoutObserver, 'function');
	cleanupWithoutObserver();

	const { doc: emptyDoc } = createMockMermaidDocument({ sources: [] });
	let constructed = false;
	class UnusedObserver {
		constructor() {
			constructed = true;
		}
	}
	const cleanupWithoutDiagrams = observeMermaidTheme(emptyDoc, { MutationObserver: UnusedObserver });
	cleanupWithoutDiagrams();
	assert.equal(constructed, false);
});

test('observeMermaidTheme watches data-theme changes, re-renders once per change, and disconnects on cleanup', async () => {
	const { doc, containers } = createMockMermaidDocument({
		theme: 'dark',
		sources: ['flowchart TD\nA --> B'],
	});
	let observerCallback;
	let observedTarget;
	let observedOptions;
	let disconnected = false;

	class MockMutationObserver {
		constructor(callback) {
			observerCallback = callback;
		}
		observe(target, options) {
			observedTarget = target;
			observedOptions = options;
		}
		disconnect() {
			disconnected = true;
		}
	}

	let renderCount = 0;
	let resolveObservedRender;
	const observedRenderDone = new Promise((resolve) => {
		resolveObservedRender = resolve;
	});

	const mockMermaid = {
		initialize: () => {},
		render: async () => {
			renderCount += 1;
			resolveObservedRender();
			return { svg: '<svg viewBox="0 0 320 480"></svg>' };
		},
	};

	const cleanup = observeMermaidTheme(doc, {
		MutationObserver: MockMutationObserver,
		loadMermaid: async () => mockMermaid,
	});

	assert.equal(observedTarget, doc.documentElement);
	assert.deepEqual(observedOptions, { attributes: true, attributeFilter: ['data-theme'] });

	// Same theme does not trigger re-render
	observerCallback();
	assert.equal(renderCount, 0);

	// Theme change triggers re-render
	doc.documentElement.dataset.theme = 'light';
	observerCallback();
	await observedRenderDone;
	// Allow replaceChildren after async render to settle
	await new Promise((resolve) => setTimeout(resolve, 0));

	assert.equal(renderCount, 1);
	assert.equal(containers[0].dataset.mermaidTheme, 'light');

	cleanup();
	assert.equal(disconnected, true);
});

test('BlogPost.astro places Mermaid styles in an unscoped global stylesheet', () => {
	const blogPostSource = readFileSync(new URL('../src/layouts/BlogPost.astro', import.meta.url), 'utf8');
	const scopedStyleMatch = /<style>([\s\S]*?)<\/style>/.exec(blogPostSource);
	const globalStyleMatch = /<style is:global>([\s\S]*?)<\/style>/.exec(blogPostSource);

	assert.ok(scopedStyleMatch, 'Expected a scoped <style> block in BlogPost.astro');
	assert.ok(globalStyleMatch, 'Expected a <style is:global> block in BlogPost.astro');
	assert.doesNotMatch(scopedStyleMatch[1], /\.mermaid-diagram/);
	assert.match(globalStyleMatch[1], /\.mermaid-diagram\s*\{/);
	assert.match(globalStyleMatch[1], /:root\[data-theme="dark"\]\s+\.mermaid-diagram/);
	assert.match(globalStyleMatch[1], /margin-inline:\s*auto/);
	assert.match(globalStyleMatch[1], /\.mermaid-diagram svg p\s*\{[\s\S]*?margin:\s*0/);
});
