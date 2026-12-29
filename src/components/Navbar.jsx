import { useEffect, useRef, useState } from "react";
import { PROFILE } from "../data/profile";

const LINKS = [
  ["work", "Work"],
  ["research", "Research"],
  ["skills", "Skills"],
  ["about", "About"],
  ["contact", "Contact"],
];

export default function Navbar({ motion, onToggleMotion }) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("top");
  const [clear, setClear] = useState(true); // nothing to read runs behind the menu
  const toggle = useRef(null);

  // The section crossing the middle of the screen is the current one.
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => {
        const entered = entries.find((entry) => entry.isIntersecting);
        if (entered) setCurrent(entered.target.id);
      },
      { rootMargin: "-50% 0px -50% 0px" },
    );
    for (const section of document.querySelectorAll("main > section")) watcher.observe(section);
    return () => watcher.disconnect();
  }, []);

  // The large name is the first thing to get there. With these margins only its top
  // edge matters, however low or narrow the window is.
  useEffect(() => {
    const watcher = new IntersectionObserver(
      (entries) => setClear(entries.pop().boundingClientRect.top >= 64),
      { rootMargin: "-64px 100% 100%", threshold: 1 },
    );
    watcher.observe(document.querySelector(".hero h1"));
    return () => watcher.disconnect();
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const close = (event) => {
      const escaped = event.key === "Escape";
      if (escaped) toggle.current.focus();
      if (escaped || (event.type === "click" && !event.target.closest(".nav"))) setOpen(false);
    };
    window.addEventListener("keydown", close);
    window.addEventListener("click", close);
    return () => {
      window.removeEventListener("keydown", close);
      window.removeEventListener("click", close);
    };
  }, [open]);

  // Nobody should tab through the page underneath an open menu.
  const onBlur = ({ currentTarget, relatedTarget }) => {
    if (relatedTarget && !currentTarget.contains(relatedTarget)) setOpen(false);
  };

  return (
    <nav
      className="nav"
      aria-label="Main"
      data-open={open || undefined}
      data-clear={clear || undefined}
      data-at={current}
      onBlur={onBlur}
    >
      <a className="nav__home" href="#top" onClick={() => setOpen(false)}>
        {PROFILE.name}
        <span className="unseen">, back to the top</span>
      </a>
      <button
        type="button"
        className="nav__motion"
        aria-label={motion ? "Pause the animation" : "Play the animation"}
        title={motion ? "Pause the animation" : "Play the animation"}
        onClick={onToggleMotion}
      >
        <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true">
          <path d={motion ? "M4 2.5h3v11H4zM9 2.5h3v11H9z" : "M4.5 2.2v11.6L13.5 8z"} fill="currentColor" />
        </svg>
      </button>
      <button
        ref={toggle}
        type="button"
        className="nav__toggle"
        aria-expanded={open}
        aria-controls="nav-links"
        onClick={() => setOpen(!open)}
      >
        {open ? "Close" : "Menu"}
      </button>
      <ul id="nav-links" className="nav__links" onClick={() => setOpen(false)}>
        {LINKS.map(([id, label]) => (
          <li key={id}>
            <a href={`#${id}`} aria-current={current === id ? "location" : undefined}>
              {label}
            </a>
          </li>
        ))}
        <li>
          <a className="nav__cv" href={PROFILE.cvPath} download={PROFILE.cvFileName}>
            Download CV
          </a>
        </li>
      </ul>
    </nav>
  );
}
