import type { LibraryFolder } from "./library";

export interface FolderNode {
  folder: string;
  name: string;
  count: number;
  children: FolderNode[];
}

const byName = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

// One tree per source, rooted at the source itself. A folder that only holds other folders may not be listed, so it
// counts what its subfolders hold.
export function folderTrees(folders: LibraryFolder[]) {
  const bySource = new Map<string, Map<string, FolderNode>>();
  const listed = new Set<FolderNode>();

  function nodeFor(nodes: Map<string, FolderNode>, folder: string): FolderNode {
    const known = nodes.get(folder);
    if (known) return known;
    const slash = folder.lastIndexOf("/");
    const node = { folder, name: folder.slice(slash + 1), count: 0, children: [] };
    nodes.set(folder, node);
    if (folder) nodeFor(nodes, slash === -1 ? "" : folder.slice(0, slash)).children.push(node);
    return node;
  }

  function finish(node: FolderNode) {
    node.children.sort((a, b) => byName.compare(a.name, b.name));
    for (const child of node.children) finish(child);
    if (!listed.has(node)) node.count = node.children.reduce((sum, child) => sum + child.count, 0);
  }

  for (const { source, folder, count } of folders) {
    let nodes = bySource.get(source);
    if (!nodes) bySource.set(source, (nodes = new Map()));
    const node = nodeFor(nodes, folder);
    node.count = count;
    listed.add(node);
  }

  const roots = new Map<string, FolderNode>();
  for (const [source, nodes] of bySource) {
    const root = nodes.get("")!;
    finish(root);
    roots.set(source, root);
  }
  return roots;
}

// Leaving a folder out leaves out everything below it, so a subfolder can't be brought back on its own.
export const excludedWithParent = (folder: string, excludedFolders: string[]) =>
  excludedFolders.some((excluded) => folder.startsWith(`${excluded}/`));
