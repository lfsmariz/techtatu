/**
 * Wrap HAST `<table>` elements inside `<div class="table-wrapper">` so wide
 * Markdown tables scroll horizontally without breaking page layout or rounded borders.
 */
const hasClass = (node, className) => {
	const classes = node?.properties?.className;
	if (Array.isArray(classes)) return classes.includes(className);
	if (typeof classes === 'string') return classes.split(/\s+/).includes(className);
	return false;
};

const walk = (node) => {
	if (!node || !Array.isArray(node.children)) return;

	for (let index = 0; index < node.children.length; index += 1) {
		const child = node.children[index];
		if (!child || child.type !== 'element') {
			walk(child);
			continue;
		}

		if (child.tagName === 'div' && hasClass(child, 'table-wrapper')) {
			continue;
		}

		if (child.tagName === 'table') {
			node.children[index] = {
				type: 'element',
				tagName: 'div',
				properties: { className: ['table-wrapper'] },
				children: [child],
			};
		} else {
			walk(child);
		}
	}
};

export default function rehypeTableWrapper() {
	return (tree) => walk(tree);
}
