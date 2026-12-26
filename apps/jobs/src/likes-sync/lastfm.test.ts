// What is sent to Last.fm is pinned here: a signature that is off by one parameter is «invalid method signature» on every love, and the error codes
// decide whether a run stops or passes a song over.
import assert from "node:assert/strict"
import { test } from "node:test"

import { API_URL, authUrl, errorCode, loveBody, sign, signedBody, STOPPING } from "./lastfm.ts"

test("Last.fm's signature leaves out format, sorts by name, and is UTF-8 MD5 with the secret last", () => {
  // md5("api_keykeyartistÆtrackxsecret")
  assert.equal(sign({ track: "x", api_key: "key", format: "json", artist: "Æ" }, "secret"), "b189764f47798fdf9681dfa255e6d121")
  assert.equal(sign({ a: "1", callback: "f" }, "s"), sign({ a: "1" }, "s"))
})

test("a love is a signed form of the track, the artist, the key and the session, answered in JSON", () => {
  const body = new URLSearchParams(loveBody({ artist: "a-ha", track: "Take On Me" }, { apiKey: "key", secret: "secret", sessionKey: "sk" }))
  assert.deepEqual(Object.fromEntries(body), {
    method: "track.love",
    artist: "a-ha",
    track: "Take On Me",
    api_key: "key",
    sk: "sk",
    // md5("api_keykeyartista-hamethodtrack.lovesksktrackTake On Mesecret")
    api_sig: "1ea2728d2089bbc0aa02d9e150600b4f",
    format: "json",
  })
  // The signature is of what is sent, without format.
  assert.equal(new URLSearchParams(signedBody({ b: "2" }, "s")).get("api_sig"), sign({ b: "2" }, "s"))
})

test("the addresses: the API, and the page where the owner allows the app once", () => {
  assert.equal(API_URL, "https://ws.audioscrobbler.com/2.0/")
  assert.equal(authUrl("key", "t&k"), "https://www.last.fm/api/auth/?api_key=key&token=t%26k")
})

test("an error code is a number in `error`; anything else is none", () => {
  assert.equal(errorCode({ error: 29, message: "Rate limit exceeded" }), 29)
  for (const answer of [{}, { error: "29" }, null, "error", [29], { lovedtrack: {} }]) assert.equal(errorCode(answer), null, JSON.stringify(answer))
})

test("the rate limit, a bad session and Last.fm being down stop the run; a track it does not know does not", () => {
  for (const code of [9, 11, 16, 29]) assert.ok(STOPPING.has(code), String(code))
  // 6: «Track not found», 7: «Invalid resource specified»: that song is passed over and the run goes on.
  for (const code of [6, 7]) assert.ok(!STOPPING.has(code), String(code))
})
