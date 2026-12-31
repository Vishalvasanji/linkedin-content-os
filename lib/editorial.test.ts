import {afterEach, describe, expect, it, vi} from "vitest";
import {applyCorrections,basicProof,mediaReceipt,matchesMedia} from "./editorial";
import type {ContentItem} from "./types";

afterEach(()=>vi.unstubAllEnvs());
describe("Editorial review",()=>{
  it("fixes mechanics and protects quotes and URLs",()=>{
    const input='I want them check teh file.\n\n“Teh budget is $25.” https://example.org/teh';
    expect(basicProof(input)).toBe('I want them to check the file.\n\n“Teh budget is $25.” https://example.org/teh');
    expect(basicProof('See if detects the error.')).toBe('See if it detects the error.');
  });
  it("rejects changes to figures, protected terms and quotations",()=>{
    const s='Tihs may cost $75. “That is final.”';
    expect(applyCorrections(s,[{from:'Tihs',to:'This'},{from:'may',to:'will'},
      {from:'$75',to:'$700'},{from:'final',to:'temporary'}])).toBe('This may cost $75. “That is final.”');
  });
  it("requires the same version, copy, post and graphic",()=>{
    vi.stubEnv("CONTENT_INDEX_SECRET","test-only");
    const p={fileId:"sample",updatedAt:"v1",finalPost:"Test"} as ContentItem;
    const hash="a".repeat(64),proof=mediaReceipt(p,hash);
    expect(matchesMedia(p,hash,proof)).toBe(true);
    expect(matchesMedia(p,hash,null)).toBe(false);
    expect(matchesMedia(p,"b".repeat(64),proof)).toBe(false);
    for(const delta of [{fileId:"other"},{updatedAt:"v2"},{finalPost:"Test!"}])
      expect(matchesMedia({...p,...delta},hash,proof)).toBe(false);
  });
});
