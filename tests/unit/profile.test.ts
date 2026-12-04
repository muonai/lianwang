import { describe, expect, it } from "vitest";
import { cleanProfile } from "@/lib/profile";
import { siteFacts } from "@/lib/site-draft";
import { htmlToText, isFetchable, isPrivateAddress } from "@/lib/fetch-page";

describe("profile clean-up", () => {
  it("rejects impossible years and unsafe links", () => {
    const p = cleanProfile({ name: " 张三 ", admission_year: "1800", link_url: "javascript:alert(1)", tags: "湾区，工程师, 湾区" });
    expect(p).toMatchObject({ name: "张三", admission_year: null, link_url: "", tags: ["湾区", "工程师"] });
  });

  it("keeps a plausible WeChat ID and drops anything else", () => {
    expect(cleanProfile({ wechat_id: " zhangsan_08 " }).wechat_id).toBe("zhangsan_08");
    expect(cleanProfile({ wechat_id: "<script>" }).wechat_id).toBe("");
    expect(cleanProfile({}).wechat_id).toBe("");
  });

  it("accepts a year typed as text", () => {
    expect(cleanProfile({ admission_year: "2008" }).admission_year).toBe(2008);
  });
});

describe("site draft facts", () => {
  it("picks out officers and links", () => {
    const f = siteFacts("示例大学医学院湾区校友会成立于2010年。\n会长：张三；秘书长：李四\n活动报名 https://lu.ma/med");
    expect(f.leaders).toEqual([{ title: "会长", name: "张三" }, { title: "秘书长", name: "李四" }]);
    expect(f.lumaUrl).toBe("https://lu.ma/med");
    expect(f.about).toContain("成立于2010年");
  });
});

describe("fetching a personal site safely", () => {
  it("knows internal addresses", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "192.168.1.1", "169.254.169.254", "::1", "fd00::1", "::ffff:10.0.0.1"]) expect(isPrivateAddress(ip)).toBe(true);
    for (const ip of ["8.8.8.8", "172.32.0.1", "2606:4700::1"]) expect(isPrivateAddress(ip)).toBe(false);
  });

  it("refuses internal hosts, odd schemes, odd ports and LinkedIn", async () => {
    for (const url of ["http://localhost/", "http://127.0.0.1/", "http://169.254.169.254/latest", "file:///etc/passwd", "http://example.com:8080/", "https://www.linkedin.com/in/someone", "http://user:pw@example.com/", "not a url"]) {
      expect(await isFetchable(url)).toBeNull();
    }
  });

  it("strips markup and scripts", () => {
    expect(htmlToText("<html><head><title>x</title></head><body><script>bad()</script><p>你好 &amp; 欢迎</p></body></html>")).toBe("你好 & 欢迎");
  });
});
