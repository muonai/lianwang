import { tr, locale } from "@/i18n";
/* eslint-disable @next/next/no-img-element */
import type { Block } from "@/lib/blocks";
import { listEvents, listPosts } from "@/lib/site";
import { eventDate } from "@/lib/community";
import { Markdown } from "./Markdown";

const dateFmt = () => new Intl.DateTimeFormat(locale(), { dateStyle: "long", timeZone: "America/Los_Angeles" });

function Heading({ children }: { children: string }) {
  if (!children) return null;
  return <h2 className="text-xl font-bold mb-4" style={{ color: "var(--brand)" }}>{children}</h2>;
}

async function BlockView({ block, chapterId }: { block: Block; chapterId: string }) {
  switch (block.type) {
    case "hero":
      return (
        <section className="rounded-xl overflow-hidden text-white" style={{ background: "var(--brand)" }}>
          {block.image && <img src={block.image} alt="" className="w-full max-h-72 object-cover" />}
          <div className="px-6 py-10 sm:px-10">
            <h1 className="text-3xl sm:text-4xl font-bold leading-tight">{block.title}</h1>
            {block.subtitle && <p className="mt-3 text-lg opacity-90 max-w-2xl">{block.subtitle}</p>}
          </div>
        </section>
      );
    case "text":
      return (
        <section>
          <Heading>{block.heading}</Heading>
          <Markdown>{block.markdown}</Markdown>
        </section>
      );
    case "image":
      if (!block.src) return null;
      return (
        <figure>
          {/* Centred at its own size, never stretched: a wide photo fills the column, an emblem stays an emblem. */}
          <img src={block.src} alt={block.alt} className="mx-auto block w-auto max-w-full max-h-[28rem] rounded-lg" />
          {block.caption && <figcaption className="muted text-sm mt-2 text-center">{block.caption}</figcaption>}
        </figure>
      );
    case "leaders":
      return (
        <section>
          <Heading>{block.heading}</Heading>
          {block.people.length === 0 ? (
            <p className="muted">{tr("名单待补充。")}</p>
          ) : (
            <ul className="grid gap-3 grid-cols-2 sm:grid-cols-3 md:grid-cols-4" data-testid="leaders">
              {block.people.map((p, i) => (
                <li key={i} className="card !p-4 text-center">
                  <div className="font-semibold text-lg">
                    {p.link ? <a href={p.link} target="_blank" rel="noopener noreferrer">{p.name}</a> : p.name}
                  </div>
                  <div className="muted text-sm">{[p.title, p.year].filter(Boolean).join(" · ")}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    case "events": {
      const events = await listEvents(chapterId, block.limit);
      return (
        <section>
          <Heading>{block.heading}</Heading>
          {events.length === 0 ? (
            <p className="muted">{tr("暂无活动，敬请期待。")}</p>
          ) : (
            <ul className="grid gap-3">
              {events.map((e) => (
                <li key={e.id} className="card !p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <a className="font-semibold" href={`/events/${e.id}`}>{e.title}</a>
                    <div className="muted text-sm">{eventDate(e.starts_at, e.timezone).full}{e.location ? ` · ${e.location}` : ""}</div>
                    {e.summary && <p className="text-sm mt-1">{e.summary}</p>}
                  </div>
                  {e.luma_url && <a className="btn btn-sm" href={e.luma_url} target="_blank" rel="noopener noreferrer">{tr("报名")}</a>}
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    }
    case "posts": {
      const posts = await listPosts(chapterId, block.limit);
      return (
        <section>
          <Heading>{block.heading}</Heading>
          {posts.length === 0 ? (
            <p className="muted">{tr("暂无消息。")}</p>
          ) : (
            <ul className="grid gap-3">
              {posts.map((p) => (
                <li key={p.id} className="card !p-4">
                  <a className="font-semibold" href={p.external_url || `/news/${p.id}`} {...(p.external_url ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                    {p.title}
                  </a>
                  <div className="muted text-sm">{dateFmt().format(p.published_at)}{p.external_url ? tr(" · 公众号文章") : ""}</div>
                  {p.summary && <p className="text-sm mt-1">{p.summary}</p>}
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    }
    case "wechat":
      return (
        <section>
          <Heading>{block.heading}</Heading>
          {block.groups.length === 0 ? (
            <p className="muted">{tr("微信群二维码待补充，请联系校友会理事。")}</p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
              {block.groups.map((g, i) => (
                <li key={i} className="card text-center">
                  {g.qr && <img src={g.qr} alt={tr("{0} 二维码", [g.name])} className="mx-auto w-40 h-40 object-contain" />}
                  <div className="font-semibold mt-2">{g.name}</div>
                  {g.description && <div className="muted text-sm">{g.description}</div>}
                </li>
              ))}
            </ul>
          )}
        </section>
      );
    case "donate":
      return (
        <section className="card">
          <Heading>{block.heading}</Heading>
          {block.markdown && <Markdown>{block.markdown}</Markdown>}
          {block.buttonUrl && (
            <a className="btn mt-2" href={block.buttonUrl} target="_blank" rel="noopener noreferrer">
              {block.buttonLabel || tr("前往捐助")}
            </a>
          )}
        </section>
      );
    case "links":
      return (
        <section>
          <Heading>{block.heading}</Heading>
          <ul className="grid gap-2">
            {block.items.filter((l) => l.url).map((l, i) => (
              <li key={i}><a href={l.url} target="_blank" rel="noopener noreferrer">{l.label || l.url}</a></li>
            ))}
          </ul>
        </section>
      );
    case "gallery":
      return (
        <section>
          <Heading>{block.heading}</Heading>
          <div className="grid gap-3 grid-cols-2 md:grid-cols-3">
            {block.images.filter((im) => im.src).map((im, i) => (
              <img key={i} src={im.src} alt={im.alt} className="w-full h-44 object-cover rounded-lg" />
            ))}
          </div>
        </section>
      );
  }
}

export function Blocks({ blocks, chapterId }: { blocks: Block[]; chapterId: string }) {
  return (
    <div className="grid gap-10">
      {blocks.map((block, i) => (
        <BlockView key={i} block={block} chapterId={chapterId} />
      ))}
    </div>
  );
}
