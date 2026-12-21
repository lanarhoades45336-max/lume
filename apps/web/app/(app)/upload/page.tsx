import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Uploader } from "@/components/Uploader";
import { readAccessToken } from "@/lib/session";

export const metadata: Metadata = { title: "Create" };

export default async function UploadPage() {
  const token = await readAccessToken();
  if (!token) redirect("/login");

  return (
    <div className="feed">
      <header className="page-head">
        <div>
          <p className="page-kicker">Create</p>
          <h1 className="page-title">Share a photo or film</h1>
        </div>
      </header>
      <div className="card" style={{ padding: 20 }}>
        <Uploader />
      </div>
      <p className="muted" style={{ fontSize: 13 }}>
        Video is transcoded to adaptive HLS (360p/540p/720p/1080p) with a poster frame, thumbhash
        placeholder and storyboard preview.
      </p>
    </div>
  );
}
