import assert from "node:assert/strict"
import { test } from "node:test"

import { isFields } from "@lmfaole/worker/json"
import { SECURITY_HEADERS } from "@lmfaole/web/headers"

import { appFiles, refusal, rewriteRefusal, withForsideRewrite, withReadmeRow, withSingleQuotes, workflow } from "./new-app.ts"

test("a name that is not one, or is taken by an app, a page of the front page or a rewrite of the front page, is refused", () => {
  for (const name of ["Notater", "1notater", "-notater", "no_tater", ""]) assert.match(refusal(name) ?? "", /is not a name/, name)
  assert.match(refusal("cv") ?? "", /apps\/cv is there already/)
  assert.match(refusal("kilder") ?? "", /a page of the front page/)
  assert.match(rewriteRefusal("notater", ["/cv", "/notater/:path*"]) ?? "", /taken by the rewrite \/notater\/:path\* in apps\/forside\/vercel\.json/)
  assert.equal(rewriteRefusal("notater", ["/cv", "/cv/:path*"]), null)
  assert.equal(refusal("zz-not-an-app-yet"), null)
})

test("the app's vercel.json is as the conventions say, and nothing of it is Cloudflare's", () => {
  const files = appFiles("notater", "Notater", "Notatene mine")
  const config: unknown = JSON.parse(files["vercel.json"] ?? "")
  assert.ok(isFields(config))
  assert.equal(config["framework"], "astro")
  assert.deepEqual(config["rewrites"], [
    { source: "/notater", destination: "/" },
    { source: "/notater/(.*)", destination: "/$1" },
  ])
  const headers = config["headers"]
  assert.ok(Array.isArray(headers))
  assert.deepEqual(
    headers.map((rule) => (isFields(rule) ? rule["source"] : undefined)),
    ["/notater", "/notater/(.*)"],
  )
  for (const rule of headers) {
    assert.ok(isFields(rule) && Array.isArray(rule["headers"]))
    assert.deepEqual(Object.fromEntries(rule["headers"].flatMap((header) => (isFields(header) ? [[header["key"], header["value"]]] : []))), SECURITY_HEADERS)
  }
  assert.ok(!("wrangler.jsonc" in files) && !("public/_headers" in files))
})

test("the app's manifest names the Vercel adapter and no Cloudflare one", () => {
  const files = appFiles("notater", "Notater", "Notatene mine")
  const manifest: unknown = JSON.parse(files["package.json"] ?? "")
  assert.ok(isFields(manifest) && isFields(manifest["dependencies"]) && isFields(manifest["scripts"]))
  assert.equal(manifest["dependencies"]["@astrojs/vercel"] !== undefined, true)
  assert.ok(!("wrangler" in manifest["dependencies"]) && !("@astrojs/cloudflare" in manifest["dependencies"]))
  assert.equal(manifest["scripts"]["deploy"], "vercel deploy --prod")
  assert.match(files["src/pages/index.astro"] ?? "", /const DESCRIPTION = 'Notatene mine'/)
})

test("the README row goes among the apps, in order", () => {
  const readme = "| Path | What |\n| --- | --- |\n| `packages/x` | x |\n| `apps/cv` | CV |\n| `apps/presentasjoner` | P |\n"
  assert.deepEqual(withReadmeRow(readme, "notater", "N").split("\n").slice(3, 6), [
    "| `apps/cv` | CV |",
    "| `apps/notater` | N (Astro on Vercel) | lmfaole.party/notater |",
    "| `apps/presentasjoner` | P |",
  ])
  assert.equal(withReadmeRow(readme, "aaa", "A").split("\n")[3], "| `apps/aaa` | A (Astro on Vercel) | lmfaole.party/aaa |")
})

test("the app writes single quotes like the others, in order, once", () => {
  const config = `{ "overrides": [{ "files": ["packages/web/**", "apps/cv/**", "apps/medier/**"], "options": { "singleQuote": true } }] }`
  const once = withSingleQuotes(config, "jobb")
  assert.match(once, /"files": \["packages\/web\/\*\*", "apps\/cv\/\*\*", "apps\/jobb\/\*\*", "apps\/medier\/\*\*"\]/u)
  assert.equal(withSingleQuotes(once, "jobb"), once)
})

test("the front page gains a placeholder rewrite for the app, and stays JSON", () => {
  const config = `{\n  "rewrites": [\n    {\n      "source": "/cv",\n      "destination": "https://PLACEHOLDER-cv.vercel.app/cv"\n    }\n  ],\n  "headers": []\n}\n`
  const written: unknown = JSON.parse(withForsideRewrite(config, "notater"))
  assert.ok(isFields(written))
  assert.deepEqual(written["rewrites"], [
    { source: "/cv", destination: "https://PLACEHOLDER-cv.vercel.app/cv" },
    { source: "/notater", destination: "https://PLACEHOLDER-notater.vercel.app/notater" },
    { source: "/notater/:path*", destination: "https://PLACEHOLDER-notater.vercel.app/notater/:path*" },
  ])
})

test("the workflow's paths are a list oxfmt leaves as it is, and it deploys nothing", () => {
  const written = workflow("demo", "Demo")
  assert.match(written, /paths:\n {6}- apps\/demo\/\*\*\n/u)
  assert.ok(written.split("\n").every((line) => line.length <= 160))
  assert.ok(!/wrangler|secrets|deploy/u.test(written.replace("deploying is Vercel's Git integration", "")))
})
