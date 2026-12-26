// The Letterboxd diary: reading the RSS feed (entities, CDATA, the review without its poster, what is no diary entry) and keeping it in the real
// `watching` migrations, where an entry is written again only when the feed changed it.
import assert from "node:assert/strict"
import { test } from "node:test"

import { parseFeed, syncLetterboxd } from "./letterboxd.ts"
import { database } from "./testing.ts"

const count = (sqlite: ReturnType<typeof database>["sqlite"], table: string) => sqlite.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()?.n

const feed = (stars: string, review: string) => `<rss><channel>
<item> <title>Small Talk, 2026 - ★½</title> <link>https://letterboxd.com/lmfaole/film/small-talk-2026-2/</link> <guid isPermaLink="false">letterboxd-review-1596459972</guid> <pubDate>Sun, 22 Nov 2026 07:21:45 +1300</pubDate> <letterboxd:watchedDate>2026-11-21</letterboxd:watchedDate> <letterboxd:rewatch>No</letterboxd:rewatch> <letterboxd:filmTitle>Small Talk &amp; Co</letterboxd:filmTitle> <letterboxd:filmYear>2026</letterboxd:filmYear> <letterboxd:memberRating>${stars}</letterboxd:memberRating> <letterboxd:memberLike>Yes</letterboxd:memberLike> <tmdb:movieId>1751226</tmdb:movieId> <description><![CDATA[ <p><img src="https://a.ltrbxd.com/p.jpg"/></p> <p>${review}</p> ]]></description> </item>
<item> <title>Heat, 1995</title> <link>https://letterboxd.com/lmfaole/film/heat-1995/</link> <guid isPermaLink="false">letterboxd-watch-1</guid> <pubDate>Fri, 13 Nov 2026 08:02:36 +1300</pubDate> <letterboxd:watchedDate>2026-11-12</letterboxd:watchedDate> <letterboxd:rewatch>Yes</letterboxd:rewatch> <letterboxd:filmTitle>Heat</letterboxd:filmTitle> <letterboxd:filmYear>1995</letterboxd:filmYear> <tmdb:movieId>949</tmdb:movieId> <description><![CDATA[ <p><img src="https://a.ltrbxd.com/h.jpg"/></p> <p>Watched on Thursday November 12, 2026.</p> ]]></description> </item>
<item> <title>A list</title> <link>https://letterboxd.com/lmfaole/list/x/</link> <guid isPermaLink="false">letterboxd-list-9</guid> <description><![CDATA[ <p>films</p> ]]></description> </item>
</channel></rss>`

test("Letterboxd: diary entries are kept by id, a list is left out, and a changed rating or review replaces the stored", async () => {
  const { db, sqlite } = database("watching")
  const fetch = (xml: string) => async () => new Response(xml)
  await syncLetterboxd(db, { user: "u", fetch: fetch(feed("1.5", "Too real")) })
  const rows = () =>
    sqlite
      .prepare("SELECT id, title, rating, rewatch, liked, tmdb_id, review, poster FROM letterboxd ORDER BY watched_on DESC")
      .all()
      .map((r) => ({ ...r }))
  assert.deepEqual(rows(), [
    {
      id: "letterboxd-review-1596459972",
      title: "Small Talk & Co",
      rating: 1.5,
      rewatch: 0,
      liked: 1,
      tmdb_id: 1751226,
      review: "Too real",
      poster: "https://a.ltrbxd.com/p.jpg",
    },
    { id: "letterboxd-watch-1", title: "Heat", rating: null, rewatch: 1, liked: 0, tmdb_id: 949, review: null, poster: "https://a.ltrbxd.com/h.jpg" },
  ])
  await syncLetterboxd(db, { user: "u", fetch: fetch(feed("2.0", "Better the second time")) })
  assert.equal(count(sqlite, "letterboxd"), 2)
  assert.deepEqual(rows()[0], { ...rows()[0], rating: 2, review: "Better the second time" })
  assert.equal(parseFeed(feed("1.5", "x"))[0]?.publishedAt, Date.parse("2026-11-21T18:21:45Z") / 1000)
})

const item = (fields: string) =>
  `<rss><channel><item><guid>letterboxd-watch-2</guid><letterboxd:watchedDate>2026-11-01</letterboxd:watchedDate>${fields}</item></channel></rss>`

test("titles and reviews are read with their entities, paragraphs and line breaks, and without a spoiler note", () => {
  const [entry] = parseFeed(
    item(
      '<letterboxd:filmTitle>Amélie&#8217;s &#x2018;Fabuleux&#x2019; &copy; Destin</letterboxd:filmTitle><description><![CDATA[<p><img src="https://a.ltrbxd.com/a.jpg"/></p><p>One<br/>two</p><p>&quot;Three&quot; &amp; four</p>]]></description>',
    ),
  )
  // An entity it does not know is left as it is rather than lost.
  assert.equal(entry?.title, "Amélie’s ‘Fabuleux’ &copy; Destin")
  assert.equal(entry?.review, 'One\ntwo\n\n"Three" & four')
  assert.equal(entry?.kind, "watch")
  const [spoiler] = parseFeed(
    item("<letterboxd:filmTitle>X</letterboxd:filmTitle><description><![CDATA[<p>This review may contain spoilers.</p>]]></description>"),
  )
  assert.equal(spoiler?.review, null)
})

test("an entry without a rating, a year, a film id, a poster or a date has none of them, not zero", () => {
  const [entry] = parseFeed(item("<letterboxd:filmTitle>X</letterboxd:filmTitle><letterboxd:memberRating></letterboxd:memberRating>"))
  assert.deepEqual(
    {
      year: entry?.year,
      rating: entry?.rating,
      tmdbId: entry?.tmdbId,
      poster: entry?.poster,
      review: entry?.review,
      publishedAt: entry?.publishedAt,
      link: entry?.link,
    },
    { year: null, rating: null, tmdbId: null, poster: null, review: null, publishedAt: 0, link: "" },
  )
  // Without a title, a guid or a watched day it is not a diary entry.
  assert.deepEqual(parseFeed(item("")), [])
})

test("the feed is the user's, asked with the Worker's name; a failed answer fails the run, an empty feed writes nothing", async () => {
  const { db, sqlite } = database("watching")
  const asked: { url: string; init: RequestInit | undefined }[] = []
  const answer = (response: Response) => async (url: string, init?: RequestInit) => {
    asked.push({ url, init })
    return response
  }
  await assert.rejects(syncLetterboxd(db, { user: "o le", fetch: answer(new Response("", { status: 404 })) }), /letterboxd: 404/)
  assert.equal(asked[0]?.url, "https://letterboxd.com/o%20le/rss/")
  assert.match(new Headers(asked[0]?.init?.headers).get("User-Agent") ?? "", /^activity\//)
  const logs: string[] = []
  await syncLetterboxd(db, {
    user: "u",
    fetch: answer(new Response("<rss><channel></channel></rss>")),
    log: (m) => {
      logs.push(m)
    },
  })
  assert.deepEqual(logs, ["letterboxd: no diary entries in the feed"])
  assert.equal(count(sqlite, "letterboxd"), 0)
})

test("an entry the feed shows unchanged is not written again", async () => {
  const { db, sqlite } = database("watching")
  sqlite.exec("CREATE TABLE updates (n INTEGER); CREATE TRIGGER counted AFTER UPDATE ON letterboxd BEGIN INSERT INTO updates VALUES (1); END")
  const fetch = async () => new Response(feed("1.5", "Too real"))
  for (let run = 0; run < 2; run++) await syncLetterboxd(db, { user: "u", fetch })
  assert.equal(count(sqlite, "updates"), 0)
})
