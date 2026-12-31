import { zipSync } from "fflate";
import { expect, test } from "vitest";
import { product } from "@config";
import { settled } from "@/product/papers";
import { db } from "@/server/db";
import { Browser, password, pdf, signUp, upload } from "./helpers";

test("a change from another site is refused", async () => {
  const p = await signUp();
  for (const origin of ["https://evil.example.com", null, "null"]) {
    p.origin = origin;
    expect((await p.call("PATCH", "/api/place", { contact: "x" })).status).toBe(403);
  }
  p.origin = "https://evil.example.com";
  expect((await p.post("/api/auth/organization/delete", { organizationId: p.ws })).status).toBe(403);
});

test("password guessing stops, even from many addresses", async () => {
  const p = await signUp();
  const codes: number[] = [];
  for (let i = 0; i < 22; i++) codes.push((await new Browser().post("/api/auth/sign-in/email", { email: p.email, password: `guess number ${i}` })).status);
  expect(codes[0]).toBe(401);
  expect(codes.at(-1)).toBe(429);
  const one = new Browser();
  const same: number[] = [];
  for (let i = 0; i < 12; i++) same.push((await one.post("/api/auth/sign-in/email", { email: `n${i}@example.com`, password })).status);
  expect(same.at(-1)).toBe(429);
});

test("files are judged by their bytes, not their names", async () => {
  const p = await signUp();
  const status = async (name: string, data: BlobPart) => (await p.post("/api/papers", upload(name, data))).status;
  expect(await status("ok.pdf", pdf)).toBe(200);
  expect(await status("PDF without its ending", pdf)).toBe(200);
  expect(await status("list.pdf", "a,b\n1,2\n")).toBe(415);
  expect(await status("page.pdf", "<!doctype html><script>alert(1)</script>")).toBe(415);
  expect(await status("logo.pdf", '<svg xmlns="http://www.w3.org/2000/svg"/>')).toBe(415);
  expect(await status("tool.pdf", new Uint8Array([0x7f, 0x45, 0x4c, 0x46, 2, 1, 1, 0]))).toBe(415);
  expect(await status("photo.zip", zipSync({ "a.jpg": new Uint8Array(9) }))).toBe(400);
  expect(await status("broken.zip", "PK nothing")).toBe(400);
  expect(await status("empty.pdf", "")).toBe(400);
  expect(await status("big.pdf", `%PDF-1.4${"a".repeat(product.uploads.maxMb * 1e6 + 200_000)}`)).toBe(413);
  expect((await p.post("/api/papers", new FormData())).status).toBe(400);
  await settled();
});

test("a downloaded file can't run in our site, and an odd name does no harm", async () => {
  const p = await signUp();
  const { papers } = await p.ok("POST", "/api/papers", upload("../../\u00e9'\"x.pdf", pdf)); await settled();
  const res = await p.get(`/api/papers/${papers[0].id}/pdf?original`);
  expect(await res.text()).toBe(pdf);
  expect(res.headers.get("content-disposition")).toMatch(/^attachment; filename\*=UTF-8''[\w.%-]+$/);
  expect(res.headers.get("content-security-policy")).toContain("sandbox");
  expect(res.headers.get("x-content-type-options")).toBe("nosniff");
});

test("bad input gets a clear answer", async () => {
  const p = await signUp();
  const res = await p.call("PATCH", "/api/place", { contact: "x".repeat(300) });
  expect([res.status, (await res.json()).error]).toEqual([400, expect.stringContaining("contact")]);
  await p.ok("PATCH", "/api/place", { contact: "x'); drop table place; --" });
  expect(db().prepare("select contact from place").all()).toEqual([{ contact: "x'); drop table place; --" }]);
});
