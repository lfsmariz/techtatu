const MERMAID_FONT_FAMILY =
	'"Atkinson", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const MERMAID_PALETTES = {
	light: {
		darkMode: false,
		primary: '#eef2ff',
		primaryText: '#182032',
		primaryBorder: '#4c60e6',
		secondary: '#f3f6fc',
		secondaryText: '#182032',
		secondaryBorder: '#b9c6e4',
		tertiary: '#e6ecfa',
		tertiaryBorder: '#8ea1cc',
		line: '#4a5c88',
		clusterBg: '#f3f6fc',
		clusterBorder: '#c2cde6',
		edgeLabelBg: '#f8faff',
		title: '#0f1219',
		noteBorder: '#8ea1cc',
	},
	dark: {
		darkMode: true,
		primary: '#252e42',
		primaryText: '#edf1fc',
		primaryBorder: '#7b90f2',
		secondary: '#1f2738',
		secondaryText: '#e0e6f3',
		secondaryBorder: '#4b5a7a',
		tertiary: '#2c3750',
		tertiaryBorder: '#61749c',
		line: '#98acff',
		clusterBg: '#1a2030',
		clusterBorder: '#455270',
		edgeLabelBg: '#1d2331',
		title: '#f4f7ff',
		noteBorder: '#5c6e96',
	},
};

const buildThemeVariables = (palette) => ({
	darkMode: palette.darkMode,
	background: 'transparent',
	fontFamily: MERMAID_FONT_FAMILY,
	fontSize: '15px',
	primaryColor: palette.primary,
	primaryTextColor: palette.primaryText,
	primaryBorderColor: palette.primaryBorder,
	secondaryColor: palette.secondary,
	secondaryTextColor: palette.secondaryText,
	secondaryBorderColor: palette.secondaryBorder,
	tertiaryColor: palette.tertiary,
	tertiaryTextColor: palette.primaryText,
	tertiaryBorderColor: palette.tertiaryBorder,
	lineColor: palette.line,
	defaultLinkColor: palette.line,
	arrowheadColor: palette.line,
	textColor: palette.secondaryText,
	mainBkg: palette.primary,
	nodeBkg: palette.primary,
	nodeBorder: palette.primaryBorder,
	clusterBkg: palette.clusterBg,
	clusterBorder: palette.clusterBorder,
	edgeLabelBackground: palette.edgeLabelBg,
	titleColor: palette.title,
	actorBkg: palette.primary,
	actorBorder: palette.primaryBorder,
	actorTextColor: palette.primaryText,
	actorLineColor: palette.line,
	signalColor: palette.line,
	signalTextColor: palette.primaryText,
	noteBkgColor: palette.secondary,
	noteBorderColor: palette.noteBorder,
	noteTextColor: palette.secondaryText,
});

const ERROR_TEXT = 'Diagram unavailable; source is shown below.';

let renderGeneration = 0;
let renderQueue = Promise.resolve();
const latestTokenByRoot = new WeakMap();

const resolveMermaidTheme = (doc = globalThis.document, matchMedia = globalThis.matchMedia) => {
	const explicitTheme = doc?.documentElement?.dataset?.theme;
	if (explicitTheme === 'dark' || explicitTheme === 'light') {
		return explicitTheme;
	}
	try {
		return matchMedia?.('(prefers-color-scheme: dark)')?.matches ? 'dark' : 'light';
	} catch {
		return 'light';
	}
};

const getMermaidConfig = (theme = 'light') => {
	const mode = theme === 'dark' ? 'dark' : 'light';
	return {
		startOnLoad: false,
		securityLevel: 'strict',
		theme: 'base',
		fontFamily: MERMAID_FONT_FAMILY,
		themeVariables: buildThemeVariables(MERMAID_PALETTES[mode]),
		themeCSS: [
			'.node rect, .node .basic.label-container { rx: 10px; ry: 10px; stroke-width: 1.5px; }',
			'.cluster rect { rx: 12px; ry: 12px; }',
			'.flowchart-link, .edgePath .path { stroke-width: 1.75px; }',
			'.edgeLabel .labelBkg { border-radius: 6px; padding: 2px 8px; }',
			'.nodeLabel p, .edgeLabel p { margin: 0; line-height: 1.35; }',
		].join('\n'),
		flowchart: {
			useMaxWidth: true,
			htmlLabels: true,
			curve: 'basis',
			padding: 18,
			nodeSpacing: 44,
			rankSpacing: 52,
			wrappingWidth: 260,
		},
	};
};

const parseMermaidSvg = (svg, doc = document) => {
	const template = doc.createElement('template');
	template.innerHTML = svg.trim();
	const svgElement = template.content.firstElementChild;
	if (!svgElement || svgElement.nodeName.toLowerCase() !== 'svg' || template.content.childElementCount !== 1) {
		throw new Error('Invalid SVG');
	}
	return svgElement;
};

const getDiagramSource = (container) => {
	const saved = container.dataset?.mermaidSource;
	if (saved !== undefined) return saved;
	const source = container.querySelector?.('.mermaid-source')?.textContent ?? '';
	if (container.dataset) {
		container.dataset.mermaidSource = source;
	}
	return source;
};

const applySvgSizing = (svgElement) => {
	const viewBox = svgElement?.getAttribute?.('viewBox');
	if (!viewBox) return;
	const parts = viewBox.trim().split(/[\s,]+/).map(Number);
	if (parts.length !== 4 || parts.some((value) => !Number.isFinite(value))) return;
	const width = parts[2];
	if (width > 0) {
		svgElement.style?.setProperty?.('--mermaid-natural-width', `${Math.ceil(width)}px`);
	}
};

const showDiagramError = (container, source, doc) => {
	container.classList?.add('mermaid-diagram--error');
	let status = container.querySelector?.('.mermaid-error');
	if (!status) {
		status = doc.createElement('p');
		status.className = 'mermaid-error';
		status.setAttribute?.('role', 'status');
		status.textContent = ERROR_TEXT;
		const existingSource = container.querySelector?.('.mermaid-source');
		if (existingSource) {
			container.prepend?.(status);
		} else {
			const sourceEl = doc.createElement('pre');
			sourceEl.className = 'mermaid-source';
			sourceEl.textContent = source;
			if (typeof container.replaceChildren === 'function') {
				container.replaceChildren(status, sourceEl);
			} else {
				container.prepend?.(status);
			}
		}
	} else {
		status.textContent = ERROR_TEXT;
	}
};

const isStaleRender = (root, generation) => latestTokenByRoot.get(root) !== generation;

const showAllDiagramErrors = (diagrams, doc) => {
	for (const container of diagrams) {
		showDiagramError(container, getDiagramSource(container), doc);
	}
};

const renderSingleDiagram = async ({ container, index, activeTheme, generation, root, doc, mermaid }) => {
	const source = getDiagramSource(container);
	try {
		const { svg } = await mermaid.render(`mermaid-diagram-${index}-${activeTheme}-${generation}`, source);
		if (isStaleRender(root, generation)) return;
		const svgElement = parseMermaidSvg(svg, doc);
		svgElement.setAttribute('role', 'img');
		svgElement.setAttribute('aria-label', 'Mermaid diagram');
		applySvgSizing(svgElement);
		container.classList?.remove('mermaid-diagram--error');
		container.replaceChildren(svgElement);
		if (container.dataset) {
			container.dataset.mermaidTheme = activeTheme;
		}
	} catch {
		if (!isStaleRender(root, generation)) {
			showDiagramError(container, source, doc);
		}
	}
};

const defaultLoadMermaid = async () => (await import('mermaid')).default;

const renderMermaid = (root = globalThis.document, options = {}) => {
	if (!root?.querySelectorAll) return Promise.resolve();
	const diagrams = [...root.querySelectorAll('[data-mermaid-diagram]')];
	if (!diagrams.length) return Promise.resolve();

	const doc = options.doc ?? (typeof root.createElement === 'function' ? root : root.ownerDocument ?? globalThis.document);
	const loadMermaid = options.loadMermaid ?? defaultLoadMermaid;
	const activeTheme = options.theme ?? resolveMermaidTheme(doc);

	renderGeneration += 1;
	const generation = renderGeneration;
	latestTokenByRoot.set(root, generation);

	const run = async () => {
		if (isStaleRender(root, generation)) return;

		let mermaid;
		try {
			mermaid = await loadMermaid();
			mermaid.initialize(getMermaidConfig(activeTheme));
		} catch {
			if (!isStaleRender(root, generation)) {
				showAllDiagramErrors(diagrams, doc);
			}
			return;
		}

		for (let index = 0; index < diagrams.length; index += 1) {
			if (isStaleRender(root, generation)) return;
			await renderSingleDiagram({
				container: diagrams[index],
				index,
				activeTheme,
				generation,
				root,
				doc,
				mermaid,
			});
		}
	};

	const queued = renderQueue.then(run, run);
	renderQueue = queued.catch(() => {});
	return queued;
};

const observeMermaidTheme = (doc = globalThis.document, options = {}) => {
	const Observer = options.MutationObserver ?? globalThis.MutationObserver;
	if (
		!doc?.documentElement ||
		typeof Observer !== 'function' ||
		!doc.querySelectorAll?.('[data-mermaid-diagram]')?.length
	) {
		return () => {};
	}

	let currentTheme = resolveMermaidTheme(doc);
	const observer = new Observer(() => {
		const nextTheme = resolveMermaidTheme(doc);
		if (nextTheme === currentTheme) return;
		currentTheme = nextTheme;
		void renderMermaid(doc, { ...options, theme: nextTheme });
	});

	observer.observe(doc.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});

	return () => observer.disconnect();
};

if (typeof document !== 'undefined') {
	void renderMermaid(document);
	observeMermaidTheme(document);
}

export {
	applySvgSizing,
	getMermaidConfig,
	observeMermaidTheme,
	parseMermaidSvg,
	renderMermaid,
	resolveMermaidTheme,
};
