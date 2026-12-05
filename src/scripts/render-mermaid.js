const MERMAID_FONT_FAMILY =
	'"Atkinson", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

const MERMAID_THEME_VARIABLES = {
	light: {
		darkMode: false,
		background: 'transparent',
		fontFamily: MERMAID_FONT_FAMILY,
		fontSize: '15px',
		primaryColor: '#eef2ff',
		primaryTextColor: '#182032',
		primaryBorderColor: '#4c60e6',
		secondaryColor: '#f3f6fc',
		secondaryTextColor: '#182032',
		secondaryBorderColor: '#b9c6e4',
		tertiaryColor: '#e6ecfa',
		tertiaryTextColor: '#182032',
		tertiaryBorderColor: '#8ea1cc',
		lineColor: '#4a5c88',
		defaultLinkColor: '#4a5c88',
		arrowheadColor: '#4a5c88',
		textColor: '#182032',
		mainBkg: '#eef2ff',
		nodeBkg: '#eef2ff',
		nodeBorder: '#4c60e6',
		clusterBkg: '#f3f6fc',
		clusterBorder: '#c2cde6',
		edgeLabelBackground: '#f8faff',
		titleColor: '#0f1219',
		actorBkg: '#eef2ff',
		actorBorder: '#4c60e6',
		actorTextColor: '#182032',
		actorLineColor: '#4a5c88',
		signalColor: '#4a5c88',
		signalTextColor: '#182032',
		noteBkgColor: '#f3f6fc',
		noteBorderColor: '#8ea1cc',
		noteTextColor: '#182032',
	},
	dark: {
		darkMode: true,
		background: 'transparent',
		fontFamily: MERMAID_FONT_FAMILY,
		fontSize: '15px',
		primaryColor: '#252e42',
		primaryTextColor: '#edf1fc',
		primaryBorderColor: '#7b90f2',
		secondaryColor: '#1f2738',
		secondaryTextColor: '#e0e6f3',
		secondaryBorderColor: '#4b5a7a',
		tertiaryColor: '#2c3750',
		tertiaryTextColor: '#edf1fc',
		tertiaryBorderColor: '#61749c',
		lineColor: '#98acff',
		defaultLinkColor: '#98acff',
		arrowheadColor: '#98acff',
		textColor: '#e0e6f3',
		mainBkg: '#252e42',
		nodeBkg: '#252e42',
		nodeBorder: '#7b90f2',
		clusterBkg: '#1a2030',
		clusterBorder: '#455270',
		edgeLabelBackground: '#1d2331',
		titleColor: '#f4f7ff',
		actorBkg: '#252e42',
		actorBorder: '#7b90f2',
		actorTextColor: '#edf1fc',
		actorLineColor: '#98acff',
		signalColor: '#98acff',
		signalTextColor: '#edf1fc',
		noteBkgColor: '#1f2738',
		noteBorderColor: '#5c6e96',
		noteTextColor: '#e0e6f3',
	},
};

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
		themeVariables: { ...MERMAID_THEME_VARIABLES[mode] },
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
		if (latestTokenByRoot.get(root) !== generation) return;

		let mermaid;
		try {
			mermaid = await loadMermaid();
			mermaid.initialize(getMermaidConfig(activeTheme));
		} catch {
			if (latestTokenByRoot.get(root) !== generation) return;
			for (const container of diagrams) {
				showDiagramError(container, getDiagramSource(container), doc);
			}
			return;
		}

		for (let index = 0; index < diagrams.length; index += 1) {
			if (latestTokenByRoot.get(root) !== generation) return;
			const container = diagrams[index];
			const source = getDiagramSource(container);
			try {
				const { svg } = await mermaid.render(`mermaid-diagram-${index}-${activeTheme}-${generation}`, source);
				if (latestTokenByRoot.get(root) !== generation) return;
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
				if (latestTokenByRoot.get(root) !== generation) return;
				showDiagramError(container, source, doc);
			}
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
		renderMermaid(doc, { ...options, theme: nextTheme });
	});

	observer.observe(doc.documentElement, {
		attributes: true,
		attributeFilter: ['data-theme'],
	});

	return () => observer.disconnect();
};

if (typeof document !== 'undefined') {
	renderMermaid(document);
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
