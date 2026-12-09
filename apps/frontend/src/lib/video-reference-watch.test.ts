// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import {
  clearVideoReferencesPending,
  markVideoReferencesPending,
  roadmapHasVideoReference,
  videoReferencesPending,
} from "./video-reference-watch";

// Node's localStorage is unset unless --localstorage-file is passed.
function memoryStorage(): Storage {
  const data: Record<string, string> = {};
  return {
    get length() {
      return Object.keys(data).length;
    },
    clear() {
      Object.keys(data).forEach((key) => {
        delete data[key];
      });
    },
    getItem: (key) => (Object.prototype.hasOwnProperty.call(data, key) ? data[key] : null),
    key: (index) => Object.keys(data)[index] ?? null,
    removeItem(key) {
      delete data[key];
    },
    setItem(key, value) {
      data[key] = String(value);
    },
  };
}

beforeEach(() => {
  Object.defineProperty(window, "localStorage", {
    configurable: true,
    value: memoryStorage(),
  });
});

afterEach(() => {
  clearVideoReferencesPending();
});

describe("video reference watch", () => {
  it("remembers that a forge is waiting for its video pass", () => {
    expect(videoReferencesPending()).toBe(false);
    markVideoReferencesPending();
    expect(videoReferencesPending()).toBe(true);
    clearVideoReferencesPending();
    expect(videoReferencesPending()).toBe(false);
  });

  it("sees a YouTube reference on the roadmap", () => {
    expect(
      roadmapHasVideoReference([
        { references: [{ url: "https://fastapi.tiangolo.com/" }] },
      ]),
    ).toBe(false);
    expect(
      roadmapHasVideoReference([
        { references: [{ url: "https://www.youtube.com/watch?v=abcdefghijk" }] },
      ]),
    ).toBe(true);
  });
});
