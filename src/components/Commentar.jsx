import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "../supabase";

const TABLE = "portfolio_comments";
const BUCKET = "profile-images";
const MAX_PHOTO = 5 * 1024 * 1024;

function timeAgo(timestamp) {
  if (!timestamp) return "";
  const date = new Date(timestamp);
  const minutes = Math.floor((Date.now() - date) / 60000);
  if (minutes < 1) return "Just now";
  if (minutes < 60) return `${minutes}m ago`;
  if (minutes < 60 * 24) return `${Math.floor(minutes / 60)}h ago`;
  if (minutes < 60 * 24 * 7) return `${Math.floor(minutes / 60 / 24)}d ago`;
  return date.toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
}

async function uploadPhoto(file) {
  if (!file) return null;
  const extension = file.name.split(".").pop();
  const path = `profile-images/${Date.now()}_${Math.random().toString(36).slice(2)}.${extension}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file);
  if (error) throw error;
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

function Comment({ comment }) {
  const { user_name: name, profile_image: photo, content, created_at: created, is_pinned: pinned } = comment;
  return (
    <li className="comment" data-pinned={pinned || undefined}>
      {photo ? (
        <img src={photo} alt="" width="44" height="44" loading="lazy" />
      ) : (
        <span className="comment__initial" aria-hidden="true">
          {name?.trim().charAt(0).toUpperCase()}
        </span>
      )}
      <div>
        <p className="comment__head">
          <strong>{name}</strong>
          {pinned && <span>Pinned</span>}
          <time dateTime={created}>{timeAgo(created)}</time>
        </p>
        <p className="comment__text">{content}</p>
      </div>
    </li>
  );
}

function CommentForm({ onPosted }) {
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [photo, setPhoto] = useState(null);
  const [status, setStatus] = useState("idle"); // idle, posting, failed
  const [problem, setProblem] = useState("");
  const photoInput = useRef(null);

  const choosePhoto = ({ target }) => {
    const file = target.files[0] ?? null;
    const reason =
      file && !file.type.startsWith("image/")
        ? "That file is not an image."
        : file && file.size > MAX_PHOTO
          ? "Please choose an image under 5 MB."
          : "";
    if (reason) target.value = "";
    setProblem(reason);
    setPhoto(reason ? null : file);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!name.trim() || !content.trim()) return;
    setStatus("posting");
    setProblem("");
    try {
      const { error } = await supabase.from(TABLE).insert([
        {
          content,
          user_name: name,
          profile_image: await uploadPhoto(photo),
          is_pinned: false,
          created_at: new Date().toISOString(),
        },
      ]);
      if (error) throw error;
      setName("");
      setContent("");
      setPhoto(null);
      photoInput.current.value = "";
      setStatus("idle");
      onPosted();
    } catch (error) {
      console.error("Comments:", error);
      setStatus("failed");
      setProblem("Your comment could not be posted. Please try again.");
    }
  };

  const posting = status === "posting";
  return (
    <form className="form" onSubmit={submit}>
      <label>
        Name
        <input value={name} maxLength={15} onChange={(e) => setName(e.target.value)} readOnly={posting} required />
      </label>
      <label>
        Comment
        <textarea
          rows="3"
          value={content}
          maxLength={200}
          onChange={(e) => setContent(e.target.value)}
          readOnly={posting}
          required
        />
      </label>
      <label>
        Photo (optional, up to 5 MB)
        <input ref={photoInput} type="file" accept="image/*" onChange={choosePhoto} disabled={posting} />
      </label>
      <button type="submit" className="button" disabled={posting}>
        {posting ? "Posting…" : "Post comment"}
      </button>
      <p className="form__status" role="status">
        {problem}
      </p>
    </form>
  );
}

// Visitors' comments, stored in Supabase. Rendered only when it is configured.
export default function Comments() {
  const [comments, setComments] = useState([]);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from(TABLE)
      .select("*")
      .order("is_pinned", { ascending: false })
      .order("created_at", { ascending: false });
    if (error) console.error("Comments:", error);
    else setComments(data ?? []);
  }, []);

  useEffect(() => {
    load();
    const channel = supabase
      .channel(TABLE)
      .on("postgres_changes", { event: "*", schema: "public", table: TABLE }, load)
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [load]);

  return (
    <section className="comments" aria-labelledby="comments-title">
      <h3 id="comments-title">Comments ({comments.length})</h3>
      <div className="comments__grid">
        <CommentForm onPosted={load} />
        {comments.length > 0 ? (
          <ul className="comments__list" tabIndex="0" aria-label="Comments">
            {comments.map((comment) => (
              <Comment key={comment.id} comment={comment} />
            ))}
          </ul>
        ) : (
          <p>No comments yet. Yours can be the first.</p>
        )}
      </div>
    </section>
  );
}
