// RetroAchievements' Web API: its times are UTC without saying so, and each call is a `.php` endpoint with the user and key in the address.
// What the answers become is games.test.ts.
import assert from "node:assert/strict"
import { test } from "node:test"

import { fakeFetch } from "@lmfaole/worker/testing"

import { earnedBetween, profile, recentGames, utc } from "./retroachievements.ts"

test("a time as RetroAchievements writes it is read as UTC, wherever the Worker runs", () => {
  assert.equal(utc("2026-11-23 09:46:34"), Date.UTC(2026, 10, 23, 9, 46, 34) / 1000)
  assert.ok(Number.isNaN(utc("")))
})

test("each call is its endpoint with the user, the key and what it asks", async () => {
  const { fetch, calls } = fakeFetch([[() => true, () => []]])
  await recentGames({ user: "o le", key: "k", fetch })
  await profile({ user: "u", key: "k", fetch })
  await earnedBetween({ user: "u", key: "k", fetch }, { from: 100, to: 200 })
  const asked = calls.map((c) => new URL(c.url))
  assert.deepEqual(
    asked.map((u) => u.origin + u.pathname),
    [
      "https://retroachievements.org/API/API_GetUserRecentlyPlayedGames.php",
      "https://retroachievements.org/API/API_GetUserProfile.php",
      "https://retroachievements.org/API/API_GetAchievementsEarnedBetween.php",
    ],
  )
  assert.deepEqual(
    asked.map((u) => Object.fromEntries(u.searchParams)),
    [
      { u: "o le", y: "k", c: "50" },
      { u: "u", y: "k" },
      { u: "u", y: "k", f: "100", t: "200" },
    ],
  )
})

test("an answer that is not 200 is an error naming the endpoint", async () => {
  const { fetch } = fakeFetch([[() => true, () => new Response("Unauthorized", { status: 401 })]])
  await assert.rejects(profile({ user: "u", key: "wrong", fetch }), /RetroAchievements API_GetUserProfile 401/)
})
