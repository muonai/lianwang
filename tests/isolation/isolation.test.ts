// The safety net for a shared database: acting as one chapter, every read and
// write against another chapter's rows must be refused, for every chapter table.
// The table list comes from the live schema, so a new table is covered (or
// fails loudly for lack of a fixture) without anyone remembering to add it.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres from "postgres";
import { migrate } from "../../db/migrate";
import { seed } from "../../db/seed";

const ADMIN_URL = process.env.TEST_DATABASE_ADMIN_URL!;
const APP_URL = process.env.TEST_DATABASE_URL!;

let owner: ReturnType<typeof postgres>;
let app: ReturnType<typeof postgres>;
let bay: string, med: string, person: string, outsider: string;
let tables: string[] = [];

/** A minimal valid row for each chapter table. A new table needs an entry here. */
const FIXTURES: Record<string, (chapterId: string) => Record<string, unknown>> = {
  invitations: (c) => ({ chapter_id: c, token_hash: `t-${c}-${Math.random()}`, max_uses: 1, expires_at: new Date(Date.now() + 86400000) }),
  memberships: (c) => ({ chapter_id: c, person_id: outsider }),
  pages: (c) => ({ chapter_id: c, slug: `p-${Math.random()}`, title: "x" }),
  page_versions: (c) => ({ chapter_id: c, page_id: ids[c].page, title: "x", html: "<p>x</p>" }),
  agent_connections: (c) => ({ chapter_id: c, person_id: person, name: "x", key_hash: `k-${c}-${Math.random()}`, expires_at: new Date(Date.now() + 86400000) }),
  agent_items: (c) => ({ chapter_id: c, person_id: person, kind: "post", payload: "{}" }),
  posts: (c) => ({ chapter_id: c, title: "x" }),
  events: (c) => ({ chapter_id: c, title: "x", starts_at: new Date() }),
  assets: (c) => ({ chapter_id: c, filename: "a.png", content_type: "image/png", size: 1, storage_key: "k" }),
  drafts: (c) => ({ chapter_id: c, kind: "site", output: "{}" }),
  audit_log: (c) => ({ chapter_id: c, actor_kind: "system", action: "x" }),
  spaces: (c) => ({ chapter_id: c, slug: `s-${Math.random()}`, name: "x", kind: "posts" }),
  topics: (c) => ({ chapter_id: c, space_id: ids[c].space, author_id: person, body_md: "x" }),
  replies: (c) => ({ chapter_id: c, topic_id: ids[c].topic, author_id: person, body_md: "x" }),
  event_attendees: (c) => ({ chapter_id: c, event_id: ids[c].event, person_id: outsider }),
};

/** Rows the fixtures above point at: one space, post and event in each chapter. */
const ids: Record<string, { space: string; topic: string; event: string; shared: string; sharedEvent: string; page: string }> = {};

/** Runs fn as the app would for a request to `chapterId` by `personId`, then rolls back. */
async function as<T>(ctx: { chapterId?: string; personId?: string }, fn: (tx: postgres.TransactionSql) => Promise<T>): Promise<T> {
  let out: T;
  await app
    .begin(async (tx) => {
      await tx`select set_config('app.chapter_id', ${ctx.chapterId ?? ""}, true), set_config('app.person_id', ${ctx.personId ?? ""}, true)`;
      out = await fn(tx);
      throw new Error("rollback");
    })
    .catch((e) => {
      if (e.message !== "rollback") throw e;
    });
  return out!;
}

beforeAll(async () => {
  await migrate(ADMIN_URL, { reset: true });
  await seed(ADMIN_URL);
  owner = postgres(ADMIN_URL, { max: 1, onnotice: () => {} });
  app = postgres(APP_URL, { max: 2, onnotice: () => {} });
  [{ id: bay }] = await owner`select id from chapters where slug = 'bay'`;
  [{ id: med }] = await owner`select id from chapters where slug = 'med'`;
  [{ person_id: person }] = await owner`select person_id from memberships where chapter_id = ${bay} limit 1`;
  [{ id: outsider }] = await owner`insert into persons (email, name) values ('outsider@example.org', '外人') returning id`;
  tables = (await owner<{ table_name: string }[]>`
    select table_name from information_schema.columns
    where table_schema = 'public' and column_name = 'chapter_id' and table_name <> 'chapter_hosts' order by 1`).map((r) => r.table_name);
  for (const c of [bay, med]) {
    const [{ id: space }] = await owner`select id from spaces where chapter_id = ${c} and kind = 'posts' limit 1`;
    const [{ id: event }] = await owner`insert into events (chapter_id, title, starts_at) values (${c}, 'x', now()) returning id`;
    const [{ id: topic }] = await owner`insert into topics (chapter_id, space_id, author_id, body_md) values (${c}, ${space}, ${person}, 'x') returning id`;
    // One post and one event shared with every chapter, next to the local ones above.
    const [{ id: shared }] = await owner`insert into topics (chapter_id, space_id, author_id, body_md, audience) values (${c}, ${space}, ${person}, 'shared', 'network') returning id`;
    const [{ id: sharedEvent }] = await owner`insert into events (chapter_id, title, starts_at, visibility) values (${c}, 'shared', now(), 'network') returning id`;
    await owner`update events set visibility = 'members' where id = ${event}`;
    const [{ id: page }] = await owner`select id from pages where chapter_id = ${c} limit 1`;
    ids[c] = { space, topic, event, shared, sharedEvent, page };
  }
  // Make sure both chapters have at least one row in every chapter table.
  for (const t of tables) {
    for (const c of [bay, med]) {
      const [{ n }] = await owner`select count(*)::int as n from ${owner(t)} where chapter_id = ${c}`;
      if (n === 0 && FIXTURES[t] && t !== "memberships") await owner`insert into ${owner(t)} ${owner(FIXTURES[t](c))}`;
    }
  }
}, 60_000);

afterAll(async () => {
  await owner?.end();
  await app?.end();
});

describe("the database role the app uses", () => {
  it("cannot bypass row-level security and owns no tables", async () => {
    const [role] = await owner`select rolsuper, rolbypassrls from pg_roles where rolname = 'app_user'`;
    expect(role).toMatchObject({ rolsuper: false, rolbypassrls: false });
    const owned = await owner`select tablename from pg_tables where schemaname = 'public' and tableowner = 'app_user'`;
    expect(owned).toHaveLength(0);
  });
});

describe("schema", () => {
  it("has chapter tables, each with a test fixture", () => {
    expect(tables.length).toBeGreaterThanOrEqual(12);
    expect(tables.filter((t) => !FIXTURES[t])).toEqual([]);
  });

  it("has row-level security and the isolation policy on every chapter table", async () => {
    for (const t of tables) {
      const [cls] = await owner`select relrowsecurity from pg_class where relname = ${t} and relnamespace = 'public'::regnamespace`;
      expect(cls.relrowsecurity, `${t} must have row level security enabled`).toBe(true);
      const policies = await owner`select policyname, qual, with_check from pg_policies where schemaname = 'public' and tablename = ${t}`;
      const iso = policies.find((p) => p.policyname === "chapter_isolation");
      expect(iso, `${t} must have the chapter_isolation policy`).toBeTruthy();
      expect(iso!.qual).toContain("app_chapter_id()");
      expect(iso!.with_check).toContain("app_chapter_id()");
    }
  });
});

describe("acting as 示例大学湾区校友会 against 示例大学医学院湾区校友会 data", () => {
  it("both chapters really have rows to protect", async () => {
    for (const t of tables) {
      const [{ n }] = await owner`select count(*)::int as n from ${owner(t)} where chapter_id = ${med}`;
      expect(n, `${t} needs a row in the other chapter for this test to mean anything`).toBeGreaterThan(0);
    }
  });

  it("reads none of the other chapter's rows", async () => {
    for (const t of tables) {
      const seen = await as({ chapterId: bay }, (tx) => tx`select count(*)::int as n from ${tx(t)} where chapter_id = ${med}`);
      expect(seen[0].n, `${t}: read across chapters`).toBe(0);
      const [{ n: all }] = await as({ chapterId: bay }, (tx) => tx`select count(*)::int as n from ${tx(t)}`);
      const [{ n: own }] = await owner`select count(*)::int as n from ${owner(t)} where chapter_id = ${bay}`;
      expect(all, `${t}: an unfiltered query must return only this chapter's rows`).toBe(own);
    }
  });

  it("updates none of the other chapter's rows", async () => {
    for (const t of tables) {
      const res = await as({ chapterId: bay }, (tx) => tx`update ${tx(t)} set chapter_id = chapter_id where chapter_id = ${med}`);
      expect(res.count, `${t}: update across chapters`).toBe(0);
    }
  });

  it("deletes none of the other chapter's rows", async () => {
    for (const t of tables) {
      const res = await as({ chapterId: bay }, (tx) => tx`delete from ${tx(t)} where chapter_id = ${med}`);
      expect(res.count, `${t}: delete across chapters`).toBe(0);
    }
  });

  it("cannot insert a row into the other chapter", async () => {
    for (const t of tables) {
      await expect(
        as({ chapterId: bay }, (tx) => tx`insert into ${tx(t)} ${tx(FIXTURES[t](med))}`),
        `${t}: insert across chapters`,
      ).rejects.toThrow(/row-level security/);
    }
  });

  it("cannot move its own row into the other chapter", async () => {
    await expect(
      as({ chapterId: bay }, (tx) => tx`update pages set chapter_id = ${med} where chapter_id = ${bay}`),
    ).rejects.toThrow(/row-level security/);
  });
});

describe("with no chapter stated", () => {
  it("sees nothing in any chapter table", async () => {
    for (const t of tables) {
      const [{ n }] = await as({}, (tx) => tx`select count(*)::int as n from ${tx(t)}`);
      expect(n, `${t}: visible without a chapter`).toBe(0);
    }
  });
});

describe("memberships and the directory", () => {
  it("lets a person read their own memberships in any chapter, and no one else's", async () => {
    const rows = await as({ chapterId: med, personId: person }, (tx) => tx`select chapter_id from memberships where person_id = ${person}`);
    expect(rows.map((r) => r.chapter_id)).toContain(bay);
    const others = await as({ chapterId: med, personId: person }, (tx) => tx`select 1 from memberships where chapter_id = ${bay} and person_id <> ${person}`);
    expect(others).toHaveLength(0);
  });

  it("shows the cross-chapter directory to active members only", async () => {
    const member = await as({ chapterId: bay, personId: person }, (tx) => tx`select * from directory_memberships()`);
    expect(new Set(member.map((r) => r.chapter_id))).toEqual(new Set([bay, med]));
    expect(Object.keys(member[0]).sort()).toEqual(["chapter_id", "joined_at", "person_id"]);
    const stranger = await as({ chapterId: bay, personId: outsider }, (tx) => tx`select * from directory_memberships()`);
    expect(stranger).toHaveLength(0);
    const anonymous = await as({ chapterId: bay }, (tx) => tx`select * from directory_memberships()`);
    expect(anonymous).toHaveLength(0);
    // A platform admin who belongs to no chapter sees the list too, like every other screen, for support.
    await owner`insert into platform_admins (person_id) values (${outsider})`;
    const support = await as({ chapterId: bay, personId: outsider }, (tx) => tx`select * from directory_memberships()`);
    await owner`delete from platform_admins where person_id = ${outsider}`;
    expect(support.length).toBe(member.length);
  });
});

describe("agent connections", () => {
  it("cannot be made, or renewed, to last longer than seven days", async () => {
    const row = (days: number) => ({ chapter_id: bay, person_id: person, name: "x", key_hash: `cap-${days}-${Math.random()}`, expires_at: new Date(Date.now() + days * 86400000) });
    await owner`insert into agent_connections ${owner(row(7))}`;
    await expect(owner`insert into agent_connections ${owner(row(8))}`).rejects.toThrow(/check constraint/);
    await expect(owner`update agent_connections set expires_at = now() + interval '30 days' where chapter_id = ${bay}`).rejects.toThrow(/check constraint/);
  });

  it("and what an agent prepared stays inside its chapter, like everything else", async () => {
    await owner`insert into agent_items (chapter_id, person_id, kind, payload) values (${med}, ${person}, 'post', '{"title": "secret draft"}')`;
    const seen = await as({ chapterId: bay, personId: person }, (tx) => tx`select 1 from agent_items where payload->>'title' = 'secret draft'`);
    expect(seen).toHaveLength(0);
  });
});

describe("the global community's doorways", () => {
  const asBay = <T,>(fn: (tx: postgres.TransactionSql) => Promise<T>) => as({ chapterId: bay, personId: person }, fn);

  it("show a member of one chapter what another chapter shared, and nothing it kept local", async () => {
    const topics = await asBay((tx) => tx`select id, chapter_id, audience from network_topics()`);
    expect(topics.map((t) => t.id)).toEqual(expect.arrayContaining([ids[bay].shared, ids[med].shared]));
    expect(topics.map((t) => t.id)).not.toContain(ids[med].topic);
    expect(topics.every((t) => t.audience === "network")).toBe(true);
    expect(await asBay((tx) => tx`select id from network_topics(${ids[med].topic})`)).toHaveLength(0);

    const events = await asBay((tx) => tx`select id from network_events()`);
    expect(events.map((e) => e.id)).toContain(ids[med].sharedEvent);
    expect(events.map((e) => e.id)).not.toContain(ids[med].event);
  });

  it("leave out the chapters a reader turned off, and never show more because of it", async () => {
    const topics = await asBay((tx) => tx`select id from network_topics(p_hidden => ${[med]}::uuid[])`);
    expect(topics.map((t) => t.id)).toContain(ids[bay].shared);
    expect(topics.map((t) => t.id)).not.toContain(ids[med].shared);
    expect((await asBay((tx) => tx`select id from network_events(p_hidden => ${[med]}::uuid[])`)).map((e) => e.id)).not.toContain(ids[med].sharedEvent);
    // The list only narrows: local content of another chapter stays out whatever is passed.
    expect((await asBay((tx) => tx`select id from network_topics(p_hidden => ${[bay]}::uuid[])`)).map((t) => t.id)).not.toContain(ids[med].topic);
  });

  it("let a post join a group of its own chapter only, and name the group only while it is shared", async () => {
    const group = async (c: string, audience: string) => {
      const [{ id: space }] = await owner`select id from spaces where chapter_id = ${c} and slug = 'groups'`;
      return (await owner`insert into topics (chapter_id, space_id, author_id, title, body_md, audience) values (${c}, ${space}, ${person}, '读书会', 'x', ${audience}) returning id`)[0].id as string;
    };
    const medGroup = await group(med, "network");
    // Another chapter's group, and an ordinary post, are refused by the database.
    await expect(owner`update topics set group_id = ${medGroup} where id = ${ids[bay].shared}`).rejects.toThrow(/not a group of this chapter/);
    await expect(owner`update topics set group_id = ${ids[med].topic} where id = ${ids[med].shared}`).rejects.toThrow(/not a group of this chapter/);

    await owner`update topics set group_id = ${medGroup} where id = ${ids[med].shared}`;
    const named = await asBay((tx) => tx`select id, group_title from network_topics(p_group => ${medGroup})`);
    expect(named.map((t) => [t.id, t.group_title])).toEqual([[ids[med].shared, "读书会"]]);
    // Once the group is kept to its chapter, its name no longer travels with the shared post.
    await owner`update topics set audience = 'chapter' where id = ${medGroup}`;
    const [row] = await asBay((tx) => tx`select group_id, group_title from network_topics(${ids[med].shared})`);
    expect([row.group_id, row.group_title]).toEqual([null, null]);
    expect(await asBay((tx) => tx`select 1 from network_topics(p_group => ${medGroup})`)).toHaveLength(0);
    await owner`delete from topics where id = ${medGroup}`;
  });

  it("find a picture by its id from any chapter's site, and give away nothing but where it is stored", async () => {
    const [{ id }] = await owner`insert into assets (chapter_id, filename, content_type, size, storage_key) values (${med}, 'p.jpg', 'image/jpeg', 1, 'med/p.jpg') returning id`;
    expect(await as({ chapterId: bay }, (tx) => tx`select * from asset_location(${id})`)).toEqual([{ storage_key: "med/p.jpg", content_type: "image/jpeg" }]);
    // The table itself stays closed to other chapters.
    expect(await as({ chapterId: bay }, (tx) => tx`select 1 from assets where id = ${id}`)).toHaveLength(0);
    await owner`delete from assets where id = ${id}`;
  });

  it("show nothing to someone who is not an active member of any chapter", async () => {
    for (const who of [{ chapterId: bay, personId: outsider }, { chapterId: bay }, {}]) {
      expect(await as(who, (tx) => tx`select 1 from network_topics()`)).toHaveLength(0);
      expect(await as(who, (tx) => tx`select 1 from network_events()`)).toHaveLength(0);
      expect(await as(who, (tx) => tx`select 1 from network_replies(${ids[med].shared}, null)`)).toHaveLength(0);
    }
    await expect(as({ chapterId: bay, personId: outsider }, (tx) => tx`select network_reply(${ids[med].shared}, null, 'x')`)).rejects.toThrow(/not a member/);
    await expect(as({ chapterId: bay, personId: outsider }, (tx) => tx`select network_toggle_attend(${ids[med].sharedEvent})`)).rejects.toThrow(/not a member/);
  });

  it("stop showing a removed member anything", async () => {
    const [{ id: gone }] = await owner`insert into persons (email, name) values ('removed@example.org', '已移出') returning id`;
    await owner`insert into memberships (chapter_id, person_id, status) values (${bay}, ${gone}, 'removed')`;
    expect(await as({ chapterId: bay, personId: gone }, (tx) => tx`select 1 from network_topics()`)).toHaveLength(0);
  });

  it("let a member reply to a shared post in another chapter, stored in that chapter", async () => {
    const rows = await asBay(async (tx) => {
      await tx`select network_reply(${ids[med].shared}, null, 'hello from bay')`;
      return tx`select body_md, author_id from network_replies(${ids[med].shared}, null)`;
    });
    expect(rows).toEqual([expect.objectContaining({ body_md: "hello from bay", author_id: person })]);
    // Stored under the home chapter, so the home chapter sees it and the replier's chapter does not own it.
    const stored = await asBay(async (tx) => {
      await tx`select network_reply(${ids[med].shared}, null, 'x')`;
      return tx`select count(*)::int as n from replies where topic_id = ${ids[med].shared}`;
    });
    expect(stored[0].n).toBe(0); // invisible through the table itself from bay's context
  });

  it("refuse a reply or 我会去 on anything kept local", async () => {
    await expect(asBay((tx) => tx`select network_reply(${ids[med].topic}, null, 'x')`)).rejects.toThrow(/not shared/);
    await expect(asBay((tx) => tx`select network_reply(null, ${ids[med].event}, 'x')`)).rejects.toThrow(/not shared/);
    await expect(asBay((tx) => tx`select network_toggle_attend(${ids[med].event})`)).rejects.toThrow(/not shared/);
    const on = await asBay((tx) => tx`select network_toggle_attend(${ids[med].sharedEvent}) as going`);
    expect(on[0].going).toBe(true);
  });

  it("only let a person delete their own reply through the doorway", async () => {
    const [{ id: reply }] = await owner`insert into replies (chapter_id, topic_id, author_id, body_md) values (${med}, ${ids[med].shared}, ${person}, 'mine') returning id`;
    const other = await as({ chapterId: bay, personId: outsider }, (tx) => tx`select network_delete_reply(${reply}) as ok`);
    expect(other[0].ok).toBe(false);
    const mine = await asBay((tx) => tx`select network_delete_reply(${reply}) as ok`);
    expect(mine[0].ok).toBe(true);
  });

  it("never let a post be saved wider than its space allows", async () => {
    const [{ id: local }] = await owner`insert into spaces (chapter_id, slug, name, kind, max_audience) values (${bay}, 'local-only', '内部', 'posts', 'chapter') returning id`;
    await expect(
      asBay((tx) => tx`insert into topics (chapter_id, space_id, author_id, body_md, audience) values (${bay}, ${local}, ${person}, 'x', 'network')`),
    ).rejects.toThrow(/more widely than its space allows/);
    await expect(asBay((tx) => tx`update topics set space_id = ${local} where id = ${ids[bay].shared}`)).rejects.toThrow(/more widely/);
    await owner`delete from spaces where id = ${local}`;
  });

  it("reveal to a signed-out visitor only the title of something shared with every chapter", async () => {
    await owner`update topics set title = '野餐' where id = ${ids[med].shared}`;
    await owner`update topics set title = '内部讨论' where id = ${ids[med].topic}`;
    const anon = <T,>(fn: (tx: postgres.TransactionSql) => Promise<T>) => as({ chapterId: bay }, fn);
    expect(await anon((tx) => tx`select * from shared_teaser(${ids[med].shared}, null)`)).toEqual([expect.objectContaining({ title: "野餐" })]);
    expect(Object.keys((await anon((tx) => tx`select * from shared_teaser(${ids[med].shared}, null)`))[0]).sort()).toEqual(["chapter_name", "title"]);
    expect(await anon((tx) => tx`select * from shared_teaser(${ids[med].topic}, null)`)).toHaveLength(0);
    expect(await anon((tx) => tx`select * from shared_teaser(null, ${ids[med].event})`)).toHaveLength(0);
    expect(await anon((tx) => tx`select * from shared_teaser(null, ${ids[med].sharedEvent})`)).toHaveLength(1);
  });

  it("let a member forward a shared post into their own chapter, as a local post", async () => {
    const row = await asBay(async (tx) => {
      const [{ id }] = await tx`select network_forward(${ids[med].shared}, null, ${bay}, '附近的活动') as id`;
      const [again] = await tx`select network_forward(${ids[med].shared}, null, ${bay}, 'again') as id`;
      const [t] = await tx`select chapter_id, audience, source_topic_id, body_md from topics where id = ${id}`;
      const inGlobal = await tx`select 1 from network_topics(${id})`;
      return { ...t, same: again.id === id, inGlobal: inGlobal.length };
    });
    expect(row).toMatchObject({ chapter_id: bay, audience: "chapter", source_topic_id: ids[med].shared, body_md: "附近的活动", same: true, inGlobal: 0 });
    const event = await asBay(async (tx) => {
      const [{ id }] = await tx`select network_forward(null, ${ids[med].sharedEvent}, ${bay}, '') as id`;
      return (await tx`select source_event_id from topics where id = ${id}`)[0];
    });
    expect(event.source_event_id).toBe(ids[med].sharedEvent);
  });

  it("refuse to forward local content, into a chapter the person is not in, or back into its own chapter", async () => {
    await expect(asBay((tx) => tx`select network_forward(${ids[med].topic}, null, ${bay}, '')`)).rejects.toThrow(/not shared/);
    await expect(asBay((tx) => tx`select network_forward(null, ${ids[med].event}, ${bay}, '')`)).rejects.toThrow(/not shared/);
    await expect(asBay((tx) => tx`select network_forward(${ids[bay].shared}, null, ${med}, '')`)).rejects.toThrow(/not a member of that chapter/);
    await expect(asBay((tx) => tx`select network_forward(${ids[bay].shared}, null, ${bay}, '')`)).rejects.toThrow(/already in this chapter/);
    await expect(as({ chapterId: bay, personId: outsider }, (tx) => tx`select network_forward(${ids[med].shared}, null, ${bay}, '')`)).rejects.toThrow(/not a member/);
  });

  it("let only a platform admin take a post out of the global community, and log it", async () => {
    const [{ person_id: medOwner }] = await owner`select person_id from memberships where chapter_id = ${med} limit 1`;
    await expect(as({ chapterId: med, personId: medOwner }, (tx) => tx`select network_narrow_topic(${ids[bay].shared})`)).rejects.toThrow(/platform admins only/);
    // `person` is the seeded platform admin.
    const result = await asBay(async (tx) => {
      const [{ ok }] = await tx`select network_narrow_topic(${ids[med].shared}) as ok`;
      const still = await tx`select 1 from network_topics(${ids[med].shared})`;
      return { ok, still: still.length };
    });
    expect(result).toEqual({ ok: true, still: 0 });
  });
});
