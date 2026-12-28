"use strict";

const TARGET_AREA = 101;

// Judgement calls, in million VND per month. Edit these when the survey moves.
const ADVICE = {
  basic: {
    ask: 11, deal: [10, 10.5], floor: 10,
    why: "Chắc nhất trong ba mức: so trực tiếp được với hai căn 100 m² đang rao 10 và 12 triệu.",
  },
  full: {
    ask: 12, deal: [11, 11.5], floor: 10.5,
    why: "Cộng khoảng 1 triệu trên mức cơ bản. Đây là suy đoán: chưa có căn 100 m² đầy đủ đồ nào ghi giá, và các tin đã khảo chưa cho thấy nhiều đồ thì giá cao hơn.",
  },
  new: {
    ask: 12.5, deal: [11.5, 12], floor: 11,
    why: "Kém chắc nhất: quanh Viện Bỏng chưa có căn mới toàn bộ nào để so. Mức này cao hơn mọi tin đã khảo, chỉ nên thử nếu nhà thật sự mới.",
  },
};
const repostsOf = (l) => all.filter((other) => other.duplicateOf === l.id).map((other) => other.id);
const FURNITURE = { basic: "Cơ bản", full: "Đầy đủ", new: "Mới toàn bộ", null: "Không rõ" };

const $ = (selector) => document.querySelector(selector);
const fmt = (n, digits = 2) => n.toLocaleString("vi-VN", { maximumFractionDigits: digits });
const tr = (n) => `${fmt(n)} tr`;
const unit = (l) => (l.price && l.area ? (l.price * 1000) / l.area : null);
const where = (l) =>
  l.group === "vb" ? null : l.towerUnknown ? "Xa La, chưa rõ toà" : `cách khoảng ${l.distance} m`;
const day = (iso) => (iso ? iso.split("-").reverse().join("/") : "không rõ");
const median = (values) => {
  const s = [...values].sort((a, b) => a - b);
  return (s[(s.length - 1) >> 1] + s[s.length >> 1]) / 2;
};
const range = (items) => {
  const prices = items.map((l) => l.price);
  return `${fmt(Math.min(...prices))} đến ${fmt(Math.max(...prices))} triệu`;
};

const all = window.LISTINGS;
const unique = all.filter((l) => !l.duplicateOf);
const priced = unique.filter((l) => l.price);
const vb = priced.filter((l) => l.group === "vb");

const state = { condition: "basic", price: ADVICE.basic.ask, group: "all" };

/* ---------- svg helpers ---------- */
function svg(tag, attrs = {}, parent) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  if (parent) parent.append(node);
  return node;
}
function label(parent, x, y, text, attrs = {}) {
  const node = svg("text", { x, y, "text-anchor": "middle", ...attrs }, parent);
  node.textContent = text;
  return node;
}
function frame(node, height) {
  const width = node.clientWidth || 320;
  node.replaceChildren();
  node.setAttribute("viewBox", `0 0 ${width} ${height}`);
  node.setAttribute("height", height);
  return width;
}
const scale = (d0, d1, r0, r1) => (v) => r0 + ((v - d0) / (d1 - d0)) * (r1 - r0);

const describe = (l) =>
  `${l.place}: ${l.area ? `${fmt(l.area)} m², ` : ""}${l.price ? `${tr(l.price)}/tháng` : "chưa ghi giá"}`;

/** Circle for Viện Bỏng, square for neighbours, ring for large flats. */
function mark(parent, listing, x, y) {
  const g = svg("g", { "data-id": listing.id }, parent);
  if (listing.area >= 95) svg("circle", { cx: x, cy: y, r: 10.5, class: "halo" }, g);
  if (listing.group === "vb") svg("circle", { cx: x, cy: y, r: 7, class: "mark vb" }, g);
  else svg("rect", { x: x - 6.5, y: y - 6.5, width: 13, height: 13, rx: 2, class: "mark near" }, g);
  const hit = svg("circle", { cx: x, cy: y, r: 11, class: "hit" }, g);
  hit.addEventListener("pointermove", (e) => showTip(e, describe(listing)));
  hit.addEventListener("pointerleave", hideTip);
  hit.addEventListener("click", () => openDetail(listing));
}

function showTip(event, text) {
  const tip = $("#tip");
  tip.textContent = text;
  tip.hidden = false;
  tip.style.left = `${Math.min(event.clientX + 12, innerWidth - tip.offsetWidth - 8)}px`;
  tip.style.top = `${event.clientY - tip.offsetHeight - 12}px`;
}
function hideTip() { $("#tip").hidden = true; }

/* ---------- price ruler ---------- */
const lowest = Math.floor(Math.min(...priced.map((l) => l.price)));
const RULER = { min: Math.min(5, lowest), max: 15, height: 178, tapeTop: 112, pad: 14 };
const rulerX = (width) => scale(RULER.min, RULER.max, RULER.pad, width - RULER.pad);

function drawRuler() {
  const node = $("#ruler");
  const width = frame(node, RULER.height);
  const x = rulerX(width);
  const advice = ADVICE[state.condition];
  const { tapeTop } = RULER;

  svg("rect", { x: x(advice.floor), y: 34, width: x(advice.ask) - x(advice.floor), height: tapeTop - 34, class: "zone" }, node);

  svg("rect", { x: 0, y: tapeTop, width, height: 46, rx: 6, class: "tape" }, node);
  for (let v = RULER.min; v <= RULER.max; v += 0.25) {
    const length = Number.isInteger(v) ? 16 : v % 0.5 === 0 ? 11 : 6;
    svg("line", { x1: x(v), x2: x(v), y1: tapeTop, y2: tapeTop + length, class: "tick" }, node);
    if (Number.isInteger(v)) label(node, x(v), tapeTop + 36, v, { class: "tape-num" });
  }
  label(node, (x(advice.floor) + x(advice.ask)) / 2, RULER.height - 4, "từ giá sàn đến giá đăng", { class: "strong" });

  // needle and flag, drawn before the dots so the dots stay readable
  const px = x(state.price);
  svg("line", { x1: px, x2: px, y1: 24, y2: tapeTop + 46, class: "needle" }, node);
  const flagX = Math.max(34, Math.min(width - 34, px));
  svg("rect", { x: flagX - 33, y: 2, width: 66, height: 26, rx: 6, class: "flag" }, node);
  label(node, flagX, 20, tr(state.price), { class: "flag-text" });

  const stacks = {};
  for (const listing of [...priced].sort((a, b) => (b.area || 0) - (a.area || 0))) {
    const level = (stacks[listing.price] = (stacks[listing.price] ?? -1) + 1);
    mark(node, listing, x(listing.price), tapeTop - 13 - level * 21);
  }
}

function verdict() {
  const { price, condition } = state;
  const { floor, deal, ask } = ADVICE[condition];
  const [level, title, text] =
    price < floor ? ["under", "Thấp hơn mức cần thiết.", "Bạn đang cho thuê rẻ hơn mức thị trường chịu trả."]
    : price <= deal[1] ? ["fast", "Dễ có người thuê.", "Đây là mức nên chốt."]
    : price <= ask + 0.25 ? ["ok", "Hợp lý để đăng.", "Còn chỗ cho khách mặc cả."]
    : price <= ask + 1.25 ? ["high", "Hơi cao.", "Chỉ nên đăng nếu nhà đẹp hơn hẳn, và sẵn sàng hạ."]
    : ["far", "Quá cao.", "Khó có người hỏi với căn ở tình trạng này."];
  const below = vb.filter((l) => l.price < price).length;
  const equal = vb.filter((l) => l.price === price).length;
  const node = $("#verdict");
  node.dataset.level = level;
  node.innerHTML = `<b>${tr(price)}: ${title}</b> ${text}<small>Cao hơn ${below} trong ${vb.length} căn Viện Bỏng đang rao${equal ? `, bằng giá ${equal} căn` : ""}. ${tr(price)} cho ${TARGET_AREA} m² là ${fmt((price * 1000) / TARGET_AREA, 0)} nghìn mỗi m².</small>`;
}

function setPrice(value) {
  state.price = Math.max(RULER.min, Math.min(RULER.max, Math.round(value * 4) / 4));
  $("#price").value = state.price;
  drawRuler();
  verdict();
}

function setCondition(condition) {
  state.condition = condition;
  const advice = ADVICE[condition];
  $("#ask").textContent = fmt(advice.ask);
  $("#deal").textContent = `${fmt(advice.deal[0])} đến ${tr(advice.deal[1])}`;
  $("#floor").textContent = tr(advice.floor);
  $("#evidence").textContent = advice.why;
  setPrice(advice.ask);
  drawScatter();
}

function bindRuler() {
  const node = $("#ruler");
  let dragging = false;
  const move = (event) => {
    const box = node.getBoundingClientRect();
    const width = box.width;
    const share = (event.clientX - box.left - RULER.pad) / (width - 2 * RULER.pad);
    setPrice(RULER.min + share * (RULER.max - RULER.min));
  };
  node.addEventListener("pointerdown", (event) => {
    if (event.target.classList.contains("hit")) return;
    dragging = true;
    node.setPointerCapture(event.pointerId);
    move(event);
  });
  node.addEventListener("pointermove", (event) => dragging && move(event));
  for (const type of ["pointerup", "pointercancel"]) node.addEventListener(type, () => (dragging = false));
  $("#price").addEventListener("input", (event) => setPrice(Number(event.target.value)));
}

/* ---------- scatter: area against price ---------- */
function drawScatter() {
  const node = $("#scatter");
  const height = 340;
  const width = frame(node, height);
  const x = scale(60, 110, 40, width - 16);
  const y = scale(lowest - 1, 14, height - 42, 14);
  const advice = ADVICE[state.condition];

  for (let v = Math.ceil((lowest - 1) / 2) * 2; v <= 14; v += 2) {
    svg("line", { x1: 40, x2: width - 16, y1: y(v), y2: y(v), class: "grid" }, node);
    label(node, 32, y(v) + 4, `${v} tr`, { "text-anchor": "end" });
  }
  for (let v = 60; v <= 110; v += 10) label(node, x(v), height - 22, `${v}`);
  label(node, width - 16, height - 4, "Diện tích (m²)", { "text-anchor": "end" });

  svg("line", { x1: x(TARGET_AREA), x2: x(TARGET_AREA), y1: y(advice.floor), y2: y(advice.ask), class: "band" }, node);
  label(node, x(TARGET_AREA) + 12, (y(advice.floor) + y(advice.ask)) / 2 + 4, width < 500 ? "Bạn" : "Căn của bạn", { class: "strong", "text-anchor": "start" });

  // flats sharing a spot are fanned out sideways
  const spots = {};
  for (const l of priced.filter((l) => l.area)) (spots[`${l.area}|${l.price}`] ??= []).push(l);
  for (const group of Object.values(spots)) {
    group.forEach((l, i) => mark(node, l, x(l.area) + (i - (group.length - 1) / 2) * 13, y(l.price)));
  }
}

/* ---------- strip: unit price by furniture ---------- */
function drawStrip() {
  const node = $("#strip");
  const rows = ["basic", "full", "new", null]
    .map((key) => ({ key, items: priced.filter((l) => l.furniture === key && l.area) }))
    .filter((row) => row.items.length);
  const rowHeight = 62;
  const height = rows.length * rowHeight + 36;
  const width = frame(node, height);
  const left = 92;
  const units = rows.flatMap((row) => row.items.map(unit));
  const from = Math.floor((Math.min(...units) - 5) / 10) * 10;
  const to = Math.ceil((Math.max(...units) + 5) / 10) * 10;
  const x = scale(from, to, left, width - 16);

  for (let v = from; v <= to; v += width < 500 ? 20 : 10) {
    svg("line", { x1: x(v), x2: x(v), y1: 4, y2: height - 30, class: "grid" }, node);
    label(node, x(v), height - 14, `${v}k`);
  }
  label(node, 4, height - 14, "mỗi m²", { "text-anchor": "start" });

  rows.forEach((row, i) => {
    const mid = i * rowHeight + rowHeight / 2;
    const middle = median(row.items.map(unit));
    label(node, 4, mid, FURNITURE[row.key], { class: "strong", "text-anchor": "start" });
    label(node, 4, mid + 16, `${row.items.length} căn`, { "text-anchor": "start" });
    if (row.items.length > 1) {
      svg("line", { x1: x(middle), x2: x(middle), y1: mid - 22, y2: mid + 22, class: "median" }, node);
    }
    const placed = [];
    for (const l of [...row.items].sort((a, b) => unit(a) - unit(b))) {
      const px = x(unit(l));
      const level = placed.filter((other) => Math.abs(other - px) < 13).length;
      placed.push(px);
      mark(node, l, px, mid + [0, -14, 14, -26, 26][level % 5]);
    }
  });
}

/* ---------- 100 m² comparables ---------- */
function drawComps() {
  const comps = vb.filter((l) => l.area >= 95).sort((a, b) => a.price - b.price);
  $("#comps").replaceChildren(...comps.map((l) => {
    const card = document.createElement("button");
    card.type = "button";
    card.className = "comp";
    card.innerHTML = `${l.photos[0] ? `<img src="${l.photos[0]}" alt="Ảnh căn ${fmt(l.area)} m²" loading="lazy">` : ""}
      <div><strong>${fmt(l.price)} triệu</strong>
      <span>${fmt(l.area)} m², ${fmt(l.beds)} phòng ngủ, nội thất ${FURNITURE[l.furniture].toLowerCase()}. Đăng ngày ${day(l.date)}. Mã ${l.id}${repostsOf(l).length ? `, còn được đăng lại ở tin ${repostsOf(l).join(", ")}` : ""}.</span></div>`;
    card.addEventListener("click", () => openDetail(l));
    return card;
  }));
}

/* ---------- full list ---------- */
const SORTS = {
  "price-desc": [(l) => l.price, -1],
  "price-asc": [(l) => l.price, 1],
  "area-desc": [(l) => l.area, -1],
  "unit-asc": [unit, 1],
  "date-desc": [(l) => l.date, -1],
};

function drawList() {
  const hidden = $("#show-hidden").checked;
  const [key, direction] = SORTS[$("#sort").value];
  const rows = (hidden ? all : unique)
    .filter((l) => state.group === "all" || l.group === state.group)
    .sort((a, b) => {
      const [p, q] = [key(a), key(b)];
      if (p == null || q == null) return (p == null) - (q == null); // unknowns last
      return p === q ? 0 : (p > q ? 1 : -1) * direction;
    });

  $("#listings").replaceChildren(...rows.map((l) => {
    const item = document.createElement("li");
    const note = l.duplicateOf ? `Trùng ${l.duplicateOf}` : "";
    if (note) item.className = "dim";
    const meta = [
      where(l),
      l.area ? `${fmt(l.area)} m²` : "chưa rõ diện tích",
      l.beds ? `${fmt(l.beds)} ngủ` : null,
      `đồ ${FURNITURE[l.furniture].toLowerCase()}`,
      `đăng ${day(l.date)}`,
    ].filter(Boolean).join(", ");
    item.innerHTML = `<button type="button" class="row">
      ${l.photos[0] ? `<img class="thumb" src="${l.photos[0]}" alt="" loading="lazy">` : `<span class="thumb">${l.id}</span>`}
      <span><span class="row-title"><i class="${l.group}"></i>${l.place}${note ? `<span class="flag-note">${note}</span>` : ""}</span>
      <span class="row-meta">${meta}</span></span>
      <span class="row-price">${l.price
        ? `<b>${tr(l.price)}</b><small>${unit(l) ? `${fmt(unit(l), 0)}k/m²` : ""}</small>`
        : "<small>Chưa ghi giá</small>"}</span></button>`;
    item.firstElementChild.addEventListener("click", () => openDetail(l));
    return item;
  }));
}

/* ---------- detail dialog ---------- */
function openDetail(l) {
  hideTip();
  const facts = [
    ...(where(l) ? [["Vị trí", where(l)]] : []),
    ["Giá rao", l.price ? `${tr(l.price)} mỗi tháng` : "chưa ghi"],
    ["Diện tích", l.area ? `${fmt(l.area)} m²` : "không rõ"],
    ["Đơn giá", unit(l) ? `${fmt(unit(l), 0)} nghìn mỗi m²` : "không tính được"],
    ["Phòng ngủ", l.beds ? fmt(l.beds) : "không rõ"],
    ["Nội thất", FURNITURE[l.furniture]],
    ["Ngày đăng", day(l.date)],
    ...(l.duplicateOf ? [["Trùng với", `tin ${l.duplicateOf}`]] : []),
    ...(repostsOf(l).length ? [["Đăng lại ở", `tin ${repostsOf(l).join(", ")}`]] : []),
  ];
  $("#detail-body").innerHTML = `
    <h2 id="detail-title">${l.place} <small class="muted">${l.id}</small></h2>
    ${l.photos.length ? `<img class="photo-main" src="${l.photos[0]}" alt="Ảnh căn hộ ${l.id}">
      <div class="photo-strip">${l.photos.map((src, i) =>
        `<button type="button" aria-label="Ảnh ${i + 1}" aria-current="${i === 0}"><img src="${src}" alt=""></button>`).join("")}</div>`
      : '<p class="muted">Tin này không có ảnh được lưu.</p>'}
    <dl class="facts">${facts.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
    ${l.link ? `<a class="post-link" href="${l.link}" target="_blank" rel="noopener noreferrer">Mở bài đăng trên Facebook</a>`
      : '<p class="muted">Chưa lưu được link bài gốc.</p>'}`;
  const buttons = [...document.querySelectorAll(".photo-strip button")];
  buttons.forEach((button, i) => button.addEventListener("click", () => {
    $(".photo-main").src = l.photos[i];
    buttons.forEach((b) => b.setAttribute("aria-current", String(b === button)));
  }));
  $("#detail").showModal();
}

/* ---------- start ---------- */
function summarise() {
  for (const node of document.querySelectorAll(".radius")) node.textContent = `${window.RADIUS} m`;
  $("#inner-count").textContent = window.NEAR_INSIDE_200;
  $("#updated").textContent = day(window.UPDATED);
  const seventy = vb.filter((l) => l.area >= 68 && l.area < 80);
  $("#small-range").textContent = range(seventy);
  const xala = priced.filter((l) => l.place.startsWith("Xa La") && l.area);
  const areas = xala.map((l) => l.area);
  $("#xala-range").textContent = `${range(xala)} cho căn ${Math.min(...areas)} đến ${Math.max(...areas)} m²`;
  $("#list-summary").textContent =
    `${all.length} tin trong bán kính ${window.RADIUS} m, ${priced.length} căn có giá sau khi gộp tin trùng. Giá giữa ở Viện Bỏng là ${tr(median(vb.map((l) => l.price)))} (phần lớn là căn 70 đến 78 m²).`;
  $("#trust-count").textContent =
    `${vb.length} căn có giá ở Viện Bỏng và ${priced.length - vb.length} căn lân cận.`;
}

function drawCharts() {
  drawRuler();
  drawScatter();
  drawStrip();
}

$("#price").min = RULER.min;
summarise();
drawComps();
drawList();
drawStrip();
setCondition(state.condition);
bindRuler();

$("#condition").addEventListener("change", (event) => setCondition(event.target.value));
$("#sort").addEventListener("change", drawList);
$("#show-hidden").addEventListener("change", drawList);
$("#area-filter").addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  state.group = button.dataset.group;
  for (const b of $("#area-filter").children) b.setAttribute("aria-pressed", String(b === button));
  drawList();
});
$("#detail").addEventListener("click", (event) => event.target === event.currentTarget && event.currentTarget.close());

let resizeTimer;
addEventListener("resize", () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(drawCharts, 120);
});
document.fonts?.ready.then(drawCharts);
