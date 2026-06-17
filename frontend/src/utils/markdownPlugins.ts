import { visit } from 'unist-util-visit';

// Helper to get text content from a node
const getNodeText = (node: any): string => {
    if (node.value) return node.value;
    if (node.children) return node.children.map(getNodeText).join('');
    return '';
};

export const remarkRemoveEmptyTableColumns = () => {
    return (tree: any) => {
        visit(tree, 'table', (node: any) => {
            if (!node.children || node.children.length === 0) return;

            // Assuming all rows have the same number of cells (standard GFM)
            // If strict GFM, header row determines count.
            const colCount = node.children[0].children.length;
            const emptyColIndices = new Set<number>();

            // Check each column
            for (let i = 0; i < colCount; i++) {
                let isColumnEmpty = true;

                // Iterate through all rows (including header)
                for (const row of node.children) {
                    const cell = row.children[i];
                    // If cell doesn't exist (malformed table), skip or treat as empty
                    if (!cell) continue;

                    const text = getNodeText(cell).trim();
                    if (text) {
                        isColumnEmpty = false;
                        break;
                    }
                }

                if (isColumnEmpty) {
                    emptyColIndices.add(i);
                }
            }

            // If we have empty columns, remove them
            if (emptyColIndices.size > 0) {
                // Remove from align configuration
                if (node.align) {
                    node.align = node.align.filter((_: any, index: number) => !emptyColIndices.has(index));
                }

                // Remove cells from each row
                node.children.forEach((row: any) => {
                    row.children = row.children.filter((_: any, index: number) => !emptyColIndices.has(index));
                });
            }
        });
    };
};
