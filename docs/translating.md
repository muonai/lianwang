# Translating

The interface text of each language is one file in `src/i18n/locales/`. English (`en.json`) is the
default: every key is defined there, and a key missing from another language is shown in English.

Only the interface is translated: menus, buttons, labels, notices and emails. What admins and
members write (pages, posts, events, names) is shown as written, in every language.

## Add a language

1. Copy `src/i18n/locales/en.json` to `<code>.json`, using the language's code (`fr`, `ja`, `pt-BR`).
2. Translate the values. Leave the keys alone.
3. Add one line to `src/i18n/locales/index.ts` with the language's own name and its locale, which
   is used for dates and plural rules.
4. Run `npm run i18n:check`. It fails until the file has exactly the keys of `en.json`.

The language then appears in the language choice of every site and of the installation.

An AI assistant does step 2 well: give it `en.json` and the notes below, and ask for the whole
file back. Have someone who speaks the language read the result on the running site.

## What is in a value

| You see | It means | What to do |
|---|---|---|
| `{0}`, `{1}` | A value the screen fills in: a name, a number, a date | Keep it, and move it to where it belongs in your sentence |
| `{member}`, `{members}`, `{chapter}`, `{chapters}`, `{community}` | The installation's own words. An alumni network says alumnus and chapter; a club may say member and branch | Keep them. Do not write the word itself |
| `{Member}`, `{Chapter}` ... | The same word with a capital letter | Use it where your language capitalises |
| A value that starts or ends with a space | A fragment placed beside a name or number | Keep the space if your language needs one there |
| `[Square-bracket headings]` in long values | Instructions a person copies to their AI assistant | Translate them like any other text |

## Counts

Every entry is [ICU MessageFormat](https://unicode-org.github.io/icu/userguide/format_parse/messages/),
the format most translation tools and AI assistants already know. An entry that depends on a
count holds all its forms:

```
"community.replies": "{0, plural, =0 {No replies yet} one {# reply} other {# replies}}"
```

`=0` is the exact case for none. `one`, `two`, `few`, `many`, `other` are your language's own
categories; use the ones it has, and always `other`. `#` is the number. A language with one
form for every count writes only `other`.

`npm run i18n:check` tells you, entry by entry, what is wrong: a value the English text does
not have, one it has and yours leaves out, or a plural form your language does not use.

## Change or add text

Add the key to **every** file in `locales/`, with a real translation where you can and the English
text where you cannot. Keys are lower-case, `area.what_it_says`. Never write screen text in the code.

## Not supported yet

Languages written right to left. The layout assumes left to right.

## Whole sentences, and the installation's words

- Every entry is a whole phrase or sentence. The code never glues two entries together, so
  word order is yours to choose: put `{0}` and `{1}` wherever your grammar wants them. A link
  inside a sentence is a value too. An entry may not begin or end with a space.
- The `term.*` entries are your language's default words for a member, several members, a
  chapter, several chapters and the community. The platform settings ask an installation only for
  the words your file really uses: a language with one form for one and many never writes
  `{members}`, and is never asked for it.
- Lists of names are joined by the language's own rules (`Intl.ListFormat`); do not add entries
  for commas or full stops.
