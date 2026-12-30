import { useEffect, useId, useRef, useState } from "react";
import { LEAD, STEP } from "../scene/pace";
import Streamed from "./Streamed";

// One project. Folded, it says in a sentence what it is. Opened, its model stands up and
// acts out how it works, step by step, in time with the list beside it.
export default function Project({ form, title, brief, steps, tools, job, opened, motion }) {
  const [open, setOpen] = useState(opened);
  const [ajar, setAjar] = useState(false);
  const [here, setHere] = useState(false); // the tiles are in this room
  const [now, setNow] = useState({ step: 0, count: 0, lead: true });
  const project = useRef(null);
  const room = useRef(null);
  const pressed = useRef(null);
  const details = useId();
  const playing = open && here && motion;

  // The 3D layer says where its tiles are.
  useEffect(() => {
    const watcher = new MutationObserver(() => setHere(room.current.hasAttribute("data-here")));
    watcher.observe(room.current, { attributeFilter: ["data-here"] });
    return () => watcher.disconnect();
  }, []);

  // A `lead` leaves the model time to unfold; `count` tells one round from the next.
  const show = (step, lead = false) => setNow(({ count }) => ({ step, lead, count: count + 1 }));

  useEffect(() => {
    if (playing) show(0, true);
  }, [playing]);

  useEffect(() => {
    if (!playing) return undefined;
    const timer = setTimeout(() => show((now.step + 1) % steps.length), (STEP + (now.lead ? LEAD : 0)) * 1000);
    return () => clearTimeout(timer);
  }, [playing, now, steps.length]);

  const toggle = () => {
    setOpen(!open);
    setAjar(false);
    if (open) return show(0);
    // What unfolds needs the whole screen, so the project moves up to the menu.
    const { top } = project.current.getBoundingClientRect();
    if (top > 60 && top < 130) return;
    window.scrollTo({ top: window.scrollY + top - 88, behavior: motion ? "smooth" : "instant" });
  };

  const state = open ? "yes" : ajar ? "ajar" : undefined;
  return (
    <article
      ref={project}
      className="scenic project"
      data-open={open || undefined}
      onPointerEnter={({ pointerType }) => setAjar(pointerType === "mouse")}
      onPointerLeave={() => setAjar(false)}
    >
      <div className="scenic__text project__head">
        {job && (
          <header className="job">
            <h3>{job.company}</h3>
            <p>
              {job.role}, <span className="period">{job.period}</span>
            </p>
          </header>
        )}
        <h4>{title}</h4>
        <Streamed className="brief">{brief}</Streamed>
        <button type="button" className="fold" aria-expanded={open} aria-controls={details} onClick={toggle}>
          {open ? "Fold it up" : "See how it works"}
          <span className="unseen">: {title}</span>
          <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
            <path d="M3 5.5 8 10.5 13 5.5" />
          </svg>
        </button>
      </div>
      {/* Folded, a click on the model opens it too; dragging turns it. */}
      <div
        ref={room}
        className="room"
        data-form={form}
        data-lit={now.count * steps.length + now.step}
        data-open={state}
        aria-hidden="true"
        onPointerDown={({ clientX, clientY }) => (pressed.current = [clientX, clientY])}
        onClick={({ clientX, clientY }) => {
          const [x, y] = pressed.current ?? [clientX, clientY];
          if (!open && Math.hypot(clientX - x, clientY - y) < 8) toggle();
        }}
      >
        <span className="room__hint">Drag to turn</span>
      </div>
      <div id={details} className="scenic__text project__more">
        <div>
          <ol className="steps">
            {steps.map(({ title: name, text }, i) => {
              const lit = now.step === i;
              return (
                <li key={name}>
                  <button type="button" aria-current={lit ? "step" : undefined} onClick={() => show(i)}>
                    <strong>{name}</strong> <span>{text}</span>
                    {lit && playing && (
                      <i
                        key={now.count}
                        style={{ animationDuration: `${STEP}s`, animationDelay: `${now.lead ? LEAD : 0}s` }}
                      />
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      {tools.length > 0 && (
        <ul className="scenic__text tools" aria-label="Main tools">
          {tools.map((tool) => (
            <li key={tool}>{tool}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
