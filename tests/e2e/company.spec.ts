// A second kind of organisation, set up the way its operator would: an empty installation,
// then only the platform console and the ordinary screens (docs/next-any-organisation.md).
// A made-up company, Example Co, with offices instead of chapters and employees instead of alumni.
import { test, expect, type Browser, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import { join } from "node:path";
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

// Found by field name, not by label: these sites come in any language.
async function verifyEmail(page: Page, email: string, _language: "en" | "zh" = "en") {
  const skip = mark();
  await page.locator("input[name=email]").fill(email);
  await page.locator("form:has(input[name=email]) button[type=submit]").click();
  await page.locator("input[name=code]").fill(await codeFor(email, skip));
  await page.locator("input[name=code]").press("Enter");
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
  // L5: every site here is in English, so each name is asked for once, in English.
  await expect(form.locator('[name^="pf_label_"]')).toHaveCount(3);
  await expect(form.locator("#zh_member")).toHaveCount(0);
  await rows.nth(1).locator('[name="pf_ask_1"]').selectOption("required");
  await rows.nth(2).locator('[name="pf_label_en_2"]').fill("Team");
  await form.getByRole("button").click();
  await expect(admin.getByRole("status")).toHaveText("Platform settings saved.");
  await expect(form.getByTestId("profile-field-row")).toHaveCount(5);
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

  // A chapter's own list opens first, and its count says so; the platform admin, who belongs to no office, sees everyone.
  await maya.goto(co("sf", "/community/members"));
  await expect(maya.getByTestId("directory-count")).toHaveText("1 employee in this office. Visible only to members of the offices.");
  await admin.goto(co("hq", "/directory"));
  await expect(admin.getByTestId("directory-count")).toHaveText("1 employee in all offices. Visible only to members of the offices.");
  await expect(admin.getByTestId("directory")).toContainText("Maya Lindqvist");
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
  // Until someone names them in Chinese, a field and a label show the name they have.
  const wen = await createOffice(browser, "beijing", "Example Co 北京", "wen@example-co.test", async (card) => {
    await card.getByLabel("姓名").fill("文静");
    await card.getByLabel("Job title").fill("办公室负责人");
  }, "zh");
  // L5: now that one site is in Chinese, the console asks for each name in Chinese too.
  await admin.goto(co("hq", "/platform"));
  await expect(form.locator("#zh_member")).toBeVisible();
  await form.locator('[name="pf_label_zh_1"]').fill("职位");
  await form.locator('[name="fl_name_zh_0"]').fill("IT 支持");
  await form.getByRole("button").click();
  await expect(admin.getByRole("status")).toHaveText("Platform settings saved.");
  await proof(admin, "L5-console-asks-in-the-languages-in-use");
  await wen.goto(co("beijing", "/me"));
  await expect(wen.getByLabel("职位")).toHaveValue("办公室负责人");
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

// ---------- a language the platform does not come in (docs/next-languages.md) ----------

const english: Record<string, string> = JSON.parse(readFileSync(join(process.cwd(), "src/i18n/locales/en.json"), "utf8"));
/** A small made-up translation: every entry whose English text is one of these, plus a count in the language's own plural forms. */
function translation(words: Record<string, string>, replies: string): Record<string, string> {
  return { ...Object.fromEntries(Object.entries(english).filter(([, text]) => text in words).map(([key, text]) => [key, words[text]])), "community.replies": replies };
}
const FRENCH = translation(
  { "Sign in": "Se connecter", Email: "E-mail", "Send code": "Envoyer le code", Feed: "Fil", Forum: "Forum", Events: "Événements", Share: "Partager", Settings: "Réglages" },
  "{0, plural, =0 {Aucune réponse} one {# réponse} many {# de réponses} other {# réponses}}",
);

async function pasteLanguage(page: Page, office: string, code: string, name: string, entries: Record<string, string>) {
  await page.goto(co(office, "/admin/settings"));
  const form = page.getByTestId("add-language");
  await form.locator("#lang-code").fill(code);
  await form.locator("#lang-name").fill(name);
  await form.locator("#lang-entries").fill(JSON.stringify(entries));
  await form.getByRole("button", { name: "Check it" }).click();
  await expect(page.getByTestId("language-review")).toBeVisible();
}

test("L1 an office's admin adds a language by hand, and the office reads in it within minutes", async ({ browser }) => {
  const claire = await createOffice(browser, "lyon", "Example Co Lyon", "claire@example-co.test", async (card) => {
    await card.getByLabel("Name").fill("Claire Dubois");
    await card.getByLabel("Job title").fill("Office lead");
  }, "en", "Europe/Paris");
  const since = mark();
  await pasteLanguage(claire, "lyon", "fr", "Français", FRENCH);
  const total = Object.keys(english).length;
  await expect(claire.getByTestId("language-counts")).toHaveText(`${Object.keys(FRENCH).length} of ${total} entries translated · 0 need fixing`);
  await expect(claire.getByTestId("language-preview")).toContainText("Se connecter");
  await proof(claire, "L1-review-before-adding");

  // Nothing has changed for anyone until the admin adds it.
  const visitor = await (await browser.newContext({ locale: "en-US" })).newPage();
  const errors: string[] = [];
  visitor.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  await claire.getByRole("button", { name: "Add this language" }).click();
  await expect(claire.getByRole("status")).toHaveText("Français was added. Choose it under Interface language to use it on this site.");
  await claire.locator("#language").selectOption({ label: "Français" });
  await claire.getByTestId("save-settings").click();
  // The admin's own screen turns to the new language as soon as it is saved.
  await expect(claire.locator("html")).toHaveAttribute("lang", "fr");

  await visitor.goto(co("lyon", "/signin"));
  await expect(visitor.locator("html")).toHaveAttribute("lang", "fr");
  await expect(visitor.getByRole("heading", { name: "Se connecter" })).toBeVisible();
  await expect(visitor.getByLabel("E-mail")).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Envoyer le code" })).toBeVisible();
  // What the file does not have reads in English.
  await expect(visitor.getByRole("contentinfo")).toContainText("Offices · Global workspace");
  await proof(visitor, "L1-sign-in-page-in-french");
  // Another office is untouched.
  await visitor.goto(co("sf", "/signin"));
  await expect(visitor.getByRole("heading", { name: "Sign in" })).toBeVisible();

  // Screens that work in the browser read in it too: the share button, and a count in French plural forms.
  const when = new Date(Date.now() + 40 * 86400_000).toISOString().slice(0, 10);
  await claire.goto(co("lyon", "/community/e/new"));
  await claire.locator("#title").fill("Pot de bienvenue");
  await claire.locator("#starts_at").fill(`${when}T18:00`);
  await claire.locator("#location").fill("Cuisine");
  await claire.locator("#visibility").selectOption("members");
  await claire.locator("form[data-testid=event-form] button[type=submit]").click();
  await expect(claire.getByRole("heading", { name: "Pot de bienvenue" })).toBeVisible();
  await expect(claire.getByRole("button", { name: "Partager" })).toBeVisible();
  await claire.locator("textarea[name=body]").fill("Je viens !");
  await claire.locator("form:has(textarea[name=body]) button[type=submit]").click();
  await expect(claire.getByRole("heading", { name: "1 réponse" })).toBeVisible();
  await proof(claire, "L1-event-page-in-french");
  expect(errors).toEqual([]);

  // Platform admins hear of a new language.
  expect(lastMail(IT, since)?.subject).toBe("A language was added: Français (fr)");
});

test("L3 a file with mistakes is refused entry by entry, with the reason; a made-up code is refused whole", async ({ browser }) => {
  const claire = await signedIn(browser, "lyon", "claire@example-co.test");
  await pasteLanguage(claire, "lyon", "tlh!", "Klingon", { "common.sign_in": "x" });
  await expect(claire.getByText("“tlh!” is not a language code. Use one such as fr, ja or pt-BR.")).toBeVisible();
  await expect(claire.getByRole("button", { name: /Add this language|Update this language/ })).toHaveCount(0);

  await pasteLanguage(claire, "lyon", "fr", "Français", {
    "common.forum": "Forum",
    "community.hello_named_with_one": "Bonjour à tous, je suis {0}.",
    "community.members_have_joined": "{0, plural, one {# inscrit} two {# inscrits} other {# inscrits}}",
    "admin.check_it": "Vérifier {3}",
  });
  // Language names are Chinese-free here on purpose: the reasons are written in English for the assistant.
  await expect(claire.getByTestId("language-counts")).toContainText("1 of");
  await expect(claire.getByTestId("language-counts")).toContainText("3 need fixing");
  const problems = claire.getByTestId("language-problems");
  await expect(problems).toContainText("community.hello_named_with_one leaves out {1}, which the English text has");
  await expect(problems).toContainText('community.members_have_joined has the plural form "two", which this language does not use (it uses: one, many, other)');
  await expect(problems).toContainText("admin.check_it uses {3}, which the English text does not have");
  // It would be added over the French that exists, and the preview shows the two together.
  await expect(claire.getByTestId("language-preview")).toContainText("Se connecter");
  await proof(claire, "L3-mistakes-named");
  await claire.getByRole("button", { name: "Discard" }).click();
  await claire.getByRole("button", { name: /^Yes/ }).click();
  await expect(claire.getByRole("status")).toHaveText("Discarded. Nothing was changed.");
});

test("L4 the language can be downloaded as a file, and says what is still untranslated", async ({ browser }) => {
  const claire = await signedIn(browser, "lyon", "claire@example-co.test");
  const file = await (await claire.request.get(co("lyon", "/admin/languages/fr"))).json();
  expect(file).toEqual(FRENCH);
  await claire.goto(co("lyon", "/admin/settings"));
  await expect(claire.getByTestId("language-fr")).toContainText(`${Object.keys(english).length - Object.keys(FRENCH).length} entries not translated yet`);
  await expect(claire.getByTestId("language-en")).toContainText("fully translated");
  // English is offered too: it is the file an assistant translates from.
  expect(Object.keys(await (await claire.request.get(co("lyon", "/admin/languages/en"))).json()).length).toBe(Object.keys(english).length);
  // Not for members or visitors.
  const visitor = await (await browser.newContext()).newPage();
  expect((await visitor.request.get(co("lyon", "/admin/languages/fr"))).status()).toBe(404);
});

test("L6 one language serves everyone, so only whoever added it, or a platform admin, changes it", async ({ browser }) => {
  const maya = await signedIn(browser, "sf", "maya@example-co.test");
  await pasteLanguage(maya, "sf", "fr", "Français", { "common.sign_in": "Connexion" });
  await maya.getByRole("button", { name: "Update this language" }).click();
  await maya.getByRole("button", { name: /^Yes/ }).click();
  await expect(maya.getByText("Only whoever added this language, or a platform admin, can change it.")).toBeVisible();
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(co("lyon", "/signin"));
  await expect(visitor.getByRole("heading", { name: "Se connecter" })).toBeVisible();
});

const JAPANESE = translation(
  { "Sign in": "ログイン", Email: "メールアドレス", "Send code": "コードを送信", Feed: "フィード", Forum: "フォーラム", Events: "イベント", Share: "共有" },
  "{0, plural, other {返信 # 件}}",
);

test("L2 an admin's own agent prepares a language through its connection; the admin adds it with one tap", async ({ browser, request }) => {
  const kenji = await createOffice(browser, "osaka", "Example Co Osaka", "kenji@example-co.test", async (card) => {
    await card.getByLabel("Name").fill("Kenji Mori");
    await card.getByLabel("Job title").fill("Office lead");
  }, "en", "Asia/Tokyo");
  await kenji.goto(co("osaka", "/me/agents"));
  await kenji.locator("#name").fill("translator");
  await kenji.locator("input[name=can_prepare]").check();
  await kenji.getByRole("button", { name: "New connection" }).click();
  await expect(kenji.locator("body")).toContainText("/agent/");
  const base = (await kenji.locator("body").innerText()).match(/http:\/\/osaka\.localhost:\d+\/agent\/[\w-]+/)![0];

  // The agent is given only that address. It finds out what a language is and how to write one.
  expect(await (await request.get(base)).text()).toContain(`${base}/language`);
  const start = await (await request.get(`${base}/language`)).json();
  expect(Object.keys(start.english).length).toBe(Object.keys(english).length);
  expect(start.rules.join(" ")).toContain("plural");
  expect(start.languages.map((l: { code: string }) => l.code)).toEqual(["en", "zh", "fr"]);

  // First part, with one mistake: the answer names it.
  const half = Object.keys(JAPANESE).slice(0, 4);
  const first = await request.post(`${base}/prepare`, { data: { kind: "language", code: "ja", name: "日本語",
    entries: { ...Object.fromEntries(half.map((k) => [k, JAPANESE[k]])), "community.hello_named_with_one": "みなさん、{0}です。" } } });
  expect(first.status()).toBe(201);
  const one = await first.json();
  expect(one.problems).toEqual([{ key: "community.hello_named_with_one", problem: "leaves out {1}, which the English text has" }]);
  expect(one.accepted).toBe(half.length);
  // Second part, with the fix: gathered into the same waiting item.
  const two = await (await request.post(`${base}/prepare`, { data: { kind: "language", code: "ja",
    entries: { ...Object.fromEntries(Object.keys(JAPANESE).slice(4).map((k) => [k, JAPANESE[k]])), "community.hello_named_with_one": "みなさん、{0}（{1}）です。" } } })).json();
  expect(two.id).toBe(one.id);
  expect(two.problems).toEqual([]);
  expect(two.accepted).toBe(Object.keys(JAPANESE).length + 1);
  expect((await request.post(`${base}/prepare`, { data: { kind: "language", code: "not a code", entries: { "common.sign_in": "x" } } })).status()).toBe(400);
  // Asked what is left before its person has added anything, the site counts what is waiting.
  const waiting = await (await request.get(`${base}/language?code=ja`)).json();
  expect(waiting.exists).toBe(false);
  expect(waiting.waiting_for_your_person.accepted).toBe(Object.keys(JAPANESE).length + 1);
  expect(waiting.missing["common.sign_in"]).toBeUndefined();
  expect(Object.keys(waiting.missing).length).toBe(Object.keys(english).length - Object.keys(JAPANESE).length - 1);
  // It is told the organisation's own words, so its default words can fit.
  expect(waiting.organisation_words).toMatchObject({ member: "employee", chapters: "offices" });

  // Nobody reads Japanese yet: it waits for its person.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(co("osaka", "/signin"));
  await expect(visitor.getByRole("heading", { name: "Sign in" })).toBeVisible();
  await kenji.goto(co("osaka", "/community/waiting"));
  await expect(kenji.getByTestId("waiting").getByRole("listitem")).toContainText("日本語");
  await kenji.getByTestId("waiting").getByRole("link", { name: "Open the preview" }).click();
  await expect(kenji.getByTestId("language-counts")).toContainText(`${Object.keys(JAPANESE).length + 1} of`);
  await expect(kenji.getByTestId("language-preview")).toContainText("ログイン");
  await proof(kenji, "L2-agent-prepared-japanese-waiting");
  await kenji.getByRole("button", { name: "Add this language" }).click();
  await expect(kenji.getByRole("status")).toHaveText("日本語 was added. Choose it under Interface language to use it on this site.");
  await kenji.locator("#language").selectOption({ label: "日本語" });
  await kenji.getByTestId("save-settings").click();
  await expect(kenji.locator("html")).toHaveAttribute("lang", "ja");

  await visitor.goto(co("osaka", "/signin"));
  await expect(visitor.getByRole("heading", { name: "ログイン" })).toBeVisible();
  await expect(visitor.getByRole("button", { name: "コードを送信" })).toBeVisible();
  await proof(visitor, "L2-sign-in-page-in-japanese");
  // The agent can now ask what is left, and nothing else is.
  const rest = await (await request.get(`${base}/language?code=ja`)).json();
  expect(Object.keys(rest.missing).length).toBe(Object.keys(english).length - Object.keys(JAPANESE).length - 1);
  expect(rest.missing["common.sign_in"]).toBeUndefined();

  // Only an admin's connection may: a member's is refused.
  await kenji.goto(co("osaka", "/me/invite"));
  await kenji.locator("main form button").first().click();
  await expect(kenji.locator("body")).toContainText("/join/");
  const invite = (await kenji.locator("body").innerText()).match(/http:\/\/osaka\.localhost:\d+\/join\/[\w-]+/)![0];
  const yui = await (await browser.newContext()).newPage();
  await yui.goto(invite);
  const skip = mark();
  await yui.locator("input[name=email]").fill("yui@example-co.test");
  await yui.locator("form:has(input[name=email]) button").click();
  await yui.locator("input[name=code]").fill(await codeFor("yui@example-co.test", skip));
  await yui.locator("input[name=code]").press("Enter");
  await yui.locator("#name").fill("Yui Tanaka");
  await yui.locator("#field_job_title").fill("Engineer");
  await yui.locator("[data-testid=profile-card] button[type=submit]").click();
  await expect(yui).toHaveURL(/\/community\/s\/hello/);
  await yui.goto(co("osaka", "/me/agents"));
  await yui.locator("#name").fill("reader");
  await yui.locator("main form:has(#name) button[type=submit]").click();
  await expect(yui.locator("body")).toContainText("/agent/");
  const hers = (await yui.locator("body").innerText()).match(/http:\/\/osaka\.localhost:\d+\/agent\/[\w-]+/)![0];
  expect((await request.get(`${hers}/language`)).status()).toBe(403);
  expect((await request.post(`${hers}/prepare`, { data: { kind: "language", code: "ko", entries: {} } })).status()).toBe(403);
});

test("J9 an office's first admin signs in without opening the invitation email, and is taken to their invitation", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  await admin.goto(co("hq", "/platform"));
  await admin.locator("#name").fill("Example Co Berlin");
  await admin.locator("#slug").fill("berlin");
  await admin.locator("#admin_email").fill("greta@example-co.test");
  await admin.getByRole("button", { name: "Create" }).click();
  await expect(admin.getByRole("status")).toContainText("Created Example Co Berlin (berlin.localhost)");

  // Greta never opens the email. She goes to the new site and signs in.
  const greta = await (await browser.newContext({ locale: "en-US" })).newPage();
  await greta.goto(co("berlin", "/signin"));
  await verifyEmail(greta, "greta@example-co.test");
  await expect(greta.getByRole("heading", { name: "Join Example Co Berlin" })).toBeVisible();
  await expect(greta.getByText("Robin Okafor invited you to join.")).toBeVisible();
  const card = greta.getByTestId("profile-card");
  await card.getByLabel("Name").fill("Greta Lang");
  await card.getByLabel("Job title").fill("Office lead");
  await proof(greta, "J9-signed-in-and-taken-to-the-invitation");
  await card.getByRole("button", { name: "Join" }).click();
  await expect(greta).toHaveURL(/\/community\/s\/hello/);
  await expect(greta.getByRole("navigation", { name: "Main navigation" }).getByRole("link", { name: "Admin" })).toBeVisible();
  // Signing in again later is an ordinary sign-in.
  await greta.goto(co("berlin", "/signin"));
  await expect(greta).toHaveURL(/\/community/);

  // An address nobody invited is told so at once, on the page it lands on.
  const stranger = await (await browser.newContext({ locale: "en-US" })).newPage();
  await stranger.goto(co("berlin", "/signin"));
  await verifyEmail(stranger, "stranger@example-co.test");
  await expect(stranger.getByText("stranger@example-co.test has no profile yet.", { exact: false })).toBeVisible();
  await expect(stranger.getByText("Joining is by invitation", { exact: false })).toBeVisible();
  // And the invitation cannot be taken by someone else's address.
  await stranger.goto(co("berlin", "/join/invited-by-email"));
  await expect(stranger.getByTestId("profile-card")).toHaveCount(0);
});

test("J10 the platform admin changes a site after creating it: its name, language and time zone, and who runs it", async ({ browser }) => {
  const admin = await signedIn(browser, "hq", IT);
  await admin.goto(co("hq", "/platform"));
  await admin.locator("#name").fill("Madrid");
  await admin.locator("#slug").fill("madrid");
  await admin.locator("#admin_email").fill("wrong-address@example-co.test");
  await admin.getByRole("button", { name: "Create" }).click();
  await expect(admin.getByRole("status")).toContainText("Created Madrid (madrid.localhost)");

  // The name was too short, the zone was the default, and the first admin's address was mistyped.
  await admin.getByTestId("chapters").getByRole("row").filter({ hasText: "madrid" }).getByRole("link", { name: "Edit" }).click();
  const form = admin.getByTestId("edit-site");
  await expect(form.getByRole("heading")).toHaveText("Edit Madrid");
  await expect(form.getByTestId("invited-admins")).toHaveText("Invited as admin, not joined yet: wrong-address@example-co.test");
  await expect(form).toContainText("Short name: madrid. Type: Office.");
  const since = mark();
  await form.locator("#edit-name").fill("Example Co Madrid");
  await form.locator("#edit-timezone").selectOption("Europe/Madrid");
  await form.locator("#edit-language").selectOption("fr");
  await form.locator("#edit-admin").fill("ines@example-co.test");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByRole("status")).toHaveText("Saved Example Co Madrid. An invitation was emailed to ines@example-co.test.");
  await expect(admin.getByTestId("chapters").getByRole("row").filter({ hasText: "madrid" })).toContainText("Example Co Madrid");
  await proof(admin, "J10-site-edited-in-the-console");
  expect(lastMail("ines@example-co.test", since)?.subject).toBe("You are invited to be an admin of Example Co Madrid");

  // The site itself shows the change at once, in the language it was given.
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto(co("madrid", "/signin"));
  await expect(visitor).toHaveTitle(/Example Co Madrid$/);
  await expect(visitor.getByRole("heading", { name: "Se connecter" })).toBeVisible();

  // Someone who already has a profile becomes an admin at once, and the site's log says who did it.
  await admin.goto(co("hq", "/platform?edit=madrid"));
  await form.locator("#edit-admin").fill("maya@example-co.test");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByRole("status")).toHaveText("Saved Example Co Madrid. Maya Lindqvist is now an admin.");
  await expect(admin.getByTestId("chapters").getByRole("row").filter({ hasText: "madrid" }).getByRole("cell").nth(3)).toHaveText("1");
  const log = await signedIn(browser, "madrid", IT);
  await log.goto(co("madrid", "/admin"));
  await expect(log.getByRole("row").filter({ hasText: "chapter.updated" }).first()).toContainText("Robin Okafor (platform)");
  // A name cannot be emptied.
  await admin.goto(co("hq", "/platform?edit=madrid"));
  await form.locator("#edit-name").fill(" ");
  await form.getByRole("button", { name: "Save" }).click();
  await expect(admin.getByText("A site needs a name.")).toBeVisible();
});

