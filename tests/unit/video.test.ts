import { describe, expect, it } from "vitest";
import { linkBareUrls, videoEmbedUrl } from "@/lib/video";

describe("video links", () => {
  it("turns the usual shapes of a video address into its player", () => {
    const yt = "https://www.youtube-nocookie.com/embed/jNQXAC9IVRw";
    for (const href of ["https://www.youtube.com/watch?v=jNQXAC9IVRw", "https://youtu.be/jNQXAC9IVRw?t=5", "https://m.youtube.com/watch?v=jNQXAC9IVRw&list=x", "https://www.youtube.com/shorts/jNQXAC9IVRw", "https://youtube.com/live/jNQXAC9IVRw"]) {
      expect(videoEmbedUrl(href)).toBe(yt);
    }
    expect(videoEmbedUrl("https://www.bilibili.com/video/BV1GJ411x7h7/?spm=1")).toBe("https://player.bilibili.com/player.html?bvid=BV1GJ411x7h7&autoplay=0");
    expect(videoEmbedUrl("https://vimeo.com/76979871")).toBe("https://player.vimeo.com/video/76979871");
  });

  it("embeds nothing else", () => {
    for (const href of ["https://example.org/watch?v=jNQXAC9IVRw", "https://youtube.com.evil.example/watch?v=jNQXAC9IVRw", "https://www.youtube.com/watch?v=short", "https://www.youtube.com/watch?v=jNQXAC9IVRw\"><script>", "javascript:alert(1)", "https://b23.tv/abc", "not a url"]) {
      expect(videoEmbedUrl(href)).toBeNull();
    }
  });

  it("links pasted addresses and leaves written links alone", () => {
    expect(linkBareUrls("看这个 https://example.org/a?b=1。很好")).toBe("看这个 <https://example.org/a?b=1>。很好");
    expect(linkBareUrls("https://youtu.be/jNQXAC9IVRw")).toBe("<https://youtu.be/jNQXAC9IVRw>");
    expect(linkBareUrls("See https://example.org/x.")).toBe("See <https://example.org/x>.");
    expect(linkBareUrls("[报名](https://lu.ma/x) and <https://example.org>")).toBe("[报名](https://lu.ma/x) and <https://example.org>");
  });
});
