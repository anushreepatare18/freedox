/**
 * stack.js
 * Explicit Singly Linked List implementation of a Stack (LIFO)
 * for Freedox (Free the Spider) DFS & Backtracking.
 */

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.FreedoxStack = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /**
   * Represents a single node in the linked stack.
   */
  class StackNode {
    constructor(data, next = null) {
      this.data = data;
      this.next = next;
    }
  }

  /**
   * Linked-list-based Stack with explicit LIFO operations.
   */
  class LinkedStack {
    constructor(maxCapacity = Infinity) {
      this.top = null;
      this._size = 0;
      this.maxCapacity = maxCapacity;
    }

    /**
     * Pushes an element onto the top of the stack.
     * @param {*} data
     * @returns {{ ok: boolean, message: string, size: number }}
     */
    push(data) {
      if (this._size >= this.maxCapacity) {
        return {
          ok: false,
          message: `Stack Overflow: cannot push (${this._formatData(data)}), capacity ${this.maxCapacity} reached.`,
          size: this._size
        };
      }
      const node = new StackNode(data, this.top);
      this.top = node;
      this._size += 1;
      return {
        ok: true,
        message: `PUSH ${this._formatData(data)} -> stack size ${this._size}`,
        size: this._size
      };
    }

    /**
     * Pops and returns the top element from the stack.
     * @returns {{ ok: boolean, data: *, message: string, size: number }}
     */
    pop() {
      if (this.isEmpty()) {
        return {
          ok: false,
          data: null,
          message: 'Stack Underflow: cannot pop from an empty stack.',
          size: 0
        };
      }
      const poppedNode = this.top;
      this.top = poppedNode.next;
      poppedNode.next = null;
      this._size -= 1;
      return {
        ok: true,
        data: poppedNode.data,
        message: `POP ${this._formatData(poppedNode.data)} -> stack size ${this._size}`,
        size: this._size
      };
    }

    /**
     * Returns the top element without removing it.
     * @returns {*}
     */
    peek() {
      if (this.isEmpty()) {
        return null;
      }
      return this.top.data;
    }

    /**
     * Checks whether the stack is empty.
     * @returns {boolean}
     */
    isEmpty() {
      return this._size === 0;
    }

    /**
     * Returns the current number of elements in the stack.
     * @returns {number}
     */
    size() {
      return this._size;
    }

    /**
     * Empties the stack.
     */
    clear() {
      this.top = null;
      this._size = 0;
    }

    /**
     * Returns an array of elements ordered from BOTTOM to TOP
     * (useful for rendering the path from start A to current TOP).
     * @returns {Array<*>}
     */
    toArrayBottomToTop() {
      const result = new Array(this._size);
      let current = this.top;
      let idx = this._size - 1;
      while (current !== null) {
        result[idx] = current.data;
        current = current.next;
        idx -= 1;
      }
      return result;
    }

    /**
     * Returns an array of elements ordered from TOP to BOTTOM.
     * @returns {Array<*>}
     */
    toArrayTopToBottom() {
      const result = [];
      let current = this.top;
      while (current !== null) {
        result.push(current.data);
        current = current.next;
      }
      return result;
    }

    /**
     * Checks if a coordinate {x, y} exists in the stack.
     * @param {number} x
     * @param {number} y
     * @returns {boolean}
     */
    containsCoord(x, y) {
      let current = this.top;
      while (current !== null) {
        if (current.data && current.data.x === x && current.data.y === y) {
          return true;
        }
        current = current.next;
      }
      return false;
    }

    _formatData(data) {
      if (data && typeof data.x === 'number' && typeof data.y === 'number') {
        return `(${data.x},${data.y})`;
      }
      return String(data);
    }
  }

  return {
    StackNode,
    LinkedStack
  };
}));
