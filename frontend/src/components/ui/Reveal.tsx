"use client";

import { useEffect } from "react";
import "gsap"; // brings the types for gsap/ScrollTrigger
import { ScrollTrigger } from "gsap/ScrollTrigger";
import AnimatedContent, { type AnimatedContentProps } from "@/components/ui/animated-content/AnimatedContent";

// Data loading in changes the page height, which moves every trigger point. One shared observer
// re-measures them; refresh(true) waits until the visitor has stopped scrolling.
let users = 0;
let observer: ResizeObserver | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;

function watchPageHeight() {
  if (users++ === 0) {
    let height = 0;
    observer = new ResizeObserver(() => {
      const next = document.body.scrollHeight;
      if (Math.abs(next - height) < 8) return;
      height = next;
      clearTimeout(timer);
      timer = setTimeout(() => ScrollTrigger.refresh(true), 200);
    });
    observer.observe(document.body);
  }
  return () => {
    if (--users > 0) return;
    clearTimeout(timer);
    observer?.disconnect();
    observer = null;
  };
}

/**
 * Content that glides into place when scrolled into view: AnimatedContent with this site's calm defaults.
 * `stagger` animates each direct child in turn; those children must not have their own CSS transform
 * transition (put hover effects one level deeper). With reduced motion everything is simply shown.
 */
export function Reveal(props: AnimatedContentProps) {
  useEffect(watchPageHeight, []);
  return <AnimatedContent distance={36} duration={0.7} threshold={0.08} {...props} />;
}
