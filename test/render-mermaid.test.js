import assert from 'node:assert/strict';
import test from 'node:test';
import {
	applySvgSizing,
	getMermaidConfig,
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
