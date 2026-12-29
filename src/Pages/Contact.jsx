import { lazy, useState } from "react";
import { PROFILE, SOCIAL_LINKS } from "../data/profile";
import { hasSupabaseEnv } from "../supabaseEnv";
import Optional from "../components/Optional";
import Streamed from "../components/Streamed";

const Comments = lazy(() => import("../components/Commentar"));

const EMPTY = { name: "", email: "", message: "" };

// The same message as an email draft, for when the form service fails.
const emailDraft = ({ name, message }) =>
  `mailto:${PROFILE.email}?subject=${encodeURIComponent(`Message from ${name}`)}&body=${encodeURIComponent(message)}`;

async function send(fields) {
  const response = await fetch(`https://formsubmit.co/ajax/${PROFILE.email}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({ ...fields, _subject: "New portfolio message", _template: "table" }),
    signal: AbortSignal.timeout?.(15000), // missing in browsers from before 2022
  });
  const result = await response.json();
  if (!response.ok || String(result.success) !== "true") {
    throw new Error(result.message ?? `The form service answered ${response.status}`);
  }
}

function ContactForm() {
  const [fields, setFields] = useState(EMPTY);
  const [status, setStatus] = useState("idle"); // idle, sending, sent, failed

  const change = ({ target }) => {
    setFields((current) => ({ ...current, [target.name]: target.value }));
    if (status !== "sending") setStatus("idle");
  };

  const submit = async (event) => {
    event.preventDefault();
    setStatus("sending");
    try {
      await send(fields);
      setFields(EMPTY);
      setStatus("sent");
    } catch (error) {
      console.error("Contact form:", error);
      setStatus("failed");
    }
  };

  const sending = status === "sending";
  return (
    <form className="form" onSubmit={submit}>
      <label>
        Name
        <input name="name" autoComplete="name" value={fields.name} onChange={change} readOnly={sending} required />
      </label>
      <label>
        Email
        <input
          type="email"
          name="email"
          autoComplete="email"
          value={fields.email}
          onChange={change}
          readOnly={sending}
          required
        />
      </label>
      <label>
        Message
        <textarea name="message" rows="5" value={fields.message} onChange={change} readOnly={sending} required />
      </label>
      <button type="submit" className="button" disabled={sending}>
        {sending ? "Sending…" : "Send message"}
      </button>
      <p className="form__status" role="status">
        {/* In elements of their own: React cannot remove bare text from a page that
            the browser has translated. */}
        {status === "sent" && <span>Your message was sent. Thank you.</span>}
        {status === "failed" && (
          <span>
            The form service did not accept your message. You can{" "}
            <a href={emailDraft(fields)}>send the same text by email</a> instead.
          </span>
        )}
      </p>
    </form>
  );
}

export default function Contact() {
  return (
    <section id="contact" className="section">
      <div className="wrap contact">
        <h2>Contact</h2>
        {/* The tiles spell "Xin chào", hello in Vietnamese. */}
        <div className="room room--hello" data-form="hello" aria-hidden="true" />
        <div className="contact__text">
          <Streamed className="brief">Write to me in English or Vietnamese.</Streamed>
          <dl className="links">
            {SOCIAL_LINKS.map(({ name, value, url }) => (
              <div key={name}>
                <dt>{name}</dt>
                <dd>
                  <a
                    className="link"
                    href={url}
                    {...(url.startsWith("http") && { target: "_blank", rel: "noopener noreferrer" })}
                  >
                    {value}
                  </a>
                </dd>
              </div>
            ))}
          </dl>
        </div>
        <ContactForm />
        {hasSupabaseEnv && (
          <Optional>
            <Comments />
          </Optional>
        )}
      </div>
    </section>
  );
}
