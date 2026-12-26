import assert from "node:assert/strict"
import { describe, it } from "node:test"

import { parseSqlDump, upsertSql } from "./import-site.ts"

describe("a D1 SQL export", () => {
  it("reads the site tables, with strings, numbers and NULL, and leaves the rest behind", () => {
    const dump = parseSqlDump(`
      CREATE TABLE cv_person (id INTEGER PRIMARY KEY, navn TEXT);
      INSERT INTO "cv_person" ("id","navn","tittel","arbeidsgiver","sted") VALUES (1,'Ole Jørgen Bakken','Utvikler','Fremtind','Oslo');
      INSERT INTO glossary_term VALUES ('jokul','Jøkul, det''s','https://jokul.fremtind.no'),('aksel','Aksel','https://aksel.nav.no');
      INSERT INTO github_items (id,kind,repo,number,title,state,merged,created_at,closed_at)
        VALUES (1,'pr','navikt/aksel',1798,'Tittel, med komma','closed',1,1739000000,NULL);
      INSERT INTO _cf_KV (key,value) VALUES ('x','y');
      INSERT INTO cv_link (id,navn,url,extra) VALUES (1,'GitHub','https://github.com/lmfaole','gone');
    `)
    assert.deepEqual(dump.skipped, ["_cf_KV", "cv_link.extra"])
    assert.deepEqual(
      dump.rows.map((row) => [row.table, row.values]),
      [
        ["cv_person", [1, "Ole Jørgen Bakken", "Utvikler", "Fremtind", "Oslo"]],
        ["glossary_term", ["jokul", "Jøkul, det's", "https://jokul.fremtind.no"]],
        ["glossary_term", ["aksel", "Aksel", "https://aksel.nav.no"]],
        ["github_items", [1, "pr", "navikt/aksel", 1798, "Tittel, med komma", "closed", 1, 1739000000, null]],
        ["cv_link", [1, "GitHub", "https://github.com/lmfaole"]],
      ],
    )
  })

  it("refuses a row whose values do not match its columns", () => {
    assert.throws(() => parseSqlDump("INSERT INTO cv_link (id,navn) VALUES (1);"), /1 values for 2 columns/u)
  })
})

describe("the upsert", () => {
  it("writes on the primary key and updates the rest, so a re-run changes nothing", () => {
    assert.equal(
      upsertSql("github_days", ["day", "contributions"], 2),
      "INSERT INTO site.github_days (day, contributions) VALUES ($1, $2), ($3, $4) ON CONFLICT (day) DO UPDATE SET contributions = EXCLUDED.contributions",
    )
  })

  it("does nothing on a conflict where the key is all there is", () => {
    assert.match(upsertSql("cv_link", ["id"], 1), /ON CONFLICT \(id\) DO NOTHING$/u)
  })
})
