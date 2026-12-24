/**
 * Generic binary Min-Heap for O(N log N) build and O(k log N) top-k extraction.
 */
export class MinHeap<T> {
  private readonly heap: T[] = [];

  constructor(private readonly compare: (a: T, b: T) => number) {}

  get size(): number {
    return this.heap.length;
  }

  peek(): T | undefined {
    return this.heap[0];
  }

  push(item: T): void {
    this.heap.push(item);
    this.bubbleUp(this.heap.length - 1);
  }

  pop(): T | undefined {
    if (this.heap.length === 0) return undefined;
    const top = this.heap[0];
    const last = this.heap.pop()!;
    if (this.heap.length > 0) {
      this.heap[0] = last;
      this.sinkDown(0);
    }
    return top;
  }

  extractTopK(k: number): T[] {
    const result: T[] = [];
    const limit = Math.min(k, this.heap.length);
    for (let i = 0; i < limit; i++) {
      const item = this.pop();
      if (item !== undefined) result.push(item);
    }
    return result;
  }

  private bubbleUp(index: number): void {
    let idx = index;
    while (idx > 0) {
      const parent = (idx - 1) >> 1;
      const current = this.heap[idx]!;
      const parentItem = this.heap[parent]!;
      if (this.compare(current, parentItem) >= 0) break;
      this.heap[idx] = parentItem;
      this.heap[parent] = current;
      idx = parent;
    }
  }

  private sinkDown(index: number): void {
    let idx = index;
    const n = this.heap.length;
    while (true) {
      let smallest = idx;
      const left = idx * 2 + 1;
      const right = idx * 2 + 2;
      if (left < n && this.compare(this.heap[left]!, this.heap[smallest]!) < 0) {
        smallest = left;
      }
      if (right < n && this.compare(this.heap[right]!, this.heap[smallest]!) < 0) {
        smallest = right;
      }
      if (smallest === idx) break;
      const current = this.heap[idx]!;
      this.heap[idx] = this.heap[smallest]!;
      this.heap[smallest] = current;
      idx = smallest;
    }
  }
}
