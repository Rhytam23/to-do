import { describe, expect, it } from "vitest";
import { readJson } from "@/lib/api";

function post(body: string, contentType?: string): Request {
  const headers: Record<string, string> = contentType ? { "content-type": contentType } : {};
  return new Request("http://localhost/api/test", { method: "POST", headers, body });
}

describe("readJson (issue #89)", () => {
  it("parses a body sent as application/json", async () => {
    await expect(readJson(post('{"a":1}', "application/json"))).resolves.toEqual({ a: 1 });
  });

  it("accepts a charset parameter on the JSON content type", async () => {
    await expect(readJson(post('{"a":1}', "application/json; charset=utf-8"))).resolves.toEqual({ a: 1 });
  });

  it("rejects a body with no Content-Type", async () => {
    await expect(readJson(post('{"a":1}'))).rejects.toMatchObject({ status: 400 });
  });

  it("rejects a form body even when its contents look like JSON", async () => {
    await expect(readJson(post('{"a":1}', "application/x-www-form-urlencoded"))).rejects.toMatchObject({ status: 400 });
  });

  it("rejects malformed JSON sent with the JSON content type", async () => {
    await expect(readJson(post("{not json", "application/json"))).rejects.toMatchObject({ status: 400 });
  });
});
