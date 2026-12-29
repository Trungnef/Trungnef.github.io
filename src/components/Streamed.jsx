import { Fragment, useEffect, useRef } from "react";

// A short text that appears word by word, the way a language model writes it, the
// first time it scrolls into view. It is all there for screen readers from the start.
export default function Streamed({ as: Tag = "p", children, className = "" }) {
  const text = useRef(null);

  useEffect(() => {
    const watcher = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        entry.target.dataset.seen = "";
        watcher.disconnect();
      },
      { rootMargin: "0px 0px -4% 0px" },
    );
    watcher.observe(text.current);
    return () => watcher.disconnect();
  }, []);

  return (
    <Tag ref={text} className={`streamed ${className}`}>
      {children.split(" ").map((word, i) => (
        <Fragment key={i}>
          <span style={{ "--i": i }}>{word}</span>{" "}
        </Fragment>
      ))}
    </Tag>
  );
}
