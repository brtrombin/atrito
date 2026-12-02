import {describe,expect,it} from "vitest";
import {canonicalUrl,inWindow,wordCount} from "../src/lib/normalize";
describe("editorial normalization",()=>{
 it("canonicalizes tracking params",()=>expect(canonicalUrl("https://example.com/story/?utm_source=x#top")).toBe("https://example.com/story"));
 it("rejects unsafe URLs",()=>expect(canonicalUrl("http://127.0.0.1/private")).toBeNull());
 it("counts words across whitespace",()=>expect(wordCount("uma  revista\n pessoal")).toBe(3));
 it("enforces publication windows",()=>{const now=Date.parse("2026-12-01T12:00:00Z");expect(inWindow("2026-11-30T12:00:00Z","news",now)).toBe(true);expect(inWindow("2026-11-20T12:00:00Z","news",now)).toBe(false);});
});
