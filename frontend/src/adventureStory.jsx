import React from "react";
import { partyPath } from "./adventurePaths.js";

export function AdventureStory({ adventure, headingRef, heading: Heading = "h2", onNavigate, ...touchEvents }) {
  return (
    <article className="story-preview" aria-labelledby="story-title" style={{ "--accent": adventure.color }} {...touchEvents}>
      <div className="story-theme">{adventure.theme}</div>
      <Heading id="story-title" ref={headingRef} tabIndex={-1}>{adventure.title}</Heading>
      <p>{adventure.teaser}</p>
      <div className="story-action">
        <a href={partyPath(adventure.id)} className="text-action adventure-action" onClick={onNavigate}>
          Отправиться в приключение <span aria-hidden="true">→</span>
        </a>
      </div>
    </article>
  );
}
