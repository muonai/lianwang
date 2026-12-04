"use client";
import { shrinkImage } from "@/lib/shrink-image";
import { useTr } from "@/i18n/client";
// Edits a page's blocks. Every block type has a fixed set of fields
// (src/lib/blocks.ts), so this is one generic form, not a layout tool.
import { useState } from "react";
import { BLOCK_DEFS, emptyBlock, type Block, type BlockType, type Field } from "@/lib/blocks";

type Values = Record<string, unknown>;

function ImageField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
  const tr = useTr();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function upload(file: File) {
    setBusy(true);
    setError("");
    try {
      const body = new FormData();
      body.set("file", await shrinkImage(file));
      const res = await fetch("/admin/upload", { method: "POST", body });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? tr("上传失败"));
      onChange(data.url);
    } catch (e) {
      setError(e instanceof Error ? e.message : tr("上传失败"));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-1">
      <div className="flex gap-2">
        <input id={id} className="input" value={value} placeholder={tr("图片地址，或点击右侧上传")} onChange={(e) => onChange(e.target.value)} />
        <label className="btn btn-ghost btn-sm shrink-0">
          {busy ? tr("上传中") : tr("上传")}
          <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" hidden onChange={(e) => e.target.files?.[0] && upload(e.target.files[0])} />
        </label>
      </div>
      {error && <div className="text-sm" style={{ color: "#8f2020" }}>{error}</div>}
    </div>
  );
}

function FieldInput({ field, value, onChange, id }: { field: Field; value: unknown; onChange: (v: unknown) => void; id: string }) {
  const tr = useTr();
  if (field.kind === "list") {
    const items = (Array.isArray(value) ? value : []) as Values[];
    const set = (i: number, key: string, v: unknown) => onChange(items.map((it, j) => (j === i ? { ...it, [key]: v } : it)));
    return (
      <div className="grid gap-2">
        {items.map((item, i) => (
          <div key={i} className="rounded-lg border p-3 grid gap-2 sm:grid-cols-2" style={{ borderColor: "var(--line)" }}>
            {field.fields!.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`${id}-${i}-${f.key}`}>{tr(f.label)}</label>
                <FieldInput field={f} value={item[f.key]} onChange={(v) => set(i, f.key, v)} id={`${id}-${i}-${f.key}`} />
              </div>
            ))}
            <div className="sm:col-span-2 flex gap-2">
              <button type="button" className="btn btn-sm btn-ghost" disabled={i === 0} onClick={() => onChange(items.map((it, j) => (j === i - 1 ? items[i] : j === i ? items[i - 1] : it)))}>{tr("上移")}</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => onChange(items.filter((_, j) => j !== i))}>{tr("删除")}{tr(field.itemLabel ?? "")}</button>
            </div>
          </div>
        ))}
        <div>
          <button type="button" className="btn btn-sm btn-ghost" onClick={() => onChange([...items, Object.fromEntries(field.fields!.map((f) => [f.key, ""]))])}>
            {tr("添加")}{tr(field.itemLabel ?? "")}
          </button>
        </div>
      </div>
    );
  }
  const v = value === undefined || value === null ? "" : String(value);
  if (field.kind === "image") return <ImageField id={id} value={v} onChange={onChange} />;
  if (field.kind === "textarea" || field.kind === "markdown") {
    return <textarea id={id} className="textarea" style={field.kind === "markdown" ? { minHeight: "14rem" } : undefined} value={v} onChange={(e) => onChange(e.target.value)} />;
  }
  return <input id={id} className="input" type={field.kind === "number" ? "number" : "text"} value={v} onChange={(e) => onChange(e.target.value)} />;
}

export function BlockEditor({ initial }: { initial: Block[] }) {
  const tr = useTr();
  const [blocks, setBlocks] = useState<Block[]>(initial);
  const [adding, setAdding] = useState<BlockType>("text");
  const update = (i: number, key: string, v: unknown) => setBlocks(blocks.map((b, j) => (j === i ? ({ ...b, [key]: v } as Block) : b)));
  const move = (i: number, d: number) => {
    const next = [...blocks];
    [next[i], next[i + d]] = [next[i + d], next[i]];
    setBlocks(next);
  };
  return (
    <div className="grid gap-4">
      <input type="hidden" name="blocks" value={JSON.stringify(blocks)} />
      {blocks.map((block, i) => {
        const def = BLOCK_DEFS[block.type];
        return (
          <fieldset key={i} className="card grid gap-3" data-block={block.type}>
            <legend className="font-bold px-1">{i + 1}. {tr(def.label)}</legend>
            {def.fields.map((f) => (
              <div key={f.key}>
                <label className="label" htmlFor={`b${i}-${f.key}`}>{tr(f.label)}</label>
                <FieldInput field={f} value={(block as Values)[f.key]} onChange={(v) => update(i, f.key, v)} id={`b${i}-${f.key}`} />
              </div>
            ))}
            <div className="flex gap-2">
              <button type="button" className="btn btn-sm btn-ghost" disabled={i === 0} onClick={() => move(i, -1)}>{tr("上移")}</button>
              <button type="button" className="btn btn-sm btn-ghost" disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>{tr("下移")}</button>
              <button type="button" className="btn btn-sm btn-danger" onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}>{tr("删除这一块")}</button>
            </div>
          </fieldset>
        );
      })}
      <div className="flex flex-wrap items-center gap-2">
        <select className="select !w-auto" value={adding} onChange={(e) => setAdding(e.target.value as BlockType)} aria-label={tr("内容块类型")}>
          {(Object.keys(BLOCK_DEFS) as BlockType[]).map((t) => (
            <option key={t} value={t}>{tr(BLOCK_DEFS[t].label)}{tr("：")}{tr(BLOCK_DEFS[t].hint)}</option>
          ))}
        </select>
        <button type="button" className="btn btn-ghost" onClick={() => setBlocks([...blocks, emptyBlock(adding)])}>{tr("添加内容块")}</button>
      </div>
    </div>
  );
}
