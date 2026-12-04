"use client";
import { shrinkImage } from "@/lib/shrink-image";
import { useTr } from "@/i18n/client";
import { msg } from "@/i18n/core";
/* eslint-disable @next/next/no-img-element */
import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Icon } from "@/components/ui";

type Audience = "network" | "chapter";
type SpaceOption = { slug: string; name: string; withTitle: boolean; maxAudience: Audience; defaultAudience: Audience; labels?: readonly string[]; groups?: { id: string; title: string }[] };

const LINE: Record<Audience, string> = { network: msg("各地校友都能看到和回复"), chapter: msg("仅本会成员能看到和回复") };

function Submit({ label }: { label: string }) {
  const tr = useTr();
  const { pending } = useFormStatus();
  return <button className="btn" type="submit" disabled={pending}>{pending ? tr("发布中") : label}</button>;
}

/** The "start a post" box. Collapsed to one line until the member clicks it. */
export function Composer(props: {
  action: (form: FormData) => void | Promise<void>;
  spaces: SpaceOption[];
  back: string;
  avatar: React.ReactNode;
  initialBody?: string;
  startOpen?: boolean;
  /** On a group's page: every post made here belongs to that group. */
  group?: { id: string; title: string };
}) {
  const tr = useTr();
  const [open, setOpen] = useState(Boolean(props.startOpen));
  const [slug, setSlug] = useState(props.spaces[0]?.slug ?? "");
  const [images, setImages] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const space = props.spaces.find((s) => s.slug === slug);
  // In 兴趣小组 the box creates a group, and says so.
  const creatingGroup = slug === "groups";
  // The space decides the default and the widest audience; the writer can only narrow it.
  const [chosen, setChosen] = useState<Record<string, Audience>>({});
  const audience: Audience = space?.maxAudience === "network" ? (chosen[slug] ?? space.defaultAudience) : "chapter";

  async function addPhotos(files: FileList) {
    setBusy(true);
    setError("");
    try {
      const next = [...images];
      for (const file of [...files].slice(0, 4 - images.length)) {
        const body = new FormData();
        body.set("file", await shrinkImage(file));
        const res = await fetch("/community/upload", { method: "POST", body });
        const data = (await res.json()) as { url?: string; error?: string };
        if (!res.ok || !data.url) throw new Error(data.error ?? tr("上传失败"));
        next.push(data.url);
      }
      setImages(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("上传失败"));
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button type="button" className="composer-trigger" onClick={() => setOpen(true)}>
        {props.avatar}
        <span>{props.group ? tr("在这个小组发帖…") : creatingGroup ? tr("创建一个小组…") : tr("发个帖子…")}</span>
      </button>
    );
  }
  return (
    <form action={props.action} className="card grid gap-3" data-testid="composer">
      <input type="hidden" name="back" value={props.back} />
      <input type="hidden" name="images" value={JSON.stringify(images)} />
      {props.spaces.length > 1 ? (
        <div className="flex items-center gap-2 text-sm">
          <label className="muted" htmlFor="composer-space">{tr("发到")}</label>
          <select id="composer-space" name="space" className="select !w-auto !py-1" value={slug} onChange={(e) => setSlug(e.target.value)}>
            {props.spaces.map((s) => <option key={s.slug} value={s.slug}>{s.name}</option>)}
          </select>
        </div>
      ) : (
        <input type="hidden" name="space" value={slug} />
      )}
      <input type="hidden" name="audience" value={audience} />
      {space?.labels && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="muted" htmlFor="composer-label">{tr("类型")}</label>
          <select id="composer-label" name="label" className="select !w-auto !py-1" defaultValue="">
            <option value="">{tr("不选")}</option>
            {space.labels.map((l) => <option key={l} value={l}>{tr(l)}</option>)}
          </select>
        </div>
      )}
      {props.group ? (
        <input type="hidden" name="group" value={props.group.id} />
      ) : space?.groups && space.groups.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="muted" htmlFor="composer-group">{tr("小组")}</label>
          <select id="composer-group" name="group" className="select !w-auto !py-1" defaultValue="">
            <option value="">{tr("不选")}</option>
            {space.groups.map((g) => <option key={g.id} value={g.id}>{g.title}</option>)}
          </select>
        </div>
      )}
      {space?.withTitle && <input name="title" className="input font-semibold" placeholder={creatingGroup ? tr("小组名称") : tr("标题")} aria-label={creatingGroup ? tr("小组名称") : tr("标题")} maxLength={100} required />}
      <textarea name="body" className="textarea" placeholder={creatingGroup ? tr("介绍一下这个小组：做什么、谁在组织、怎么加入。可以附上微信群二维码。") : tr("想和校友们说点什么？")} aria-label={creatingGroup ? tr("小组介绍") : tr("正文")} defaultValue={props.initialBody} maxLength={5000} required autoFocus />
      {images.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {images.map((src) => (
            <div key={src} className="relative">
              <img src={src} alt="" className="h-20 w-20 rounded-lg object-cover border" style={{ borderColor: "var(--line)" }} />
              <button type="button" aria-label={tr("移除照片")} className="absolute -top-2 -right-2 h-6 w-6 rounded-full bg-white border text-sm leading-none" style={{ borderColor: "var(--line)" }} onClick={() => setImages(images.filter((i) => i !== src))}>×</button>
            </div>
          ))}
        </div>
      )}
      {error && <div className="text-sm" role="alert" style={{ color: "#8f2020" }}>{error}</div>}
      <p className="muted text-xs">{tr("可以上传照片和动图。视频请粘贴 YouTube、哔哩哔哩或 Vimeo 的链接，会直接在帖子里播放。")}</p>
      <div className="flex flex-wrap items-center gap-x-2 text-sm muted" data-testid="audience-line">
        <Icon name={audience === "network" ? "globe" : "lock"} size={15} />
        <span>{tr(LINE[audience])}</span>
        {space?.maxAudience === "network" && (
          <button type="button" className="underline" style={{ color: "var(--brand)" }} onClick={() => setChosen({ ...chosen, [slug]: audience === "network" ? "chapter" : "network" })}>
            {tr("更改")}
          </button>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <label className={`btn btn-ghost btn-sm ${images.length >= 4 ? "opacity-50 pointer-events-none" : ""}`}>
          <Icon name="photo" size={16} />
          {busy ? tr("上传中") : tr("照片{0}", [images.length ? `（${images.length}/4）` : ""])}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" multiple hidden onChange={(e) => e.target.files?.length && addPhotos(e.target.files)} />
        </label>
        <div className="flex gap-2">
          <button type="button" className="btn btn-ghost" onClick={() => setOpen(false)}>{tr("取消")}</button>
          <Submit label={creatingGroup ? tr("创建小组") : tr("发布")} />
        </div>
      </div>
    </form>
  );
}
