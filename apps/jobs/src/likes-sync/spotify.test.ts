// What is asked of Spotify and what is read from its answers: the token requests the accounts host takes, a rotated refresh token kept, and
// which liked songs there is something to love on Last.fm by.
import assert from "node:assert/strict"
import { test } from "node:test"

import { authorizeUrl, codeRequest, likedUrl, PAGE, parseLikedPage, parseToken, refreshRequest, SCOPE, TOKEN_URL } from "./spotify.ts"

test("a token is asked for with the client's Basic sign-in and a form, for a refresh token or a code", () => {
  const refresh = refreshRequest({ clientId: "id", clientSecret: "secret" }, "r/t")
  assert.equal(refresh.url, TOKEN_URL)
  assert.equal(refresh.method, "POST")
  assert.deepEqual(refresh.headers, { Authorization: `Basic ${btoa("id:secret")}`, "Content-Type": "application/x-www-form-urlencoded" })
  assert.deepEqual(Object.fromEntries(new URLSearchParams(refresh.body)), { grant_type: "refresh_token", refresh_token: "r/t" })
  const code = codeRequest({ clientId: "id", clientSecret: "secret" }, "c", "http://127.0.0.1:8888/callback")
  assert.deepEqual(Object.fromEntries(new URLSearchParams(code.body)), {
    grant_type: "authorization_code",
    code: "c",
    redirect_uri: "http://127.0.0.1:8888/callback",
  })
})

test("the app asks only to read the library, and pages through it Spotify's largest page at a time", () => {
  assert.equal(SCOPE, "user-library-read")
  const url = new URL(authorizeUrl("id", "http://127.0.0.1:8888/callback", "st"))
  assert.equal(url.origin + url.pathname, "https://accounts.spotify.com/authorize")
  assert.deepEqual(Object.fromEntries(url.searchParams), {
    client_id: "id",
    response_type: "code",
    redirect_uri: "http://127.0.0.1:8888/callback",
    scope: SCOPE,
    state: "st",
  })
  assert.equal(PAGE, 50)
  assert.equal(likedUrl(100), "https://api.spotify.com/v1/me/tracks?limit=50&offset=100")
  assert.equal(likedUrl(0, 10), "https://api.spotify.com/v1/me/tracks?limit=10&offset=0")
})

test("a token answer gives the access token, and a new refresh token only where Spotify rotated it", () => {
  assert.deepEqual(parseToken({ access_token: "a", token_type: "Bearer", expires_in: 3600 }), { accessToken: "a", refreshToken: null })
  assert.deepEqual(parseToken({ access_token: "a", refresh_token: "new" }), { accessToken: "a", refreshToken: "new" })
  assert.deepEqual(parseToken({ access_token: "a", refresh_token: "" }), { accessToken: "a", refreshToken: null })
  for (const answer of [{ error: "invalid_grant" }, { access_token: "" }, { access_token: 1 }, null, [], "a"]) assert.equal(parseToken(answer), null)
})

test("a page of liked songs gives each song's time, name and first artist, and whether there is another page", () => {
  const page = parseLikedPage({
    items: [{ added_at: "2026-11-20T10:00:00Z", track: { name: "Take On Me", is_local: false, artists: [{ name: "a-ha" }, { name: "Other" }] } }],
    next: "https://api.spotify.com/v1/me/tracks?offset=50&limit=50",
  })
  assert.deepEqual(page, { items: [{ addedAt: "2026-11-20T10:00:00Z", track: "Take On Me", artist: "a-ha" }], more: true })
  assert.equal(parseLikedPage({ items: [], next: null }).more, false)
  assert.deepEqual(parseLikedPage(null), { items: [], more: false })
})

test("local files, removed songs and songs without a name, an artist or a time are passed over", () => {
  const { items } = parseLikedPage({
    items: [
      { added_at: "2026-11-03T00:00:00Z", track: { name: "Demo", is_local: true, artists: [{ name: "Me" }] } },
      { added_at: "2026-11-02T00:00:00Z", track: null },
      { added_at: "2026-11-02T00:00:00Z", track: { name: "No one", artists: [] } },
      { added_at: "2026-11-02T00:00:00Z", track: { name: "", artists: [{ name: "a-ha" }] } },
      { track: { name: "When", artists: [{ name: "a-ha" }] } },
      "not a song",
      { added_at: "2026-11-01T00:00:00Z", track: { name: "Stay On These Roads", is_local: false, artists: [{ name: "a-ha" }] } },
    ],
  })
  assert.deepEqual(items, [{ addedAt: "2026-11-01T00:00:00Z", track: "Stay On These Roads", artist: "a-ha" }])
})
