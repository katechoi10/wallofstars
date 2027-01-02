/*
  Portrait manifest for The Wall of Stars.
  ------------------------------------------------------------------
  A figure shows a portrait (in the hero stage and the dossier drawer)
  ONLY when it is listed (uncommented) here. Figures without an entry
  stay as clean text cards, with no empty frame.

  USE ONLY images that are clearly PUBLIC DOMAIN or CREATIVE COMMONS on
  the Wikimedia Commons file page's "Licensing" box. Never "non-free" /
  "fair use". Creative Commons images (CC-BY, CC-BY-SA) require a visible
  credit -- add those to window.PORTRAIT_CREDITS below so they appear in
  the site's "Image credits".

  To add: save the file as assets/portraits/<slug>.<ext>, then add/uncomment
  the line, matching the real file extension (.jpg / .png / .webp).
*/
window.PORTRAITS = {
  // ---- CIA Memorial Wall officers (★) ----
  // "douglas-mackiernan":        "/assets/portraits/douglas-mackiernan.jpg",
  "barbara-robbins":              "/assets/portraits/barbara-robbins.webp",
  // "hugh-francis-redmond":      "/assets/portraits/hugh-francis-redmond.jpg",
  "richard-welch":                "/assets/portraits/richard-welch.jpg",
  // "robert-ames":               "/assets/portraits/robert-ames.jpg",
  // "william-francis-buckley":   "/assets/portraits/william-francis-buckley.jpg",
  "matthew-gannon":               "/assets/portraits/matthew-gannon.webp",
  "mike-spann":                   "/assets/portraits/mike-spann.jpg",
  // "jennifer-matthews":         "/assets/portraits/jennifer-matthews.jpg",
  // "elizabeth-hanson":          "/assets/portraits/elizabeth-hanson.jpg",
  "tyrone-s-woods":               "/assets/portraits/tyrone-s-woods.jpg",
  "glen-a-doherty":               "/assets/portraits/glen-a-doherty.jpg",
  // ---- Wider archive (•) ----
  "virginia-hall":                "/assets/portraits/virginia-hall.jpg",
  "kim-philby":                   "/assets/portraits/kim-philby.jpg",
  "richard-sorge":                "/assets/portraits/richard-sorge.jpg",
  "guy-burgess":                  "/assets/portraits/guy-burgess.jpg",
  "donald-maclean":               "/assets/portraits/donald-maclean.jpg",
  // "anthony-blunt":             (fair use on Commons -- do not use)
  // "john-cairncross":           "/assets/portraits/john-cairncross.jpg",
  "klaus-fuchs":                  "/assets/portraits/klaus-fuchs.jpg",
  "julius-and-ethel-rosenberg":   "/assets/portraits/julius-and-ethel-rosenberg.jpg",
  "theodore-hall":                "/assets/portraits/theodore-hall.png",
  // Hotlink test (public domain, FBI): loads straight from Wikimedia, not from this repo.
  // Commons page: https://commons.wikimedia.org/wiki/File:Aldrich_Ames_mugshot.jpg
  "aldrich-ames":                 "https://upload.wikimedia.org/wikipedia/commons/thumb/4/4f/Aldrich_Ames_mugshot.jpg/500px-Aldrich_Ames_mugshot.jpg"
};

/*
  Visible credits for Creative Commons images (required by CC-BY / CC-BY-SA).
  Public-domain images need no credit. Add one line per CC image, e.g.:
  "glen-a-doherty": 'Glen Doherty: Glen Doherty Memorial Foundation, <a href="https://creativecommons.org/licenses/by-sa/3.0/">CC BY-SA 3.0</a>, via Wikimedia Commons',
*/
window.PORTRAIT_CREDITS = {
  "glen-a-doherty": 'Glen Doherty: Glen Doherty Memorial Foundation, <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noopener">CC BY-SA 3.0</a>, via Wikimedia Commons.',
  "aldrich-ames": 'Aldrich Ames: <a href="https://commons.wikimedia.org/wiki/File:Aldrich_Ames_mugshot.jpg" target="_blank" rel="noopener">staff, Federal Bureau of Investigation</a>, Public domain, via Wikimedia Commons.',
  "mike-spann": 'Mike Spann (detail): <a href="https://commons.wikimedia.org/wiki/File:CIA_Team_Alpha.jpg" target="_blank" rel="noopener">Central Intelligence Agency</a>, Public domain, via Wikimedia Commons.'
};
