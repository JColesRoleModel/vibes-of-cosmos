const formatter = new Intl.NumberFormat("en", { maximumFractionDigits: 8 });

export function element(name, ...children) {
  const node = document.createElement(name);
  node.append(...children);
  return node;
}

export function badge(tag) {
  const node = element("span", tag);
  node.className = "provenance";
  node.dataset.tag = tag;
  return node;
}

export function tagged(value, tag) {
  const display = typeof value === "number" ? formatter.format(value) : value;
  return element("span", display ?? "Open", " ", badge(value === null ? "UNDEFINED" : tag));
}

function resolve(data, path) {
  let value = data;
  let tag;
  for (const key of path.split(".")) {
    value = value[key];
    tag = value?.tag ?? tag;
  }
  if (value === undefined) throw new Error(`Unknown content reference: ${path}`);
  return { value, tag };
}

export function renderText(text, data, { heading = false } = {}) {
  const fragment = document.createDocumentFragment();
  const headingTags = new Set();
  for (const part of text.split(/(\{[^{}]+\})/)) {
    if (!part.startsWith("{")) {
      fragment.append(part);
      continue;
    }
    const [path, explicitTag] = part.slice(1, -1).split("|");
    const { value, tag } = resolve(data, path);
    const provenance = explicitTag ?? tag;
    if (!provenance) throw new Error(`Missing provenance for ${path}`);
    const display = typeof value === "number" ? formatter.format(value) : value;
    if (heading) {
      fragment.append(display ?? "Open");
      headingTags.add(provenance);
    } else {
      fragment.append(tagged(value, provenance));
    }
  }
  if (headingTags.size) {
    const notes = element("span", ...Array.from(headingTags, (tag) => badge(tag)));
    notes.className = "heading-provenance";
    fragment.append(notes);
  }
  return fragment;
}

export function makeTable(target, title, headings, rows) {
  const id = `${target.id}-title`;
  const heading = element("h3", title);
  heading.id = id;
  const header = element("tr");
  for (const text of headings) {
    const cell = element("th", text);
    cell.scope = "col";
    header.append(cell);
  }
  const body = element("tbody");
  for (const [label, ...values] of rows) {
    const first = element("th", label);
    first.scope = "row";
    body.append(element("tr", first, ...values.map((value) => element("td", value))));
  }
  const table = element("table", element("thead", header), body);
  table.setAttribute("aria-labelledby", id);
  const scroll = element("div", table);
  scroll.className = "table-scroll";
  scroll.tabIndex = 0;
  scroll.setAttribute("role", "region");
  scroll.setAttribute("aria-labelledby", id);
  target.classList.add("table-block");
  target.append(heading, scroll);
  return { heading, body };
}

function addFilter(target, heading, body, records, tags) {
  const search = element("input");
  search.type = "search";
  search.id = "constant-search";
  search.placeholder = "e.g. altitude or E-6";
  const searchLabel = element("label", "Search constants", search);
  const select = element("select", element("option", "All tags"));
  select.id = "constant-provenance";
  select.options[0].value = "";
  for (const tag of tags) select.add(element("option", tag));
  const tagLabel = element("label", "Filter by provenance", select);
  const controls = element("div", searchLabel, tagLabel);
  controls.className = "table-controls";
  heading.after(controls);
  const status = element("p");
  status.className = "table-note";
  status.setAttribute("role", "status");
  target.append(status);

  const tableRows = Array.from(body.rows);
  function filter() {
    const query = search.value.trim().toLowerCase();
    let visible = 0;
    for (const [index, row] of tableRows.entries()) {
      const matchesTag = !select.value || select.value === records[index].tag;
      row.hidden = !matchesTag || !row.textContent.toLowerCase().includes(query);
      if (!row.hidden) visible += 1;
    }
    status.textContent = visible ? "" : "No constants match these filters.";
  }
  search.addEventListener("input", filter);
  select.addEventListener("change", filter);
}

function fractalDay(row) {
  const { seconds, minutes, hours } = row.solarDay;
  return element("span", tagged(seconds, row.tag), " s · ", tagged(minutes, row.tag), " min · ", tagged(hours, row.tag), " h");
}

const fractalNotes = {
  DERIVED: "Calculated from the full turn.",
  FIXED: "The printed seconds and minutes belong to the half turn. E-1.",
  CLAIMED: "Full-turn durations used by the model. E-5."
};

export function renderMathTables(constants, content) {
  const data = { ...constants, content };
  const referenceRows = constants.fractal360.rows;
  const fractal = document.querySelector("#fractal-table");
  makeTable(fractal, "Day, Year & Great Year by Angle", ["Angle", "Solar day", "Solar year", "Great Year", "Provenance"], referenceRows.map((row) => [
    element("span", tagged(row.degrees, row.tag), "°"),
    fractalDay(row),
    element("span", tagged(row.solarYearDays, row.tag), " days"),
    element("span", tagged(row.greatYearYears, row.tag), " years"),
    badge(row.tag)
  ]));

  const audit = referenceRows.find((row) => row.boardErrorText);
  const fractalNote = element("p", "Whiteboard entry for ", tagged(audit.degrees, audit.tag), "°: ", tagged(audit.boardErrorText, "FLAGGED"), ". Vibes of Cosmos model · ", constants.fractal360.flagRef);
  fractalNote.className = "table-note";
  fractal.append(fractalNote);

  const records = content.mathRows.map(([label, symbol, value, tag, note]) => ({
    label, symbol, value: renderText(value, data), tag, note: renderText(note, data)
  }));
  const fractalRecords = referenceRows.map((row) => ({
    label: element("span", "Fractal ", tagged(row.degrees, row.tag), "°"),
    symbol: "θ",
    value: element(
      "span",
      fractalDay(row), " · ",
      tagged(row.solarYearDays, row.tag), " days · ",
      tagged(row.greatYearYears, row.tag), " years"
    ),
    tag: row.tag,
    note: fractalNotes[row.tag]
  }));
  const orbitIndex = records.findIndex(({ label }) => label.startsWith("Sun angular"));
  records.splice(orbitIndex, 0, ...fractalRecords);
  const target = document.querySelector("#constants-table");
  const { heading, body } = makeTable(target, "Canonical Constants", ["Constant", "Symbol", "Value", "Provenance", "Source / audit note"], records.map((row) => [
    row.label, row.symbol, row.value, badge(row.tag), row.note
  ]));
  addFilter(target, heading, body, records, constants.meta.tags);
  const source = element("p", "Model source · ", constants.meta.sourceCreator);
  source.className = "table-note";
  target.append(source);

  const derivations = document.querySelector("#derivations");
  const list = element("ul");
  for (const [label, text] of content.derivations) {
    list.append(element("li", element("strong", label), " · ", renderText(text, data)));
  }
  derivations.append(list);
}
