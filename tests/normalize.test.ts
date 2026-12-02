import {describe,expect,it} from "vitest";
import {canonicalUrl,inWindow,wordCount,isValidIsoDate} from "../src/lib/normalize";
import {isPublicAddress,isDirectYouTubeVideo,extractPublishedDate} from "../src/lib/safe-fetch";
import {eventPageHasProof} from "../src/lib/event-proof";
describe("editorial normalization",()=>{
 it("canonicalizes tracking params",()=>expect(canonicalUrl("https://example.com/story/?utm_source=x#top")).toBe("https://example.com/story"));
 it("rejects unsafe URLs",()=>expect(canonicalUrl("http://127.0.0.1/private")).toBeNull());
 it("counts words across whitespace",()=>expect(wordCount("uma  revista\n pessoal")).toBe(3));
 it("rejects future timestamps",()=>{const now=Date.parse("2026-12-01T12:00:00Z");expect(inWindow("2026-12-01T12:01:00Z","news",now)).toBe(false);});
 it("enforces publication windows",()=>{const now=Date.parse("2026-12-01T12:00:00Z");expect(inWindow("2026-11-30T12:00:00Z","news",now)).toBe(true);expect(inWindow("2026-11-20T12:00:00Z","news",now)).toBe(false);});
 it("validates calendar dates",()=>{expect(isValidIsoDate("2026-12-01")).toBe(true);expect(isValidIsoDate("2026-02-30")).toBe(false);});
});
describe("safe URL validation",()=>{
 it("rejects private and reserved address ranges",()=>{expect(isPublicAddress("10.0.0.1")).toBe(false);expect(isPublicAddress("127.0.0.1")).toBe(false);expect(isPublicAddress("169.254.1.2")).toBe(false);expect(isPublicAddress("192.168.0.1")).toBe(false);expect(isPublicAddress("8.8.8.8")).toBe(true);});
 it("allows direct YouTube watch URLs only",()=>{expect(isDirectYouTubeVideo("https://www.youtube.com/watch?v=abc")).toBe(true);expect(isDirectYouTubeVideo("https://youtube.com/shorts/abc")).toBe(false);expect(isDirectYouTubeVideo("https://youtube.com/playlist?list=abc")).toBe(false);});
 it("extracts page publication metadata",()=>{expect(extractPublishedDate('<meta property="article:published_time" content="2026-12-01T10:30:00Z">')).toBe("2026-12-01T10:30:00.000Z");});
});

describe("cultural event page verification",()=>{
 it("requires date, title and venue evidence on the page",()=>{
  const html='<h1>Exposição Imaginária</h1><p>12/12/2026, MARGS</p>';
  expect(eventPageHasProof(html,{title:"Exposição Imaginária",starts_on:"2026-12-12",venue:"MARGS"})).toBe(true);
  expect(eventPageHasProof("<h1>Exposição Imaginária</h1>",{title:"Exposição Imaginária",starts_on:"2026-12-12",venue:"MARGS"})).toBe(false);
 });
});
