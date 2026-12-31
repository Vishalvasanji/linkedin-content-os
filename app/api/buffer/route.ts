import {requireCurrent} from "@/lib/graphic-store";
import { createHash } from "node:crypto";
import { matchesMedia } from "@/lib/editorial";
import { failure, success } from "@/lib/api";
import { indexRead } from "@/lib/index-store";
import { ConnectorError } from "@/lib/connector";
import { profile, checkExisting, createDraft, upload } from "@/lib/buffer";

export const dynamic = "force-dynamic";
export const maxDuration = 90;

export async function GET() {
  try {
    const channel = await profile();
    return success({connected:true, name:channel.name, service:channel.service});
  } catch (error) { return failure(error); }
}

const inProgress = new Set<string>();
export async function POST(request: Request) {
  try {
    if (request.headers.get("origin") !== new URL(request.url).origin ||
        request.headers.get("x-review-action") !== "save-buffer-draft")
      throw new ConnectorError("Send from the review page.",403,"INVALID_ORIGIN");
    if (!request.headers.get("content-type")?.startsWith("multipart/form-data") ||
        Number(request.headers.get("content-length")) > 4200000)
      throw new ConnectorError("Use the review form with one graphic up to 4 MB.",400,"INVALID_FORM");

    const form = await request.formData();
    const fileId = form.get("fileId"), version = form.get("version"), rawText = form.get("text");
    // Browser multipart encoding turns textarea LF into CRLF. Restore Drive's
    // line endings before validating length, comparing or handing off text.
    const text = typeof rawText === "string" ? rawText.replace(/\r\n?/g, "\n") : rawText;
    const graphic = form.get("graphic"), source = form.get("source");
    if (form.get("approval") !== "final" || typeof fileId !== "string" || !fileId || fileId.length>256 ||
        typeof version !== "string" || !version || version.startsWith("1970") || version.length>256 ||
        typeof text !== "string" || !text.trim() || text.length>3000 ||
        /^(status|content id|primary pillar|proposed publication|media concept|agent.?s? notes|final written post|review package|research, fact check|source links)\s*[:—-]/im.test(text) ||
        source!=="sheet" ||
        !(graphic instanceof File) || graphic.size<1 || graphic.size>4000000 ||
        form.getAll("graphic").length!==1)
      throw new ConnectorError("Review and approve the complete post first.",400,"INVALID_DRAFT");

    if (inProgress.has(fileId)) throw new ConnectorError("A send is in progress.",409,"IN_PROGRESS");
    inProgress.add(fileId);
    try {
      const digest=createHash("sha256").update(new Uint8Array(await graphic.arrayBuffer())).digest("hex");
      async function verifyApproval() {
        const current=await indexRead(String(fileId));
        if (current.status!=="Approved" || current.updatedAt!==version || current.finalPost!==text)
          throw new ConnectorError("Sheet copy changed. Refresh and check approval again.",409,"STALE_DRAFT");
        if(!matchesMedia(current,digest,form.get("mediaReceipt")))
          throw new ConnectorError("Review and approve this graphic first.",409,"MEDIA_REQUIRED");
        await requireCurrent(current,digest);
      }
      await verifyApproval();
      const channel = await profile();
      await checkExisting(channel,text);
      const asset = await upload(graphic,channel.organizationId);
      await verifyApproval();
      return success(await createDraft(channel,text,asset),201);
    } finally { inProgress.delete(fileId); }
  } catch (error) { return failure(error); }
}
