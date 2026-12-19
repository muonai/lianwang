// A second kind of organisation, set up the way its operator would: an empty installation,
// then only the platform console and the ordinary screens (docs/next-any-organisation.md).
// A made-up company, Example Co, with offices instead of chapters and employees instead of alumni.
import { test, expect, type Browser, type Page } from "@playwright/test";
import { PORT, codeFor, lastMail, mark } from "./helpers";

const CO_PORT = PORT + 1;
const co = (name: string, path = "/") => `http://${name}.localhost:${CO_PORT}${path}`;
const IT = "it@example-co.test";

/** Every screen the journeys visit, as text, so the last test can look for words no setting could remove. */
const seen: { where: string; text: string }[] = [];
async function look(page: Page) {
  seen.push({ where: page.url(), text: await page.locator("body").innerText() });
}

/** With VERIFY_SHOTS set to a folder, keeps a picture of the result a journey is meant to show (docs/verify.md). */
async function proof(page: Page, name: string) {
  if (process.env.VERIFY_SHOTS) await page.screenshot({ path: `${process.env.VERIFY_SHOTS}/${name}.png`, fullPage: true });
}

async function verifyEmail(page: Page, email: string, language: "en" | "zh" = "en") {
  const [mail, send, code] = language === "zh" ? ["邮箱", "发送验证码", "验证码"] : ["Email", "Send code", "Code"];
  const skip = mark();
  await page.getByLabel(mail).fill(email);
  await page.getByRole("button", { name: send }).click();
  await page.getByLabel(code).fill(await codeFor(email, skip));
  await page.getByLabel(code).press("Enter");
}

const pages = new Map<string, Page>();
/** A signed-in page for (person, site). Cookies are per site locally, so each pair signs in once. */
async function signedIn(browser: Browser, name: string, email: string): Promise<Page> {
  const key = `${name}:${email}`;
  let page = pages.get(key);
  if (!page) {
    page = await (await browser.newContext({ locale: "en-US" })).newPage();
    pages.set(key, page);
    await page.goto(co(name, "/signin"));
    await verifyEmail(page, email);
    await expect(page).toHaveURL(/\/community(\?|$)/);
  }
  return page;
}

/** The platform admin creates an office; its first admin accepts the emailed invitation with the given profile. */
async function createOffice(browser: Browser, slug: string, name: string, email: string, fill: (card: ReturnType<Page["getByTestId"]>) => Promise<void>, language: "en" | "zh" = "en", zone = "America/Los_Angeles"): Promise<Page> {
  const admin = await signedIn(browser, "hq", IT);
  const since = mark();
  await admin.goto(co("hq", "/platform"));
  await admin.locator("#name").fill(name);
  await admin.locator("#slug").fill(slug);
  await admin.locator("#admin_email").fill(email);
  await admin.locator("#language").selectOption(language);
  await admin.locator("#timezone").selectOption(zone);
  await admin.getByRole("button", { name: "Create" }).click();
  await expect(admin.getByRole("status")).toContainText(`Created ${name} (${slug}.localhost)`);
  let link = "";
  await expect.poll(() => (link = lastMail(email, since)?.text.match(/http:\/\/[\w.]+:\d+\/join\/[\w-]+/)?.[0] ?? "")).not.toBe("");
  const page = await (await browser.newContext({ locale: "en-US" })).newPage();
  pages.set(`${slug}:${email}`, page);
  await page.goto(link);
  await verifyEmail(page, email, language);
  const card = page.getByTestId("profile-card");
  if (language === "en") await look(page);
  await fill(card);
  await card.getByRole("button", { name: language === "zh" ? "加入" : "Join" }).click();
  await expect(page).toHaveURL(/\/community\/s\/hello/);
  return page;
}

test("J0 an empty installation: the first platform admin signs in and finds no offices yet", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  await admin.goto(co("hq", "/platform"));
  await expect(admin.getByRole("heading", { name: "Platform", exact: true })).toBeVisible();
  await expect(admin.getByTestId("chapters").getByRole("row")).toHaveCount(2); // the heading row and the network home
  await look(admin);
  await proof(admin, "J0-empty-console");
});

test("J2 the company names its own words and profile fields; a newcomer is asked exactly those", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  await admin.goto(co("hq", "/platform"));
  const form = admin.getByTestId("platform-settings");
  for (const [id, word] of Object.entries({ en_member: "employee", en_members: "employees", en_chapter: "office", en_chapters: "offices", en_community: "workspace" })) await form.locator(`#${id}`).fill(word);
  // A new installation has one optional field, a link. The company adds a required and an optional one.
  const rows = form.getByTestId("profile-field-row");
  await expect(rows).toHaveCount(3);
  await expect(rows.nth(0).locator('[name="pf_label_en_0"]')).toHaveValue("Link");
  await rows.nth(1).locator('[name="pf_label_en_1"]').fill("Job title");
  await rows.nth(1).locator('[name="pf_label_zh_1"]').fill("职位");
  await rows.nth(1).locator('[name="pf_ask_1"]').selectOption("required");
  await rows.nth(2).locator('[name="pf_label_en_2"]').fill("Team");
  await form.getByRole("button").click();
  await expect(admin.getByRole("status")).toHaveText("Platform settings saved.");
  await expect(form.getByTestId("profile-field-row")).toHaveCount(5);
  // A label typed in one language is not copied into the other.
  await expect(form.locator('[name="pf_label_zh_2"]')).toHaveValue("");
  await look(admin);
  await proof(admin, "J2-console-fields-saved");

  const maya = await createOffice(browser, "sf", "Example Co San Francisco", "maya@example-co.test", async (card) => {
    // Asked for: the name and the one required field. Everything else is folded away.
    await expect(card.locator("input:visible")).toHaveCount(2);
    await expect(card.page().getByRole("heading", { name: "Join Example Co San Francisco" })).toBeVisible();
    await proof(card.page(), "J2-join-form-asks-name-and-job-title");
    await card.getByLabel("Name").fill("Maya Lindqvist");
    await card.getByLabel("Job title").fill("Head of Design");
    await card.getByTestId("optional-fields").locator("summary").click();
    await card.getByLabel("Team").fill("Payments");
    await card.getByLabel("Link").fill("https://example.com/maya");
    await card.getByLabel(/^Tags/).fill("design systems, running");
  });
  await expect(maya.getByRole("status")).toHaveText("Welcome to Example Co San Francisco! Say hello to everyone.");
  await expect(maya.getByTestId("composer").getByLabel("Text")).toHaveValue("Hi everyone, I'm Maya Lindqvist (Head of Design). Glad to be here!");
  await look(maya);

  // Found by an optional field; the required one is the line under the name.
  await maya.goto(co("sf", "/community/members?q=payments"));
  const item = maya.getByTestId("directory").getByRole("listitem");
  await expect(item).toHaveCount(1);
  await expect(item).toContainText("Maya Lindqvist");
  await expect(item).toContainText("Head of Design");
  await expect(item).toContainText("design systems");
  await look(maya);
  await item.getByRole("link", { name: "Maya Lindqvist" }).click();
  await expect(maya.getByTestId("field-team")).toHaveText("Team: Payments");
  await expect(maya.getByRole("link", { name: "Link", exact: true })).toHaveAttribute("href", "https://example.com/maya");
  await look(maya);
  await proof(maya, "J2-member-page");

  // The export carries every field the installation defined.
  const res = await maya.request.get(co("sf", "/admin/export"));
  const me = (await res.json()).members.find((m: { name: string }) => m.name === "Maya Lindqvist");
  expect(me.fields).toEqual({ job_title: "Head of Design", team: "Payments", link: "https://example.com/maya" });
});

test("J3 someone leaves the company: one step removes them from every office and signs them out", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  // Sam runs the Paris office, then the Tokyo office as well.
  const sam = await createOffice(browser, "paris", "Example Co Paris", "sam@example-co.test", async (card) => {
    await card.getByLabel("Name").fill("Sam Okonkwo");
    await card.getByLabel("Job title").fill("Office lead");
  });
  await admin.goto(co("hq", "/platform"));
  await admin.locator("#name").fill("Example Co Tokyo");
  await admin.locator("#slug").fill("tokyo");
  await admin.locator("#admin_email").fill("sam@example-co.test");
  await admin.getByRole("button", { name: "Create" }).click();
  await expect(admin.getByRole("status")).toContainText("Created Example Co Tokyo (tokyo.localhost). The first admin is set.");
  await sam.goto(co("paris", "/community"));
  await expect(sam.getByRole("heading", { name: "Feed" })).toBeVisible();

  const form = admin.getByTestId("remove-everywhere");
  await form.getByLabel("Their email address").fill("nobody@example-co.test");
  await form.getByRole("button", { name: "Remove everywhere" }).click();
  await form.getByRole("button", { name: /^Yes/ }).click();
  await expect(admin.getByText("Nobody has that email address.")).toBeVisible();
  await form.getByLabel("Their email address").fill("sam@example-co.test");
  await form.getByRole("button", { name: "Remove everywhere" }).click();
  await form.getByRole("button", { name: /^Yes/ }).click();
  await expect(admin.getByRole("status")).toHaveText("Removed Sam Okonkwo from 2 offices and ended their sign-ins.");
  await look(admin);
  await proof(admin, "J3-removed-everywhere");

  // Signed out on the next click, in the office they had open.
  await sam.goto(co("paris", "/community"));
  await expect(sam.getByRole("heading", { name: "Feed" })).toHaveCount(0);
  await expect(sam.getByRole("main").getByRole("link", { name: "Sign in" })).toBeVisible();
  await proof(sam, "J3-signed-out-on-next-click");
  // Signing in again does not bring the membership back.
  await sam.goto(co("tokyo", "/signin"));
  await verifyEmail(sam, "sam@example-co.test");
  await sam.goto(co("tokyo", "/community"));
  await expect(sam.getByRole("heading", { name: "Feed" })).toHaveCount(0);
  await look(sam);

  // Both offices' logs say who did it.
  for (const office of ["paris", "tokyo"]) {
    const log = await signedIn(browser, office, IT);
    await log.goto(co(office, "/admin"));
    await expect(log.getByRole("row").filter({ hasText: "member.removed" })).toContainText("Robin Okafor (platform)");
    await proof(log, `J3-log-${office}`);
  }
});

test("J4 the company names what its forum posts are about, in each office's language", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  await admin.goto(co("hq", "/platform"));
  const form = admin.getByTestId("platform-settings");
  // A new installation has no labels, so the forum offers none.
  const maya = await signedIn(browser, "sf", "maya@example-co.test");
  await maya.goto(co("sf", "/community/s/forum"));
  await expect(maya.getByTestId("forum-tools").getByRole("navigation").getByRole("link")).toHaveText(["All"]);
  const rows = form.getByTestId("forum-label-row");
  await rows.nth(0).locator('[name="fl_name_en_0"]').fill("IT help");
  await rows.nth(0).locator('[name="fl_name_zh_0"]').fill("IT 支持");
  await rows.nth(1).locator('[name="fl_name_en_1"]').fill("Facilities");
  await form.getByRole("button").click();
  await expect(admin.getByRole("status")).toHaveText("Platform settings saved.");

  await maya.goto(co("sf", "/community/s/forum"));
  await maya.getByRole("button", { name: /Start a post/ }).click();
  const composer = maya.getByTestId("composer");
  await composer.getByLabel("Type").selectOption({ label: "IT help" });
  await composer.getByPlaceholder("Title").fill("The projector in Fog will not wake up");
  await composer.getByLabel("Text").fill("Tried both cables.");
  await composer.getByRole("button", { name: "Post", exact: true }).click();
  await expect(maya.getByRole("status")).toHaveText("Posted.");
  const filter = maya.getByTestId("forum-tools").getByRole("navigation");
  await expect(filter.getByRole("link")).toHaveText(["All", "IT help", "Facilities"]);
  await filter.getByRole("link", { name: "Facilities" }).click();
  await expect(maya.getByTestId("topic")).toHaveCount(0);
  await filter.getByRole("link", { name: "IT help" }).click();
  await expect(maya.getByTestId("topic")).toContainText("IT help");
  await look(maya);
  await proof(maya, "J4-forum-labels-english");

  // A Chinese office shows the Chinese name, and falls back to the only name a label has.
  const wen = await createOffice(browser, "beijing", "Example Co 北京", "wen@example-co.test", async (card) => {
    await card.getByLabel("姓名").fill("文静");
    await card.getByLabel("职位").fill("办公室负责人");
  }, "zh");
  await wen.goto(co("beijing", "/community/s/forum"));
  await expect(wen.getByTestId("forum-tools").getByRole("navigation").getByRole("link")).toHaveText(["全部", "IT 支持", "Facilities"]);
  await proof(wen, "J4-forum-labels-chinese");
});

test("J8 an event one office shared with everyone shows in another office's upcoming events; an office-only one does not", async ({ browser }) => {
  const maya = await signedIn(browser, "sf", "maya@example-co.test");
  const when = new Date(Date.now() + 30 * 86400_000).toISOString().slice(0, 10);
  for (const [title, visibility] of [["Company all-hands", "network"], ["SF office lunch", "members"]]) {
    await maya.goto(co("sf", "/community/e/new"));
    await maya.locator("#title").fill(title);
    await maya.locator("#starts_at").fill(`${when}T10:00`);
    await maya.locator("#location").fill("Room Fog");
    await maya.locator("#visibility").selectOption(visibility);
    await maya.getByRole("button", { name: "Publish event" }).click();
    await expect(maya.getByRole("heading", { name: title })).toBeVisible();
  }
  await look(maya);

  const wen = await signedIn(browser, "beijing", "wen@example-co.test");
  await wen.goto(co("beijing", "/community"));
  const elsewhere = wen.getByTestId("event-elsewhere");
  await expect(elsewhere).toHaveCount(1);
  await expect(elsewhere).toContainText("Company all-hands");
  await expect(elsewhere).toContainText("Example Co San Francisco");
  await expect(wen.getByRole("main")).not.toContainText("SF office lunch");
  await proof(wen, "J8-shared-event-seen-from-beijing");
  // It opens in the global workspace, where anyone in the company can say they are going.
  await expect(elsewhere.getByRole("link", { name: "Company all-hands" })).toHaveAttribute("href", new RegExp(`^http://hq\\.localhost:${CO_PORT}/community/e/`));
  // The office that organised it lists it once, as its own.
  await maya.goto(co("sf", "/community"));
  await expect(maya.getByTestId("event-elsewhere")).toHaveCount(0);
});

test("J5 an office anywhere: its events are shown in its own time, named in the reader's language", async ({ browser }) => {
  const asha = await createOffice(browser, "dubai", "Example Co Dubai", "asha@example-co.test", async (card) => {
    await card.getByLabel("Name").fill("Asha Menon");
    await card.getByLabel("Job title").fill("Site lead");
  }, "en", "Asia/Dubai");
  await asha.goto(co("dubai", "/community/e/new"));
  // The office's own zone is the default, and comes first in the list.
  await expect(asha.locator("#timezone")).toHaveValue("Asia/Dubai");
  await expect(asha.locator("#timezone option").first()).toHaveText("Dubai · Gulf Standard Time");
  const when = new Date(Date.now() + 20 * 86400_000).toISOString().slice(0, 10);
  await asha.locator("#title").fill("Dubai town hall");
  await asha.locator("#starts_at").fill(`${when}T15:00`);
  await asha.locator("#location").fill("Cafeteria");
  await asha.getByRole("button", { name: "Publish event" }).click();
  await expect(asha.getByRole("main")).toContainText("at 15:00 Gulf Standard Time");
  await expect(asha.getByRole("main")).toContainText("Your local time");
  await look(asha);
  await proof(asha, "J5-event-in-gulf-time");
});

test("J6 nothing the company saw says what kind of organisation the platform was first built for", async ({ browser }) => {
  // Two more screens every newcomer and admin sees: the public home page of an office, and its admin settings.
  const visitor = await (await browser.newContext({ locale: "en-US" })).newPage();
  await visitor.goto(co("sf"));
  seen.push({ where: visitor.url(), text: await visitor.locator("body").innerText() + " " + await visitor.frameLocator("[data-testid=page-frame]").first().locator("body").innerText() });
  await visitor.goto(co("sf", "/community"));
  await look(visitor);
  const maya = await signedIn(browser, "sf", "maya@example-co.test");
  for (const path of ["/admin/settings", "/admin/members", "/me", "/me/invite", "/community/s/groups", "/community/e/new"]) {
    await maya.goto(co("sf", path));
    await look(maya);
  }
  expect(seen.length).toBeGreaterThan(12);
  await proof(visitor, "J6-office-community-signed-out");
  await visitor.goto(co("sf"));
  await proof(visitor, "J6-office-public-home");
  if (process.env.VERIFY_SHOTS) (await import("node:fs")).writeFileSync(`${process.env.VERIFY_SHOTS}/J6-screens-read.txt`, seen.map((s) => s.where).join("\n") + "\n");
  const words = /\b(alumni|alumnus|alumna|wechat|luma|admission|major|council|donation|donate)\b/i;
  expect(seen.filter((s) => words.test(s.text)).map((s) => `${s.where}: ${s.text.match(words)![0]}`)).toEqual([]);
});

