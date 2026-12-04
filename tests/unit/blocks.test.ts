import { describe, expect, it } from "vitest";
import { blocksSchema, emptyBlock, parseBlocks, slugSchema, BLOCK_DEFS, type BlockType } from "@/lib/blocks";
import { templatePages } from "@/lib/templates";

describe("page blocks", () => {
  it("drops links that are not http(s) or a path on this site", () => {
    const [b] = blocksSchema.parse([{ type: "donate", buttonUrl: "javascript:alert(1)", buttonLabel: "x" }]);
    expect(b).toMatchObject({ type: "donate", buttonUrl: "" });
    const [ok] = blocksSchema.parse([{ type: "image", src: "/files/abc.png" }]);
    expect(ok).toMatchObject({ src: "/files/abc.png" });
  });

  it("can create an empty block of every type, each with editor fields", () => {
    for (const type of Object.keys(BLOCK_DEFS) as BlockType[]) {
      expect(emptyBlock(type).type).toBe(type);
      expect(BLOCK_DEFS[type].fields.length).toBeGreaterThan(0);
    }
  });

  it("skips stored blocks that no longer validate instead of failing the page", () => {
    expect(parseBlocks([{ type: "text", markdown: "ok" }, { type: "unknown" }, "junk"])).toHaveLength(1);
    expect(parseBlocks("not a list")).toEqual([]);
  });

  it("accepts Chinese page addresses and rejects paths and spaces", () => {
    expect(slugSchema.safeParse("理事会成员").success).toBe(true);
    expect(slugSchema.safeParse("a/b").success).toBe(false);
    expect(slugSchema.safeParse("a b").success).toBe(false);
  });
});

describe("templates", () => {
  it("quick is one page; standard is several; both validate", () => {
    const quick = templatePages("quick", { name: "测试校友会" });
    const standard = templatePages("standard", { name: "测试校友会", leaders: [{ name: "张三", title: "会长" }] });
    expect(quick.pages).toHaveLength(1);
    expect(standard.pages.length).toBeGreaterThan(1);
    for (const p of [...quick.pages, ...standard.pages]) expect(blocksSchema.safeParse(p.blocks).success).toBe(true);
    expect(JSON.stringify(standard.pages)).toContain("张三");
  });
});
