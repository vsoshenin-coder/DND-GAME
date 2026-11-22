import React, { useState } from "react";
import { adventurePath } from "./adventurePaths.js";
import { AdventureStory } from "./adventureStory.jsx";
import { adventures } from "./adventures.js";
import bakerPreview from "./assets/catalog-baker.webp";
import tavernPreview from "./assets/catalog-tavern.webp";
import strongholdPreview from "./assets/catalog-stronghold.webp";
import bakerScene from "./assets/story-baker.webp";
import bakerMobileScene from "./assets/story-baker-mobile.webp";
import tavernScene from "./assets/story-tavern.webp";
import tavernMobileScene from "./assets/story-tavern-mobile.webp";
import strongholdScene from "./assets/story-stronghold.webp";
import strongholdMobileScene from "./assets/story-stronghold-mobile.webp";

const previews = {
  "baker-and-the-bridge": bakerPreview,
  "last-tide": tavernPreview,
  "last-stronghold": strongholdPreview,
};

const scenes = {
  "baker-and-the-bridge": { image: bakerScene, mobile: bakerMobileScene, center: "33%" },
  "last-tide": { image: tavernScene, mobile: tavernMobileScene, center: "35%" },
  "last-stronghold": { image: strongholdScene, mobile: strongholdMobileScene, center: "40%" },
};

export function ModelCredit({ credit }) {
  return (
    <p className="catalog-credit">
      <a href={credit.source} target="_blank" rel="noreferrer">{credit.author}</a>
      {" · "}
      <a href={credit.license.url} target="_blank" rel="noreferrer">{credit.license.name}</a>
      {" · адаптация"}
    </p>
  );
}

export function Catalog({ headingRef, unavailable, returnFocus, returnId, onNavigate }) {
  return (
    <section className="catalog" aria-labelledby="catalog-title">
      <h1 id="catalog-title" ref={headingRef} tabIndex={-1}>Приключения</h1>
      {unavailable && <p className="catalog-note" role="status">3D-карта недоступна в этом браузере. Сюжеты можно посмотреть здесь.</p>}
      <div className="story-grid">
        {adventures.map(({ id, theme, title, description, color, credit }) => (
          <article className="catalog-card" key={id} style={{ "--accent": color }}>
            <div className="catalog-art">
              <img src={previews[id]} alt="" width="720" height="600" decoding="async" />
            </div>
            <div className="catalog-card-copy">
              <div className="story-theme">{theme}</div>
              <h2>
                <a href={adventurePath(id)} className="catalog-card-link" ref={id === returnId ? returnFocus : undefined} onClick={onNavigate}>
                  {title}
                </a>
              </h2>
              <p>{description}</p>
              <ModelCredit credit={credit} />
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

export function AdventurePicture({ adventureId, className, scene = scenes[adventureId] }) {
  const [loaded, setLoaded] = useState(false);
  const { image, mobile, center } = scene;
  return (
      <picture className={className} aria-hidden="true">
        <source media="(max-width: 760px), (max-aspect-ratio: 1)" srcSet={mobile} width="960" height="1280" />
        <source srcSet={image} width="2880" height="1620" />
        <img
          className={loaded ? "is-loaded" : undefined}
          src="data:image/gif;base64,R0lGODlhAQABAIAAAP///wAAACH5BAEAAAAALAAAAAABAAEAAAICRAEAOw=="
          alt=""
          style={{ "--scene-center": center }}
          onLoad={(event) => {
            if (event.currentTarget.naturalWidth > 1) setLoaded(true);
          }}
          decoding="async"
        />
      </picture>
  );
}

export function CatalogStory({ adventure, headingRef, onNavigate }) {
  return (
    <section className="catalog-story" aria-labelledby="story-title">
      <AdventurePicture adventureId={adventure.id} className="catalog-story-art" />
      <AdventureStory adventure={adventure} heading="h1" headingRef={headingRef} onNavigate={onNavigate} />
      <ModelCredit credit={adventure.credit} />
    </section>
  );
}
