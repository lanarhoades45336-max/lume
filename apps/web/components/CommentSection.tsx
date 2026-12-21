"use client";

import type { Comment, Page } from "@lume/shared";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";
import { timeAgo } from "@/lib/format";
import { Avatar } from "./Avatar";

type Props = { postId: string; signedIn: boolean };

export function CommentSection({ postId, signedIn }: Props) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api<Page<Comment>>(`/v1/posts/${postId}/comments`)
      .then((page) => {
        if (alive) setComments(page.items);
      })
      .catch(() => {
        if (alive) setError("Comments could not be loaded.");
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [postId]);

  async function submit(event: React.FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    const text = body.trim();
    if (!text) return;
    setSending(true);
    setError(null);
    try {
      const comment = await api<Comment>(`/v1/posts/${postId}/comments`, {
        method: "POST",
        body: JSON.stringify({ body: text }),
      });
      setComments((current) => [comment, ...current]);
      setBody("");
    } catch {
      setError("That comment could not be posted.");
    } finally {
      setSending(false);
    }
  }

  return (
    <section className="comments" id="comments">
      {signedIn ? (
        <form className="form" onSubmit={submit}>
          <label className="field">
            <span className="muted" style={{ fontSize: 13 }}>
              Add a comment
            </span>
            <textarea
              className="textarea"
              style={{ minHeight: 72 }}
              value={body}
              onChange={(event) => setBody(event.target.value)}
              maxLength={1000}
              placeholder="Say something kind…"
            />
          </label>
          <div className="row">
            <button className="btn" type="submit" disabled={sending || body.trim().length === 0}>
              {sending ? "Posting…" : "Post comment"}
            </button>
          </div>
        </form>
      ) : (
        <p className="muted">
          <a className="hashtag" href="/login">
            Sign in
          </a>{" "}
          to join the conversation.
        </p>
      )}

      {error ? <p className="form-error">{error}</p> : null}
      {loading ? <p className="muted">Loading comments…</p> : null}
      {!loading && comments.length === 0 ? <p className="muted">No comments yet.</p> : null}

      {comments.map((comment) => (
        <div className="comment" key={comment.id}>
          <Avatar user={comment.author} />
          <div className="comment-body">
            <strong>{comment.author.displayName}</strong>
            <span className="post-time">{timeAgo(comment.createdAt)}</span>
            <p>{comment.body}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
