import { computeModelState, scrubberToYears } from "./math-kernel.js";
import { badge, element, makeTable, renderMathTables, renderText, tagged } from "./tables-renderer.js";

const byId = (id) => document.getElementById(id);
const cssToken = (name) => `--${name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`)}`;

async function loadJson(path) {
  const url = new URL(path, import.meta.url);
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url.pathname}: HTTP ${response.status}`);
  return response.json();
}

function applyTheme(theme) {
  const { primaryLibraryEarth, accentsSparingly, whiteboardNeonPanel } = theme;
  for (const [token, value] of Object.entries({ ...primaryLibraryEarth, ...accentsSparingly, ...whiteboardNeonPanel })) {
    document.documentElement.style.setProperty(cssToken(token), value);
  }
}

function wireRefraction(fig, art, data) {
  const phases = data.content.moonPhases;
  const first = phases.bins.findIndex(({ key }) => key === "first_quarter");
  const full = phases.bins.findIndex(({ key }) => key === "full");
  const spacing = data.greatYear.zodiacOrder.length / phases.bins.length;
  const range = element("input");
  range.id = "refraction-phase";
  range.type = "range";
  range.min = first * spacing;
  range.max = full * spacing;
  range.step = spacing;
  range.value = range.max;
  const label = element("label", "Half Moon to Full Moon", range);
  label.htmlFor = range.id;
  const output = element("output");
  output.htmlFor.value = range.id;
  const controls = element("div", label, output);
  controls.className = "panel-controls";
  fig.append(controls);

  function update() {
    const phase = phases.bins[Math.round(Number(range.value) / spacing)];
    output.replaceChildren(phase.name, " · ", tagged(Number(range.value), phases.tag), " constellations apart");
    range.setAttribute("aria-valuetext", phase.name);
    const progress = (Number(range.value) - Number(range.min)) / (Number(range.max) - Number(range.min));
    art.style.setProperty("--cone-second", `${1 + progress * 2}rem`);
  }
  range.addEventListener("input", update);
  update();
}

function wireVariants(fig, art, data) {
  const controls = element("div");
  controls.className = "panel-controls";
  controls.setAttribute("role", "group");
  controls.setAttribute("aria-label", "Black Sun placement");
  const output = element("output");
  const buttons = [];
  const variants = Object.values(data.blackSun.variants);
  for (const [index, variant] of variants.entries()) {
    const button = element("button", variant.name);
    button.type = "button";
    button.setAttribute("aria-pressed", "false");
    button.addEventListener("click", () => select(index));
    buttons.push(button);
    controls.append(button);
  }
  controls.append(output);
  fig.append(controls);

  function select(index) {
    buttons.forEach((button, position) => button.setAttribute("aria-pressed", String(position === index)));
    art.style.setProperty("--coil-angle", `${(index - 1) * 16}deg`);
    output.replaceChildren(tagged(variants[index].description, "CLAIMED"));
  }
  select(variants.findIndex(({ id }) => id === "local"));
}

function renderPanels(data) {
  for (const panel of data.content.panels) {
    const artwork = element("div", ...Array.from({ length: 4 }, () => element("i")));
    artwork.className = `art ${panel.art}`;
    artwork.setAttribute("aria-hidden", "true");
    const meta = element("p", "Whiteboard panel ", tagged(panel.number, "CLAIMED"), " · Vibes of Cosmos");
    meta.className = "panel-meta";
    const caption = element("figcaption", panel.description);
    const figure = element("figure", meta, element("h3", renderText(panel.title, data, { heading: true })), artwork, caption);
    figure.className = "panel";
    figure.dataset.panel = panel.number;
    figure.style.setProperty("--panel-accent", `var(${cssToken(panel.accent)})`);
    if (panel.art === "refraction") wireRefraction(figure, artwork, data);
    if (panel.art === "variants") wireVariants(figure, artwork, data);
    document.querySelector(`[data-panels="${panel.section}"]`).append(figure);
  }
}

function renderPrague(data) {
  const dial = element("div");
  dial.className = "medallions";
  dial.setAttribute("aria-hidden", "true");
  const monthCount = data.content.history.medallionCount;
  const monthName = new Intl.DateTimeFormat("en", { month: "short", timeZone: "UTC" });
  for (let index = 0; index < monthCount; index += 1) {
    const month = monthName.format(new Date(Date.UTC(2000, index)));
    const angle = (index / monthCount) * Math.PI * 2;
    const mark = element("span", month[0]);
    mark.title = month;
    mark.className = "medallion";
    mark.style.left = `${50 + 41 * Math.sin(angle)}%`;
    mark.style.top = `${50 - 41 * Math.cos(angle)}%`;
    dial.append(mark);
  }
  const figure = element("figure", dial, element("figcaption", tagged(monthCount, "CLAIMED"), " calendar medallions · Prague Orloj motif"));
  figure.className = "prague-dial";
  byId("prague-dial").append(figure);
  makeTable(byId("prague-table"), "Prague Clock Comparison", ["Grade", "What carries over"], data.content.pragueComparisons);
  for (const [title, description] of data.content.thingsToTry) {
    byId("things-to-try").append(element("li", element("strong", title), element("p", description)));
  }
}

function renderLivingEarth(data) {
  const { elements } = data.content;
  for (const [index, [name]] of elements.entries()) {
    const item = element("li", name);
    item.style.setProperty("--element-inset", `${(elements.length - index - 1) * 5}%`);
    byId("element-stack").append(item);
  }
  makeTable(byId("elements-table"), "Element Correspondences", ["Element", "Domain", "Role in the model"], elements);
  const rows = data.sevenCeilings.map((row, index, ceilings) => {
    const item = element("li", tagged(row.ceiling, "CLAIMED"), " · ", row.name);
    item.style.setProperty("--ceiling-width", `${((index + 1) / ceilings.length) * 76 + 24}%`);
    byId("ceiling-diagram").append(item);
    return [
      row.name,
      tagged(row.periodDays, "CLAIMED"),
      tagged(row.revPerYearStated, "CLAIMED"),
      tagged(row.revPerYearExact, "DERIVED"),
      tagged(row.satellites, "CLAIMED"),
      element("span", badge(row.tag), row.flagRef ? ` · ${row.flagRef}` : "")
    ];
  });
  makeTable(byId("ceilings-table"), "Planetary Ceilings", ["Ceiling", "Period (days)", "Stated rev/yr", "Calculated rev/yr", "Satellites", "Provenance"], rows);

  for (const [index, [label, value]] of data.content.cycles.entries()) {
    const item = element("li", element("strong", label), element("span", renderText(value, data)));
    item.style.setProperty("--cycle-indent", `${index * 0.4}%`);
    byId("cycle-ladder").append(item);
  }
}

function renderMoon(data) {
  const disc = byId("moon-disc");
  const button = byId("moon-flip");
  const reading = byId("moon-reading");
  reading.textContent = data.content.copy.moonOriginal;
  button.addEventListener("click", () => {
    const flipped = disc.classList.toggle("is-flipped");
    button.setAttribute("aria-pressed", String(flipped));
    reading.textContent = flipped ? data.content.copy.moonFlipped : data.content.copy.moonOriginal;
  });

  const areas = data.realm.hiddenLandmassesKm2;
  const lands = data.content.hiddenLands;
  const largest = Math.max(...lands.map(([, key]) => areas[key].value));
  for (const [name, key] of lands) {
    const { value, tag } = areas[key];
    const meter = element("meter");
    meter.max = largest;
    meter.value = value;
    meter.setAttribute("aria-hidden", "true");
    byId("land-chart").append(element("li", element("span", `${name} · `, tagged(value, tag), " km²"), meter));
  }
}

function appendLinks(target, links) {
  for (const [title, url] of links) {
    const link = element("a", title);
    link.href = url;
    target.append(element("li", link));
  }
}

function renderAudit(data) {
  makeTable(byId("audit-flags"), "Section E Audit Flags", ["Flag", "Issue", "Finding"], data.content.auditFlags.map(([id, title, text]) => [
    element("span", id, " ", badge("FLAGGED")), title, renderText(text, data)
  ]));
  for (const contradiction of data.content.notebookContradictions) {
    byId("notebook-contradictions").append(element("li", badge("FLAGGED"), " ", renderText(contradiction, data)));
  }
  for (const gap of data.content.undefinedVariables) {
    byId("undefined-variables").append(element("li", badge("UNDEFINED"), " ", gap));
  }
  const missing = data.content.missingSources;
  byId("missing-title").replaceChildren(tagged(missing.length, "FLAGGED"), " Tier-1 videos without usable transcripts");
  appendLinks(byId("missing-sources"), missing);
  appendLinks(byId("credit-links"), data.content.creditLinks);
  for (const tag of data.meta.tags) {
    byId("provenance-legend").append(element("dt", badge(tag)), element("dd", data.content.tags[tag]));
  }
}

// Lane A integration: await window.vibesOfCosmosReady before mounting the engine.
// Use api.computeModelState(options) in the render loop and api.scrubberToYears for timeline input.
window.computeModelState = computeModelState;
window.vibesOfCosmosReady = Promise.all([
  loadJson("../data/constants.json"),
  loadJson("../data/content.json")
]).then(([constants, content]) => {
  applyTheme(constants.theme);
  const data = { ...constants, content };
  for (const node of document.querySelectorAll("[data-copy]")) {
    node.replaceChildren(renderText(content.copy[node.dataset.copy], data, { heading: /^H[1-6]$/.test(node.tagName) }));
  }
  renderPanels(data);
  renderMathTables(constants, content);
  renderPrague(data);
  renderLivingEarth(data);
  renderMoon(data);
  renderAudit(data);
  return Object.freeze({ computeModelState, scrubberToYears, constants, mount: byId("great-year-3d") });
});

window.vibesOfCosmosReady.catch((error) => {
  const status = byId("load-status");
  status.hidden = false;
  status.textContent = "The model data could not be loaded. Refresh the page to try again.";
  console.error(error);
});
