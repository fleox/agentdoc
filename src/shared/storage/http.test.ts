import { afterEach, describe, expect, it, vi } from "vitest";
import { subscribeToToasts, type Toast } from "../lib/toast";
import { performRequest, storageErrorsQuiet, withQuietStorageErrors } from "./http";
import { testStorageConnection } from "./testConnection";
import { StorageError } from "./types";

function collectToasts(): { toasts: Toast[]; stop: () => void } {
  const toasts: Toast[] = [];
  const stop = subscribeToToasts((t) => toasts.push(t));
  return { toasts, stop };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("storage error toasts", () => {
  it("toasts a failed request and throws", async () => {
    const { toasts, stop } = collectToasts();
    try {
      await expect(performRequest("upload", async () => new Response("denied", { status: 403 }))).rejects.toBeInstanceOf(StorageError);
      await expect(performRequest("get", () => Promise.reject(new TypeError("Failed to fetch")))).rejects.toThrow("Failed to fetch");
      expect(toasts.map((t) => t.level)).toEqual(["error", "error"]);
    } finally {
      stop();
    }
  });

  it("withQuietStorageErrors keeps the errors but drops the toasts", async () => {
    const { toasts, stop } = collectToasts();
    try {
      await withQuietStorageErrors(async () => {
        expect(storageErrorsQuiet()).toBe(true);
        await expect(performRequest("upload", async () => new Response("denied", { status: 403 }))).rejects.toMatchObject({ status: 403 });
        await expect(performRequest("get", () => Promise.reject(new TypeError("Failed to fetch")))).rejects.toThrow();
      });
      await expect(withQuietStorageErrors(async () => Promise.reject(new Error("boom")))).rejects.toThrow("boom");
      expect(storageErrorsQuiet()).toBe(false);
      expect(toasts).toEqual([]);
      // Back to normal afterwards.
      await expect(performRequest("upload", async () => new Response("", { status: 500 }))).rejects.toBeInstanceOf(StorageError);
      expect(toasts).toHaveLength(1);
    } finally {
      stop();
    }
  });

  it("testStorageConnection reports inline only (no toast)", async () => {
    const fetchMock = vi.fn(async () => new Response("<Error><Code>AccessDenied</Code></Error>", { status: 403 }));
    vi.stubGlobal("fetch", fetchMock);
    const { toasts, stop } = collectToasts();
    try {
      const res = await testStorageConnection("s3", { region: "eu-west-3", bucket: "b", accessKeyId: "AKIA", secretAccessKey: "secret", siteUrl: "https://docs.example.com" });
      expect(res.ok).toBe(false);
      expect(res.detail).toContain("(403)");
      expect(fetchMock).toHaveBeenCalled();
      expect(toasts).toEqual([]);
      expect(storageErrorsQuiet()).toBe(false);
    } finally {
      stop();
    }
  });
});
