"use client";

import Link from "next/link";
import React from "react";
import { Button } from "./ui/button";

export function DocsButton() {
  const panelRef = React.useRef<HTMLDivElement>(null);
  const animateCB = React.useCallback((time: number) => {
    if (panelRef.current) {
      const animTime = time / 1000.0 + 100.0;
      const transformArgs = [
        "perspective(500px)",
        `translate3d(${Math.sin(animTime) * 10.0}px, ${Math.sin(animTime * 1.5 + 0.2) * 10.0}px, 0px)`,
        `rotate3d(0, 1, 0, ${10.0 + Math.sin(animTime) * 2.0}deg)`,
        `rotate3d(1, 0, 0, ${Math.sin(animTime * 1.5 + 0.2) * 2.0}deg)`,
        `rotate3d(0, 0, 1, ${Math.sin(animTime * 2.0 + Math.PI) * 10.0}deg)`,
      ];
      panelRef.current.style.transform = transformArgs.join(" ");
    }
  }, []);
  React.useEffect(() => {
    let stateData = {
      shouldStop: false,

      rotateX: 0.0,
      rotateY: 0.0,
      rotateZ: 0.0,
      translateX: 0.0,
      translateY: 0.0,
      translateZ: 0.0,
    };
    let animate = (time: number) => {
      animateCB(time);
      if (!stateData.shouldStop) window.requestAnimationFrame(animate);
    };
    window.requestAnimationFrame(animate);
    return () => {
      stateData.shouldStop = true;
    };
  }, [animateCB]);

  return (
    <div className="absolute -bottom-4" ref={panelRef}>
      <Link
        href="/docs"
        target="_blank"
      >
        <Button variant={"secondary"}>
          <img src={"/stickers/docs-drawing.png"} className="h-full">

          </img>
          Docs
        </Button>
      </Link>
    </div>
  )
}
