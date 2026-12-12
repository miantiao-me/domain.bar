import assert from "node:assert/strict";
import { afterEach, test, vi } from "vite-plus/test";

afterEach(() => vi.useRealTimers());
import { fetchWithTimeout } from "../src/shared/http.ts";
import { request, ServiceError } from "../src/shared/service.ts";
import { settled, type FetchInput } from "./helpers.ts";

test("skips a request that has already been canceled", async () => {
  const controller = new AbortController();
  const reason = new Error("已取消");
  controller.abort(reason);
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url: FetchInput, init?: RequestInit) => {
    init?.signal?.throwIfAborted();
    return new Response("ok");
  });
  await assert.rejects(fetchWithTimeout("https://fixture.invalid", { signal: controller.signal }), {
    message: reason.message,
  });
});

test("aborts an active request and preserves the cancellation reason", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.spyOn(globalThis, "fetch").mockImplementation(
    (_url: FetchInput, init?: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init!.signal!.addEventListener("abort", () => reject(init!.signal!.reason), { once: true });
      }),
  );
  const controller = new AbortController();
  const reason = new Error("用户取消");
  const pending = fetchWithTimeout("https://fixture.invalid", { signal: controller.signal }, 50);
  const outcome = pending.catch((error: unknown) => error);
  controller.abort(reason);
  vi.advanceTimersByTime(50);
  assert.equal(await outcome, reason);
});

test("applies the timeout while reading the response body", async () => {
  vi.useFakeTimers({ toFake: ["setTimeout"] });
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async (_url: FetchInput, init?: RequestInit) =>
      new Response(
        new ReadableStream({
          start(controller) {
            init!.signal!.addEventListener("abort", () => controller.error(init!.signal!.reason), {
              once: true,
            });
          },
        }),
      ),
  );
  const outcome = fetchWithTimeout("https://fixture.invalid", {}, 50).then(
    () => "提前返回",
    () => "已超时",
  );
  await settled();
  vi.advanceTimersByTime(50);
  assert.equal(await outcome, "已超时");
});

test("preserves binary and empty responses, status, and headers", async () => {
  vi.spyOn(globalThis, "fetch").mockImplementation(
    async () =>
      new Response(new Uint8Array([0, 255, 128]), {
        status: 201,
        statusText: "Created",
        headers: { "content-type": "application/octet-stream" },
      }),
  );
  const response = await fetchWithTimeout("https://fixture.invalid");
  assert.equal(response.status, 201);
  assert.equal(response.statusText, "Created");
  assert.equal(response.headers.get("content-type"), "application/octet-stream");
  assert.deepEqual(new Uint8Array(await response.arrayBuffer()), new Uint8Array([0, 255, 128]));
  vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response(null, { status: 204 }));
  assert.equal(await (await request("https://fixture.invalid")).text(), "");
});

test("disables redirects and preserves rate-limit status and retry time", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: 1_000_000 });
  vi.spyOn(globalThis, "fetch").mockImplementation(async (_url: FetchInput, init?: RequestInit) => {
    assert.equal(init?.redirect, "error");
    return new Response("limited", { status: 429, headers: { "Retry-After": "30" } });
  });
  await assert.rejects(request("https://fixture.invalid"), (error: unknown) => {
    assert.ok(error instanceof ServiceError);
    assert.equal(error.status, 429);
    assert.equal(error.retryAt, 1_030_000);
    return true;
  });
});

test("network failures do not expose raw transport details", async () => {
  vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("internal request details"));
  await assert.rejects(request("https://fixture.invalid", {}, "en"), {
    message: "Could not reach Domain.Pizza. Try again.",
  });
});
