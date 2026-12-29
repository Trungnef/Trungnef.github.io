import { useState } from "react";

const KEY = "motion";

// What the visitor chose on an earlier visit, otherwise what their system asks for.
function preferred() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved) return saved === "on";
  } catch {
    // Storage can be blocked; the choice then lasts for this visit only.
  }
  return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

// Whether things on the page may move, and a function that switches it.
export function useMotion() {
  const [motion, setMotion] = useState(preferred);
  const toggle = () => {
    setMotion(!motion);
    try {
      localStorage.setItem(KEY, motion ? "off" : "on");
    } catch {
      // See above.
    }
  };
  return [motion, toggle];
}
