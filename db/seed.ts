// Seed data for local development and tests: a made-up university with a
// network home and two chapters. No real organisation's content lives in this
// repository. A real deployment starts from its own database snapshot.
// Runs as the database owner, on a fresh database.
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { templatePages } from "../src/lib/templates";
import { insertDefaultSpaces, NETWORK_SPACES } from "../src/lib/spaces";
import { termsOr, translate, type Tr } from "../src/i18n/core";

const here = dirname(fileURLToPath(import.meta.url));
if (!process.env.DATABASE_ADMIN_URL && existsSync(join(here, "..", ".env.local"))) {
  process.loadEnvFile(join(here, "..", ".env.local"));
}

const NETWORK = "示例大学海外校友联网";
const BAY = "示例大学湾区校友会";
const MED = "示例大学医学院湾区校友会";

const ABOUT = `${BAY}成立于2008年，由在旧金山湾区工作和生活的示例大学校友组成，是在美国注册的非营利组织，宗旨是联谊互助，回馈母校。本会也是${NETWORK}的发起方，负责联网平台的日常运营，与各地校友会共建共享。`;

const DONATE = `<p>感谢您对校友会的支持！校友会的活动经费主要来自校友捐助。</p>
<p><strong>捐助方式</strong></p>
<ul>
  <li>Zelle：bay@example.org</li>
  <li>支票：Payable to Example University Alumni Bay Area</li>
</ul>
<p>如需收据或有任何问题，请发邮件至 bay@example.org。</p>`;

/** A page of names and titles, the way an admin's assistant would write it. */
const people = (list: [string, string][]) =>
  `<ul class="people" data-testid="leaders">\n${list.map(([name, title]) => `  <li class="card"><strong>${name}</strong><div class="muted">${title}</div></li>`).join("\n")}\n</ul>`;

/** An alumni network's own words. A new installation starts with neutral ones ("member"). */
export const ALUMNI_TERMS = termsOr({ zh: { member: "校友", chapter: "校友会", community: "校友社区" }, en: { member: "alumnus", members: "alumni" } });

const zh: Tr = (key, args) => translate("zh", ALUMNI_TERMS, key, args);

/** What this made-up alumni network's forum posts are about. */
export const ALUMNI_LABELS = [
  { code: "share", name: { en: "Sharing", zh: "分享" } }, { code: "help", name: { en: "Help wanted", zh: "求助" } },
  { code: "housing", name: { en: "Housing", zh: "租房" } }, { code: "jobs", name: { en: "Jobs & referrals", zh: "求职内推" } },
  { code: "market", name: { en: "For sale", zh: "二手" } }, { code: "partners", name: { en: "Co-founders", zh: "创业合作" } },
];

/** What this made-up alumni network asks of its members. Another kind of organisation would list other fields. */
export const ALUMNI_FIELDS = [
  { id: "year", label: { en: "Year of admission", zh: "入学年份" }, kind: "text", required: true },
  { id: "major", label: { en: "Major", zh: "专业" }, kind: "text", required: true },
  { id: "link", label: { en: "LinkedIn or personal site", zh: "LinkedIn 或个人主页" }, kind: "link", required: false },
  { id: "wechat", label: { en: "WeChat ID", zh: "微信号" }, kind: "text", required: false },
];

export async function seed(adminUrl: string) {
  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  try {
    await sql.begin(async (tx) => {
      const chapter = async (slug: string, name: string, kind: string, template: string, settings: object) =>
        (await tx<{ id: string }[]>`
          insert into chapters (slug, name, kind, template, settings)
          values (${slug}, ${name}, ${kind}, ${template}, ${tx.json(settings as never)}) returning id`)[0].id;

      // This made-up network is a Chinese-language one; the installation's default would be English.
      const global = await chapter("global", NETWORK, "network", "standard", {
        language: "zh",
        terms: ALUMNI_TERMS,
        profileFields: ALUMNI_FIELDS,
        forumLabels: ALUMNI_LABELS,
        tagline: "联谊互助，回馈母校",
        primaryColor: "#1f5a2e",
        accentColor: "#b8503c",
        // 发起并运营, never 主办 or 总会: the other chapters are peers, not branches.
        intro: `${NETWORK}是各地示例大学校友会共用的平台，由${BAY}发起并运营。各地校友会独立自主，运营各自的网站和社区。`,
      });
      const bay = await chapter("bay", BAY, "chapter", "standard", {
        tagline: "联谊互助，回馈母校",
        primaryColor: "#1f5a2e",
        accentColor: "#b8503c",
        contactEmail: "bay@example.org",
        timezone: "America/Los_Angeles",
        footerText: `${BAY}理事会 · ${NETWORK}发起方`,
      });
      const med = await chapter("med", MED, "chapter", "quick", {
        tagline: "医者仁心",
        timezone: "America/Los_Angeles",
        primaryColor: "#7a1f2b",
        accentColor: "#1f5a2e",
      });

      // "localhost" itself shows the first chapter, like a chapter's bare domain in production.
      const hosts: [string, string][] = [["global.localhost", global], ["bay.localhost", bay], ["localhost", bay], ["med.localhost", med]];
      for (const [host, chapter_id] of hosts) await tx`insert into chapter_hosts (host, chapter_id) values (${host}, ${chapter_id})`;

      const person = async (email: string, name: string, year: number, major: string) =>
        (await tx<{ id: string }[]>`
          insert into persons (email, name, fields) values (${email}, ${name}, ${tx.json({ year: String(year), major })}) returning id`)[0].id;
      const admin = await person("admin@example.org", "平台管理员", 2008, "计算机科学");
      const medAdmin = await person("med-admin@example.org", "医学院管理员", 2005, "临床医学");
      await tx`insert into platform_admins (person_id) values (${admin})`;
      await tx`insert into memberships (chapter_id, person_id, role) values (${bay}, ${admin}, 'admin')`;
      await tx`insert into memberships (chapter_id, person_id, role) values (${med}, ${medAdmin}, 'admin')`;

      const page = async (chapter_id: string, slug: string, title: string, nav_order: number, html: string) =>
        tx`insert into pages (chapter_id, slug, title, html, status, show_in_nav, nav_order)
           values (${chapter_id}, ${slug}, ${title}, ${html}, 'published', true, ${nav_order})`;

      await page(bay, "", "简介", 0, `<p>${ABOUT}</p>`);
      await page(bay, "理事会成员", "理事会成员", 1, people([["林一鸣", "会长"], ["周晓雯", "副会长"], ["何志远", "秘书长"], ["吴佳琪", "财务"]]));
      await page(bay, "董事会成员", "董事会成员", 2, people([["陈国栋", "董事长"], ["黄美玲", "董事"], ["赵文博", "董事"]]));
      await page(bay, "捐助校友会", "捐助校友会", 3, `${DONATE}\n<section>\n  <h2>关于${BAY}</h2>\n  <p>${ABOUT}</p>\n</section>`);

      // The second chapter starts from the quick-start template, to be filled in by its own organizer.
      let order = 0;
      for (const p of templatePages({ name: MED, tagline: "医者仁心" }, zh).pages) await page(med, p.slug, p.title, order++, p.html);

      await insertDefaultSpaces(tx, bay, BAY, undefined, zh);
      await insertDefaultSpaces(tx, med, MED, undefined, zh);
      await insertDefaultSpaces(tx, global, NETWORK, NETWORK_SPACES, zh);

      await tx`insert into audit_log (chapter_id, actor_kind, action, target) values
        (${bay}, 'system', 'chapter.seeded', 'bay'), (${med}, 'system', 'chapter.seeded', 'med'), (${global}, 'system', 'chapter.seeded', 'global')`;
    });
  } finally {
    await sql.end();
  }
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const url = process.env.DATABASE_ADMIN_URL;
  if (!url) throw new Error("DATABASE_ADMIN_URL is not set");
  await seed(url);
  console.log("seeded: global, bay, med (示例大学)");
}
