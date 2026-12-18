// A demo to show people: the made-up university with three chapters (two in Chinese,
// one in English, and the network home in English), about
// twenty made-up members, and posts, groups, events, replies and photos that
// exercise every part of the product. It lives in its own database
// (alumni_demo), so development and test data are left alone.
//
//   npm run demo      rebuild the demo database, then serve it on port 3200
//
// Everything here is fictional. Photos are fetched when the demo is built, from
// picsum.photos (and one animated picture from Wikimedia Commons), so no picture
// is part of the repository; without a network the demo simply has no pictures.
import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { migrate } from "../db/migrate";
import { seed } from "../db/seed";
import { templatePages } from "../src/lib/templates";
import { insertDefaultSpaces } from "../src/lib/spaces";
import { createInvitation } from "../src/lib/invitations";
import { DEFAULT_TERMS, translate, type Tr } from "../src/i18n/core";

const here = dirname(fileURLToPath(import.meta.url));
// The demo needs no settings file: it uses .env.local when there is one, else the local defaults.
if (!process.env.DATABASE_ADMIN_URL) {
  const own = join(here, "..", ".env.local");
  process.loadEnvFile(existsSync(own) ? own : join(here, "..", ".env.example"));
}
const PORT = 3200;
// Two of the sites run in English, to show that each site chooses its own language:
// the network home and the New York chapter. What their admins wrote is in English too.
const NETWORK_EN = "Example University Alumni Network";
const NYC = "Example University Alumni of New York";
const en: Tr = (key, args) => translate("en", DEFAULT_TERMS, key, args);

type P = { email: string; name: string; year: number; major: string; tags: string[]; intro: string; link?: string; wechat?: string; in: [string, "member" | "admin"][] };
const PEOPLE: P[] = [
  { email: "lin@example.org", name: "林一鸣", year: 2003, major: "电子工程", tags: ["湾区", "芯片", "会长"], intro: "在圣何塞做芯片设计，本届湾区校友会会长。周末常带娃爬山。", link: "https://www.linkedin.com/in/example-lin", wechat: "lin_yiming", in: [["bay", "admin"]] },
  { email: "zhou@example.org", name: "周晓雯", year: 2009, major: "金融学", tags: ["湾区", "创业", "FinTech"], intro: "连续创业者，现在做跨境支付。愿意和想创业的校友聊聊。", link: "https://www.linkedin.com/in/example-zhou", in: [["bay", "admin"]] },
  { email: "he@example.org", name: "何志远", year: 2011, major: "计算机科学", tags: ["湾区", "工程师", "AI"], intro: "机器学习工程师，AI 学习小组发起人。", wechat: "hezhiyuan_ai", in: [["bay", "member"]] },
  { email: "wang@example.org", name: "王佳莹", year: 2014, major: "环境科学", tags: ["湾区", "户外", "摄影"], intro: "喜欢徒步和拍照，周末爬山小组的组织者，欢迎一起。", wechat: "jiaying_hikes", in: [["bay", "member"]] },
  { email: "chen@example.org", name: "陈思远", year: 2019, major: "数据科学", tags: ["湾区", "新毕业", "求职"], intro: "刚硕士毕业搬到 Sunnyvale，正在找数据方向的工作。", link: "https://www.linkedin.com/in/example-chen", in: [["bay", "member"]] },
  { email: "li@example.org", name: "李浩然", year: 2007, major: "法学", tags: ["湾区", "律师", "移民"], intro: "执业律师，主要做公司法和移民。可以回答一般性的问题。", in: [["bay", "member"]] },
  { email: "zhang@example.org", name: "张雨桐", year: 2016, major: "工业设计", tags: ["湾区", "设计师"], intro: "产品设计师，在旧金山。", in: [["bay", "member"]] },
  { email: "liu@example.org", name: "刘子轩", year: 2001, major: "数学", tags: ["湾区", "量化", "亲子"], intro: "两个孩子的爸爸，周末基本都在各种兴趣班之间接送。", in: [["bay", "member"]] },
  { email: "huang@example.org", name: "黄美玲", year: 1998, major: "临床医学", tags: ["医生", "心内科"], intro: "心内科医生，在斯坦福医院工作。", in: [["med", "admin"]] },
  { email: "guo@example.org", name: "郭芳", year: 2010, major: "药学", tags: ["生物医药", "湾区"], intro: "在南湾一家生物科技公司做药物研发。同时参加医学院和湾区两个校友会。", link: "https://www.linkedin.com/in/example-guo", wechat: "guofang_bio", in: [["med", "member"], ["bay", "member"]] },
  { email: "han@example.org", name: "韩露", year: 2015, major: "护理学", tags: ["护理", "公共卫生"], intro: "注册护士，正在读公共卫生硕士。", in: [["med", "member"]] },
  { email: "zhao@example.org", name: "赵文博", year: 2006, major: "口腔医学", tags: ["牙医", "诊所"], intro: "在 Fremont 开了一家牙科诊所。", in: [["med", "member"]] },
  { email: "sun@example.org", name: "孙悦", year: 2018, major: "基础医学", tags: ["博士后", "免疫"], intro: "UCSF 博士后，研究肿瘤免疫。", in: [["med", "member"]] },
  { email: "tang@example.org", name: "唐培钊", year: 2008, major: "经济学", tags: ["纽约", "投行", "创业"], intro: "在纽约做了十年投行，正在筹备自己的公司，想找技术合伙人。", link: "https://www.linkedin.com/in/example-tang", wechat: "tang_pz", in: [["nyc", "admin"]] },
  { email: "xu@example.org", name: "许静怡", year: 2013, major: "新闻学", tags: ["纽约", "媒体"], intro: "记者，住在布鲁克林。", in: [["nyc", "member"]] },
  { email: "ma@example.org", name: "马天宇", year: 2017, major: "建筑学", tags: ["纽约", "建筑师"], intro: "建筑师，周末喜欢逛博物馆。", in: [["nyc", "member"]] },
  { email: "gao@example.org", name: "高晨曦", year: 2020, major: "统计学", tags: ["纽约", "留学生"], intro: "哥大在读，明年毕业。", in: [["nyc", "member"]] },
  { email: "luo@example.org", name: "罗嘉怡", year: 2012, major: "市场营销", tags: ["纽约", "品牌"], intro: "做消费品牌营销，刚从湾区搬到纽约。", in: [["nyc", "member"], ["bay", "member"]] },
];

async function build(adminUrl: string) {
  await migrate(adminUrl, { reset: true });
  await seed(adminUrl);
  const sql = postgres(adminUrl, { max: 1, onnotice: () => {} });
  let inviteLink = "";
  try {
    await sql.begin(async (tx) => {
      const chapters: Record<string, string> = Object.fromEntries((await tx<{ slug: string; id: string }[]>`select slug, id from chapters`).map((c) => [c.slug, c.id]));

      // ---- languages: the network home in English, the two seeded chapters explicitly in Chinese
      await tx`update chapters set name = ${NETWORK_EN}, settings = settings || ${tx.json({
        language: "en", tagline: "Connect, support each other, give back",
        intro: `${NETWORK_EN} is a shared home for Example University alumni chapters around the world. Each chapter is independent and runs its own site and community.`,
      })} where id = ${chapters.global}`;
      await tx`update chapters set settings = settings || ${tx.json({ language: "zh" })} where id in (${chapters.bay}, ${chapters.med})`;

      // ---- the third chapter: in English, in another time zone
      const [{ id: nyc }] = await tx<{ id: string }[]>`
        insert into chapters (slug, name, kind, template, settings)
        values ('nyc', ${NYC}, 'chapter', 'standard', ${tx.json({ language: "en", tagline: "Together in New York", primaryColor: "#1d3f6e", accentColor: "#b8503c", timezone: "America/New_York", contactEmail: "nyc@example.org", footerText: `${NYC} · founded 2015` })})
        returning id`;
      chapters.nyc = nyc;
      await tx`insert into chapter_hosts (host, chapter_id) values ('nyc.localhost', ${nyc})`;
      let order = 0;
      const about = `${NYC} was founded in 2015. Our members live in New York, New Jersey and Connecticut. We meet for dinner every month, and newcomers are always welcome.`;
      for (const p of templatePages("standard", { name: NYC, tagline: "Together in New York", about }, en).pages) {
        await tx`insert into pages (chapter_id, slug, title, html, status, show_in_nav, nav_order)
                 values (${nyc}, ${p.slug}, ${p.title}, ${p.html}, 'published', ${p.show_in_nav}, ${order++})`;
      }
      await insertDefaultSpaces(tx, nyc, NYC, undefined, en);

      // ---- people
      const who: Record<string, string> = {};
      const [admin] = await tx<{ id: string }[]>`select id from persons where email = 'admin@example.org'`;
      const [medAdmin] = await tx<{ id: string }[]>`select id from persons where email = 'med-admin@example.org'`;
      who.admin = admin.id;
      who.medAdmin = medAdmin.id;
      for (const [i, p] of PEOPLE.entries()) {
        const key = p.email.split("@")[0];
        const [{ id }] = await tx<{ id: string }[]>`
          insert into persons (email, name, fields, tags, intro_md, created_at)
          values (${p.email}, ${p.name}, ${tx.json({ year: String(p.year), major: p.major, ...(p.link ? { link: p.link } : {}), ...(p.wechat ? { wechat: p.wechat } : {}) })}, ${p.tags}, ${p.intro}, now() - ${`${40 - i} days`}::interval)
          returning id`;
        who[key] = id;
        for (const [slug, role] of p.in) {
          await tx`insert into memberships (chapter_id, person_id, role, invited_by, joined_at)
                   values (${chapters[slug]}, ${id}, ${role}, ${slug === "bay" ? who.admin : slug === "med" ? who.medAdmin : who.tang ?? null}, now() - ${`${38 - i} days`}::interval)`;
        }
      }
      // One application waiting for the 湾区 admins: 孙悦 is a member of 医学院 and asks to join 湾区.
      await tx`insert into memberships (chapter_id, person_id, status) values (${chapters.bay}, ${who.sun}, 'pending')`;

      // ---- photos
      const remote = async (chapter: string, filename: string, type: string, url: string): Promise<string | null> => {
        try {
          const res = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { "User-Agent": "lianwang-demo" } });
          if (!res.ok) return null;
          const body = new Uint8Array(await res.arrayBuffer());
          const id = randomUUID();
          const ext = filename.split(".").pop();
          const key = `${chapters[chapter]}/${id}.${ext}`;
          const file = join(here, "..", ".data", "uploads", key);
          await mkdir(dirname(file), { recursive: true });
          await writeFile(file, body);
          await tx`insert into assets (id, chapter_id, filename, content_type, size, storage_key) values (${id}, ${chapters[chapter]}, ${filename}, ${type}, ${body.length}, ${key})`;
          return `/files/${id}.${ext}`;
        } catch {
          return null;
        }
      };
      // Fixed pictures, chosen to suit the posts they illustrate.
      const photo = (chapter: string, id: number, w = 1200, h = 800) => remote(chapter, `photo-${id}.jpg`, "image/jpeg", `https://picsum.photos/id/${id}/${w}/${h}.jpg`);
      const photos = async (chapter: string, ...ids: number[]) => (await Promise.all(ids.map((n) => photo(chapter, n)))).filter((u): u is string => u !== null);

      // ---- posts
      const spaceOf = async (chapter: string, slug: string) =>
        (await tx<{ id: string }[]>`select id from spaces where chapter_id = ${chapters[chapter]} and slug = ${slug}`)[0].id;
      type T = { title?: string; body: string; hoursAgo: number; audience?: "network" | "chapter"; label?: string; images?: string[]; pinned?: boolean; resolved?: boolean; group?: string; sourceEvent?: string; sourceTopic?: string; replies?: [string, string][] };
      const post = async (chapter: string, space: string, author: string, t: T): Promise<string> => {
        const [{ id }] = await tx<{ id: string }[]>`
          insert into topics (chapter_id, space_id, author_id, title, body_md, images, audience, label, pinned, resolved_at, group_id, source_event_id, source_topic_id, created_at, updated_at, last_activity_at)
          values (${chapters[chapter]}, ${await spaceOf(chapter, space)}, ${who[author]}, ${t.title ?? ""}, ${t.body}, ${tx.json((t.images ?? []) as never)},
                  ${t.audience ?? "network"}, ${t.label ?? null}, ${t.pinned ?? false}, case when ${t.resolved ?? false} then now() end, ${t.group ?? null}, ${t.sourceEvent ?? null}, ${t.sourceTopic ?? null},
                  now() - ${`${t.hoursAgo} hours`}::interval, now() - ${`${t.hoursAgo} hours`}::interval, now() - ${`${t.hoursAgo} hours`}::interval)
          returning id`;
        const n = t.replies?.length ?? 0;
        for (const [i, [by, body]] of (t.replies ?? []).entries()) {
          // Replies are spread between the post and now. A reply can come from any chapter; it is stored with the post.
          const at = Math.max(0.2, t.hoursAgo * (1 - (i + 1) / (n + 1)));
          await tx`insert into replies (chapter_id, topic_id, author_id, body_md, created_at) values (${chapters[chapter]}, ${id}, ${who[by]}, ${body}, now() - ${`${at} hours`}::interval)`;
          await tx`update topics set last_activity_at = now() - ${`${at} hours`}::interval where id = ${id}`;
        }
        return id;
      };

      // 湾区: welcome page, greetings, a forum that uses every label, a local-only space
      await tx`update spaces set body_md = ${`欢迎来到示例大学湾区校友会的校友社区！\n\n这里只对本会校友开放。**新来的校友请先到「打个招呼」介绍一下自己。**\n\n- 找工作、租房、二手：发到「论坛」并选好类型，方便大家筛选\n- 想组织活动：到「活动」点「发起活动」，任何成员都可以\n- 想找同好：到「兴趣小组」看看，或者自己创建一个\n\n理事会邮箱：bay@example.org`} where chapter_id = ${chapters.bay} and slug = 'welcome'`;
      await tx`insert into spaces (chapter_id, slug, name, kind, group_label, sort_order, with_title, body_md, max_audience, default_audience)
               values (${chapters.bay}, 'family', '亲子', 'posts', '社区', 50, true, '带娃的校友在这里交流学区、兴趣班和周末去处。只对本会成员开放。', 'chapter', 'chapter')`;

      await post("bay", "hello", "chen", { body: "大家好，我是19级数据科学的陈思远，刚硕士毕业搬到 Sunnyvale。正在找数据分析和机器学习方向的工作，也想认识住在附近的校友，周末可以一起打球。", hoursAgo: 30, replies: [["lin", "欢迎思远！南湾校友很多，周六的爬山可以来。"], ["he", "欢迎，找工作的事可以私下聊，我看看组里有没有名额。"], ["gao", "学长好！我明年也毕业，到时候请教。"]] });
      await post("bay", "hello", "guo", { body: "大家好，我是10级药学的郭芳，在南湾做药物研发。原来只在医学院校友会，现在也加入湾区，请多关照。", hoursAgo: 150, replies: [["zhou", "欢迎郭芳！"]] });
      await post("bay", "hello", "luo", { body: "我是12级市场营销的罗嘉怡，上个月搬去了纽约，湾区的朋友们常联系，来纽约找我玩。", hoursAgo: 300 });

      await post("bay", "forum", "lin", { title: "【置顶】2027 新春联欢开始报名", body: "今年的新春联欢定在 1 月 30 日，地点在 Santa Clara，欢迎带家人参加。\n\n- 报名请到「活动」页面\n- 想表演节目的校友请直接回复这个帖子\n- 需要志愿者 10 名", hoursAgo: 70, pinned: true, images: await photos("bay", 158), replies: [["wang", "我可以负责拍照。"], ["liu", "两个孩子想报一个合唱。"], ["zhang", "我来设计海报。"]] });
      await post("bay", "forum", "chen", { title: "Sunnyvale 求租一个房间，2 月入住", body: "预算 1500 以内，最好靠近 Caltrain。本人作息规律，不养宠物。有房源的校友请回复或加我 LinkedIn。", hoursAgo: 26, label: "租房", replies: [["liu", "我邻居有一间在出租，晚点把联系方式发你。"]] });
      await post("bay", "forum", "he", { title: "我们组招机器学习工程师，可内推", body: "要求三年以上经验，熟悉推荐系统或大模型应用。感兴趣的校友把简历发我，或者先回复聊聊。", hoursAgo: 52, label: "求职内推", replies: [["chen", "已发简历，谢谢学长！"], ["tang", "纽约有远程的可能吗？"], ["he", "可以远程，但每季度要来一次湾区。"]] });
      await post("bay", "forum", "zhang", { title: "出一张宜家书桌和人体工学椅", body: "搬家出售，九成新，San Mateo 自取。书桌 80，椅子 120，一起拿 180。", hoursAgo: 96, label: "二手", images: await photos("bay", 48, 60), resolved: true, replies: [["chen", "还在吗？我想要。"], ["zhang", "已经被思远拿走了，谢谢大家。"]] });
      await post("bay", "forum", "zhou", { title: "想找一位懂支付系统的技术合伙人", body: "项目做跨境支付，已经有两家付费客户和一笔天使投资。想找一位能独立搭建后端的合伙人，股份和薪资都可以谈。", hoursAgo: 120, label: "创业合作", replies: [["tang", "我在纽约也在筹备公司，方向接近，可以交流一下。"], ["li", "涉及牌照的部分我可以帮忙看看。"]] });
      await post("bay", "forum", "li", { title: "H-1B 抽签今年有哪些变化", body: "整理了今年的几个变化和时间点，供大家参考：\n\n1. 注册时间提前到三月初\n2. 按人而不是按申请抽签\n3. 费用有调整\n\n这是一般性的信息，具体情况请咨询自己的律师。", hoursAgo: 200, label: "分享", replies: [["chen", "太有用了，谢谢学长。"], ["gao", "收藏了。"]] });
      await post("bay", "forum", "liu", { title: "有没有靠谱的报税会计推荐", body: "今年有 RSU 和出租房，情况比较复杂，想找一位会说中文的会计。", hoursAgo: 14, label: "求助", replies: [["lin", "我用的那位不错，私下把联系方式发你。"]] });
      await post("bay", "forum", "wang", { title: "上周六 Mission Peak 的照片", body: "天气特别好，一共来了 14 位校友，最小的 6 岁也登顶了。下次去 Mount Diablo。", hoursAgo: 40, images: await photos("bay", 29, 177, 231, 235), replies: [["lin", "拍得真好！"], ["guo", "下次一定参加。"]] });
      await post("bay", "forum", "lin", { title: "理事会本季度会议纪要", body: "本季度的主要事项：\n\n- 新春联欢预算已通过\n- 明年起每季度公布一次财务情况\n- 欢迎校友自荐加入活动组\n\n这个帖子只对本会成员可见。", hoursAgo: 220, audience: "chapter" });
      await post("bay", "family", "liu", { title: "Cupertino 周末中文班哪家好", body: "孩子七岁，想找一个作业不太多的中文班。", hoursAgo: 60, audience: "chapter", replies: [["lin", "我们上的那家在 De Anza 附近，老师很耐心。"]] });

      // A linked video plays in the post, and an animated picture keeps moving.
      await post("bay", "forum", "zhang", { title: "分享一个视频：YouTube 上的第一个视频", body: "粘贴视频链接就能直接在帖子里播放，不用上传。\n\nhttps://www.youtube.com/watch?v=jNQXAC9IVRw\n\n哔哩哔哩和 Vimeo 的链接也可以。", hoursAgo: 5, label: "分享", replies: [["wang", "这个功能好，活动回顾可以直接贴视频了。"]] });
      const gif = await remote("bay", "earth.gif", "image/gif", "https://upload.wikimedia.org/wikipedia/commons/2/2c/Rotating_earth_%28large%29.gif");
      await post("bay", "forum", "wang", { title: "动图也可以发", body: "发一张会动的图试试。", hoursAgo: 3, images: gif ? [gif] : [] });

      // 湾区: interest groups, with posts that belong to them
      const ai = await post("bay", "groups", "he", { title: "AI 学习小组", body: "每两周一次线上读论文，轮流讲解，之后自由讨论。\n\n- 时间：隔周四晚 8 点（太平洋时间）\n- 形式：Zoom，各地校友都可以参加\n- 加入：回复这个帖子，或加我微信拉你进群", hoursAgo: 400, images: await photos("bay", 180) });
      await post("bay", "forum", "he", { title: "本周论文：检索增强生成的评测方法", body: "周四晚八点，会议链接在群里。这次由我来讲，大约 40 分钟。", hoursAgo: 20, group: ai, label: "分享", replies: [["chen", "报名。"], ["ma", "纽约这边晚上 11 点，我尽量来。"]] });
      await post("bay", "forum", "chen", { title: "零基础想入门，从哪本书开始", body: "数学基础还可以，想系统学一下深度学习。", hoursAgo: 90, group: ai, label: "求助", resolved: true, replies: [["he", "先看《动手学深度学习》，有中文版，边看边跑代码。"]] });
      const hike = await post("bay", "groups", "wang", { title: "周末爬山", body: "每周六早上在湾区周边爬山，难度从亲子到进阶都有。\n\n路线和集合地点每周三在这里发帖。新手和小朋友都欢迎，请自备水和防晒。", hoursAgo: 500, images: await photos("bay", 17) });
      await post("bay", "forum", "wang", { title: "本周六：Mount Diablo 北峰", body: "早上 8 点在 Mitchell Canyon 停车场集合，全程约 10 公里，爬升 600 米。需要拼车的在下面回复。", hoursAgo: 8, group: hike, replies: [["guo", "我从 San Jose 出发，可以带两个人。"], ["chen", "求带！"]] });
      await post("bay", "groups", "liu", { title: "桥牌与围棋", body: "每月最后一个周日下午在 Cupertino 图书馆活动室。这个小组已经合并到「亲子」版块的周末活动里。", hoursAgo: 900, resolved: true, audience: "chapter" });

      // 医学院
      await post("med", "hello", "sun", { body: "大家好，我是18级基础医学的孙悦，在 UCSF 做博士后，研究肿瘤免疫。", hoursAgo: 44, replies: [["huang", "欢迎！"]] });
      await post("med", "forum", "huang", { title: "春季义诊招募志愿者", body: "三月在 Oakland 华埠有一次社区义诊，需要内科、牙科和护理方向的志愿者各两到三位。", hoursAgo: 34, label: "求助", pinned: true, replies: [["zhao", "牙科算我一个。"], ["han", "我可以负责量血压和登记。"], ["guo", "需要药学方面的可以叫我。"]] });
      await post("med", "forum", "han", { title: "外国护士执照转换的经验", body: "我去年办完了加州的执照转换，把流程和踩过的坑写下来，给后来的校友参考。", hoursAgo: 180, label: "分享", replies: [["sun", "感谢分享。"]] });
      await post("med", "forum", "zhao", { title: "诊所招一位前台，会中英文", body: "Fremont，全职或兼职都可以。", hoursAgo: 110, label: "求职内推" });
      const journal = await post("med", "groups", "sun", { title: "文献阅读小组", body: "每月一次，轮流讲一篇本领域的重要论文，线上进行，各地校友都可以参加。", hoursAgo: 260 });
      await post("med", "forum", "sun", { title: "本月文献：CAR-T 在实体瘤中的进展", body: "下周二晚 7 点，链接在群里。", hoursAgo: 28, group: journal });
      await post("med", "forum", "huang", { title: "本会年度账目", body: "去年的收支明细已经整理好，只对本会成员公开。", hoursAgo: 240, audience: "chapter" });

      // New York, in English
      await post("nyc", "hello", "gao", { body: "Hi everyone, I'm Chenxi Gao (statistics, entered 2020). I'm at Columbia, graduating next year, and hoping to stay in New York.", hoursAgo: 18, replies: [["tang", "Welcome! Come to the next dinner and meet everyone."], ["xu", "Welcome, Chenxi."]] });
      await post("nyc", "forum", "tang", { title: "Looking for a technical co-founder: finance tools for small businesses", body: "I cover product and fundraising and have talked to a dozen small businesses about what they need. I'm looking for a full-stack engineer to build it with. Location is flexible.", hoursAgo: 66, label: "创业合作", replies: [["zhou", "This is close to what we do. Shall we find a time to talk?"], ["he", "Send me the requirements doc and I'll take a look."]] });
      await post("nyc", "forum", "ma", { title: "New exhibition at the Met, anyone for Saturday?", body: "Meet at the main entrance at 2 pm on Saturday. Dinner afterwards.", hoursAgo: 12, images: await photos("nyc", 193), replies: [["xu", "I'm in."], ["gao", "Me too."]] });
      await post("nyc", "forum", "xu", { title: "Sublet: one bedroom in Brooklyn, March to August", body: "Five minutes' walk from the L train. The flatmate is a fellow alum.", hoursAgo: 130, label: "租房" });
      await post("nyc", "forum", "luo", { title: "A month after moving from the Bay Area to New York", body: "A few notes for anyone planning the same move: start looking at flats two months ahead, and buy a proper winter coat.", hoursAgo: 85, label: "分享", replies: [["chen", "I'm considering a job in New York. Thank you!"]] });
      await post("nyc", "groups", "ma", { title: "Museum and gallery group", body: "One exhibition together every month: museums, galleries, open-house days.\n\nReply here to join; I post the plan for each visit in this group.", hoursAgo: 320 });

      // ---- events
      type E = { title: string; days: number; time: string; location: string; summary: string; details?: string; visibility: "public" | "network" | "members"; luma?: string; by: string; cover?: string | null; going?: string[]; replies?: [string, string][] };
      const event = async (chapter: string, tz: string, e: E): Promise<string> => {
        const [{ id }] = await tx<{ id: string }[]>`
          insert into events (chapter_id, title, starts_at, timezone, location, luma_url, summary, details_md, visibility, created_by, cover_url, created_at)
          values (${chapters[chapter]}, ${e.title}, (current_date + ${e.days}::int + ${e.time}::time) at time zone ${tz}, ${tz}, ${e.location}, ${e.luma ?? null},
                  ${e.summary}, ${e.details ?? ""}, ${e.visibility}, ${who[e.by]}, ${e.cover ?? null}, now() - ${`${Math.abs(e.days) + 30} hours`}::interval)
          returning id`;
        for (const g of e.going ?? []) await tx`insert into event_attendees (chapter_id, event_id, person_id) values (${chapters[chapter]}, ${id}, ${who[g]})`;
        for (const [i, [by, body]] of (e.replies ?? []).entries()) {
          await tx`insert into replies (chapter_id, event_id, author_id, body_md, created_at) values (${chapters[chapter]}, ${id}, ${who[by]}, ${body}, now() - ${`${10 - i} hours`}::interval)`;
        }
        return id;
      };
      await tx`delete from events where chapter_id = ${chapters.bay}`;
      await event("bay", "America/Los_Angeles", { title: "2027 新春联欢", days: 24, time: "17:00", location: "Santa Clara Convention Center", summary: "一年一度的新春聚会，晚宴、节目和抽奖，欢迎带家人朋友。", details: "- 17:00 签到\n- 18:00 晚宴\n- 19:30 节目和抽奖\n\n停车免费。", visibility: "public", luma: "https://lu.ma/example-gala", by: "lin", cover: await photo("bay", 195, 1600, 800), going: ["lin", "zhou", "he", "wang", "liu", "zhang", "guo", "li"], replies: [["liu", "孩子需要单独买票吗？"], ["lin", "12 岁以下免费。"]] });
      await event("bay", "America/Los_Angeles", { title: "Mount Diablo 北峰徒步", days: 3, time: "08:00", location: "Mitchell Canyon Staging Area, Clayton, CA", summary: "周末爬山小组本周的路线，约 10 公里。", details: "请带至少 2 升水、午餐和防晒。有小朋友的可以走到半程的观景点折返。", visibility: "network", by: "wang", cover: await photo("bay", 54, 1600, 800), going: ["wang", "guo", "chen", "lin"], replies: [["guo", "我从 San Jose 出发，可以带两个人。"], ["chen", "求带！"]] });
      await event("bay", "America/Los_Angeles", { title: "创业校友闭门交流", days: 10, time: "18:30", location: "Palo Alto", summary: "十人以内的小范围交流，只对本会成员开放。", visibility: "members", by: "zhou", going: ["zhou", "he", "li"] });
      await event("bay", "America/Los_Angeles", { title: "AI 学习小组线上分享", days: 5, time: "20:00", location: "线上（Zoom）", summary: "本期主题：检索增强生成的评测方法。各地校友都可以参加。", visibility: "network", by: "he", going: ["he", "chen", "ma", "sun"] });
      await event("bay", "America/Los_Angeles", { title: "中秋野餐", days: -60, time: "11:00", location: "Vasona Lake Park, Los Gatos", summary: "已经结束的活动，留作记录。", visibility: "public", by: "lin", going: ["lin", "liu", "wang", "zhang", "zhou"] });
      const clinic = await event("med", "America/Los_Angeles", { title: "华埠社区春季义诊", days: 40, time: "09:00", location: "Oakland Chinatown", summary: "面向社区的免费义诊，需要志愿者。", details: "志愿者请提前半小时到。提供午餐。", visibility: "public", luma: "https://lu.ma/example-clinic", by: "huang", going: ["huang", "zhao", "han", "guo"] });
      await event("med", "America/Los_Angeles", { title: "医学院校友春季聚餐", days: 17, time: "18:00", location: "Fremont", summary: "欢迎各地的医学院校友和家属。", visibility: "network", by: "medAdmin", going: ["huang", "zhao", "sun"] });
      await event("nyc", "America/New_York", { title: "Monthly alumni dinner", days: 6, time: "19:00", location: "Flushing, Queens", summary: "Our monthly dinner. First-timers eat free.", visibility: "public", by: "tang", cover: await photo("nyc", 42, 1600, 800), going: ["tang", "xu", "ma", "gao", "luo"], replies: [["gao", "First time for me. Do I need to sign up?"], ["tang", "Just tap I'm going."]] });
      await event("nyc", "America/New_York", { title: "Career stories (online)", days: 12, time: "20:00", location: "Online (Zoom)", summary: "Three alumni in finance, tech and media talk about how they found their jobs. Open to alumni everywhere.", visibility: "network", by: "xu", going: ["xu", "gao", "chen"] });

      // A member of 湾区 forwards another chapter's event, and another forwards a post.
      await post("bay", "forum", "guo", { body: "医学院校友会的义诊在招志愿者，湾区有医护背景的校友也可以报名。", hoursAgo: 22, sourceEvent: clinic });

      // ---- news on the public site, and a home page that shows it
      await tx`insert into posts (chapter_id, title, summary, body_md, published_at) values
        (${chapters.bay}, '2027 新春联欢开始报名', '1 月 30 日在 Santa Clara，欢迎带家人参加。', '今年的新春联欢定在 1 月 30 日。报名请点击活动页面的链接。', now() - interval '3 days'),
        (${chapters.bay}, '新一届理事会名单公布', '经校友大会选举，新一届理事会已经产生。', '感谢上一届理事会的付出，新一届理事会任期两年。', now() - interval '20 days'),
        (${chapters.bay}, '校友会加入示例大学海外校友联网', '各地校友会共用一个平台，各自运营自己的网站和社区。', '', now() - interval '45 days')`;
      await tx`insert into posts (chapter_id, title, summary, body_md, published_at) values
        (${chapters.nyc}, 'Monthly dinners are back', 'After the holidays, the monthly dinner returns to Flushing.', 'Details are on the events page. First-timers eat free.', now() - interval '5 days'),
        (${chapters.nyc}, 'We have joined the Example University Alumni Network', 'One shared platform; every chapter runs its own site and community.', '', now() - interval '30 days')`;
      // A home page the way an admin's AI assistant would write it: the site's own classes, one picture, two live lists.
      const cover = await photo("bay", 74, 1800, 700);
      const home = `<section class="banner">
  <h1>示例大学湾区校友会</h1>
  <p class="lead">联谊互助，回馈母校</p>
</section>
${cover ? `<img class="photo" src="${cover}" alt="旧金山湾区">` : ""}
<section class="narrow center">
  <h2>关于我们</h2>
  <p>示例大学湾区校友会成立于2008年，由在旧金山湾区工作和生活的示例大学校友组成，是在美国注册的非营利组织。</p>
  <p><a class="button" href="/community">进入校友社区</a></p>
</section>
<section>
  <h2>最新消息</h2>
  <site-news limit="3"></site-news>
</section>`;
      await tx`update pages set html = ${home} where chapter_id = ${chapters.bay} and slug = ''`;
      if (cover) await tx`update assets set in_library = true where chapter_id = ${chapters.bay} and ${cover} like '%' || id::text || '%'`;

      // One page with a small script, to show how the platform reports it: a countdown to the gala.
      await tx`insert into pages (chapter_id, slug, title, html, status, show_in_nav, nav_order) values (${chapters.bay}, '新春联欢', '新春联欢', ${`<section class="center">
  <h2>2027 新春联欢</h2>
  <p class="lead">距离联欢还有 <strong id="days">…</strong> 天</p>
  <p><a class="button" href="/community">到校友社区报名</a></p>
</section>
<script>
  // Counts the days to an evening ${24} days after the demo was built.
  var target = Date.now() + ${24} * 86400000;
  document.getElementById("days").textContent = Math.max(0, Math.round((target - Date.now()) / 86400000));
</script>`}, 'published', true, 9)`;

      // ---- an announcement from the platform, shown at the top of every chapter's feed
      const [{ id: ann }] = await tx<{ id: string }[]>`select id from spaces where chapter_id = ${chapters.global} and slug = 'announcements'`;
      await tx`insert into topics (chapter_id, space_id, author_id, title, body_md, audience, created_at, last_activity_at)
               values (${chapters.global}, ${ann}, ${who.admin}, 'Maintenance this Sunday, early morning / 周日凌晨维护', 'The sites will be unavailable for about ten minutes. 维护期间网站约有十分钟无法访问。', 'network', now() - interval '1 day', now() - interval '1 day')`;

      // ---- invitations: a group link an admin made, and one fresh link to try joining with
      await createInvitation(tx, { chapterId: chapters.bay, createdBy: who.lin, note: "湾区校友一群", maxUses: 500, days: 30 });
      const invite = await createInvitation(tx, { chapterId: chapters.bay, createdBy: who.wang, maxUses: 20, days: 14 });
      inviteLink = `http://bay.localhost:${PORT}/join/${invite.token}`;
    });
  } finally {
    await sql.end();
  }
  return inviteLink;
}

const admin = new URL(process.env.DATABASE_ADMIN_URL ?? "");
admin.pathname = "/alumni_demo";
const invite = await build(admin.toString());
console.log(`
Demo built in database alumni_demo: 3 chapters, ${PEOPLE.length + 2} members.

  http://bay.localhost:${PORT}      示例大学湾区校友会      (full site, most content)
  http://med.localhost:${PORT}      示例大学医学院湾区校友会  (one-page site)
  http://nyc.localhost:${PORT}      ${NYC}   (in English, Eastern time)
  http://global.localhost:${PORT}   ${NETWORK_EN}: the network home and the global community (in English)

Sign in with any of these; the code is printed by the server and appended to .data/outbox.jsonl:
  admin@example.org   platform admin, admin of 湾区
  lin@example.org     admin of 湾区 (林一鸣)        wang@example.org   member of 湾区 (王佳莹)
  guo@example.org     member of 医学院 and 湾区      huang@example.org  admin of 医学院 (黄美玲)
  tang@example.org    admin of 纽约 (唐培钊)        sun@example.org    member of 医学院, waiting to join 湾区

To try joining as someone new, open: ${invite}
`);
