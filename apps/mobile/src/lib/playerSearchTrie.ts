interface TrieNode<T> {
  children: Map<string, TrieNode<T>>;
  items: Set<T>;
}

/**
 * Prefix Trie indexing full names and word tokens for O(L) leaderboard search
 * (where L is query length), returning matches in insertion/rank order.
 */
export class PlayerSearchTrie<T> {
  private readonly root: TrieNode<T> = { children: new Map(), items: new Set() };

  insert(text: string, item: T): void {
    const normalized = text.trim().toLowerCase();
    if (!normalized) return;

    const tokens = normalized.split(/\s+/);
    const keys = tokens.length > 1 ? [normalized, ...tokens] : tokens;
    for (const key of keys) {
      let node = this.root;
      for (const char of key) {
        let next = node.children.get(char);
        if (!next) {
          next = { children: new Map(), items: new Set() };
          node.children.set(char, next);
        }
        node = next;
        node.items.add(item);
      }
    }
  }

  search(query: string): T[] {
    const normalized = query.trim().toLowerCase();
    if (!normalized) return [];

    let node: TrieNode<T> | undefined = this.root;
    for (const char of normalized) {
      node = node.children.get(char);
      if (!node) return [];
    }
    return Array.from(node.items);
  }
}
