/* Lift & Shift · the tutorial certificate. The game makes fun of certifications the whole way through, so finishing the
   hands-on tutorial naturally earns one. The player types a name on the finish screen, sees it drawn on a preview and
   downloads it as a one-page PDF (US Letter, landscape).

   The certificate is drawn on a canvas (so any name in any script renders with the system's fonts) and the PDF wraps
   that drawing as one JPEG image. The PDF writer is the smallest one that works: a catalog, a page, one image and a
   cross-reference table, with no dependencies. Nothing leaves the device: the file is made here and saved by the browser.

   This file loads before the game. The game calls window.LasCert() once and keeps the result as CERT (null if this file
   didn't load, which hides the certificate). It never touches the game's state and uses no randomness: the credential
   ID is a hash of the name and the date. Nothing animates. */
(() => {
"use strict";
window.LasCert = () => {
const W = 1100, H = 850;                  // drawing units: US Letter landscape, 11 x 8.5 in at 100 units per inch
const PDF_W = 792, PDF_H = 612;           // the same page in PDF points
const PRINT = 2.4;                        // the PDF image is 2640 x 2040 px (240 dpi): sharp in print, under iOS's canvas limit
const MAX = 48;                           // longest name it will print
const LOGO = "./assets/lift-and-shift-logo.png";
const DISP = '"Chakra Petch","Segoe UI",system-ui,sans-serif', BODY = '"IBM Plex Sans","Segoe UI",system-ui,sans-serif';
const SERIF = 'Georgia,"Times New Roman",Times,serif', HAND = '"Segoe Script","Snell Roundhand","Brush Script MT","Lucida Handwriting",cursive';
const INK = "#1d2a33", NAVY = "#0e1a23", GOLD = "#b8741a", AMBER = "#e9a23b", MUTED = "#5d6b75", PAPER = "#fbf6e9";
const SKILLS = "Carrying a server. Holding E. Closing tickets. Answering email (skimmed). Putting out one (1) fire. " +
  "Finding a server everyone forgot. Sealing a leak. Reading a report all the way to the end.";

/* ==== Assets ==== */
let logo = null, logoP = null;
function ready() { // the logo and the game's fonts; drawing before they arrive still works, just plainer
  if (!logoP) logoP = new Promise(res => {
    const im = new Image(); im.onload = () => { logo = im; res(); }; im.onerror = () => res(); im.src = LOGO;
  });
  const fonts = document.fonts && document.fonts.load
    ? Promise.all([`700 40px "Chakra Petch"`, `400 16px "IBM Plex Sans"`, `600 16px "IBM Plex Sans"`].map(f => document.fonts.load(f).catch(() => null)))
    : Promise.resolve();
  return Promise.all([logoP, fonts]);
}

/* ==== Text ==== */
function clean(s) { // one line, no control characters, at most MAX characters (whole graphemes where the browser can tell)
  s = String(s == null ? "" : s).replace(/[\p{Cc}\p{Zl}\p{Zp}]/gu, " ").replace(/\s+/g, " ").trim();
  const parts = typeof Intl !== "undefined" && Intl.Segmenter ? [...new Intl.Segmenter().segment(s)].map(x => x.segment) : [...s];
  return parts.slice(0, MAX).join("").trim();
}
function credId(name, date) { // FNV-1a of the name and the day: the same person on the same day gets the same ID
  let h = 0x811c9dc5;
  for (const ch of name + "|" + date) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  const x = h.toString(16).toUpperCase().padStart(8, "0");
  return `LAS-CAME-${x.slice(0, 4)}-${x.slice(4)}`;
}
const today = d => (d || new Date()).toLocaleDateString(undefined, {year: "numeric", month: "long", day: "numeric"});
function fit(c, text, font, size, maxW) { // the largest size up to `size` at which text fits maxW
  for (; size > 10; size -= 2) { c.font = font(size); if (c.measureText(text).width <= maxW) break; }
  return size;
}
function wrap(c, text, maxW) {
  const out = []; let line = "";
  for (const w of text.split(" ")) { const t = line ? line + " " + w : w; if (line && c.measureText(t).width > maxW) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line); return out;
}
function spaced(c, text, x, y, gap) { // centred text with extra letter spacing (canvas letterSpacing isn't everywhere yet)
  const chars = [...text], ws = chars.map(ch => c.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0) + gap * (chars.length - 1);
  let cx = x - total / 2; c.textAlign = "left";
  chars.forEach((ch, i) => { c.fillText(ch, cx, y); cx += ws[i] + gap; });
  c.textAlign = "center";
}
function arcText(c, text, r, mid, inside) { // text around a circle, centred on angle `mid` (radians, 0 = up, clockwise); `inside` reads upright along the bottom
  const chars = [...text], ws = chars.map(ch => c.measureText(ch).width), total = ws.reduce((a, b) => a + b, 0);
  let a = mid - (inside ? -1 : 1) * total / 2 / r;
  chars.forEach((ch, i) => {
    const step = ws[i] / r, at = a + (inside ? -1 : 1) * step / 2;
    c.save(); c.rotate(at); c.translate(0, -r); if (inside) c.rotate(Math.PI); c.fillText(ch, 0, 0); c.restore();
    a += (inside ? -1 : 1) * step;
  });
}

/* ==== Drawing ==== */
function corner(c, x, y, sx, sy) { // a circuit trace in each inner corner, like the logo's
  c.save(); c.translate(x, y); c.scale(sx, sy);
  c.strokeStyle = GOLD; c.fillStyle = GOLD; c.lineWidth = 2.5;
  c.beginPath(); c.moveTo(0, 70); c.lineTo(0, 22); c.lineTo(22, 0); c.lineTo(70, 0); c.stroke();
  c.beginPath(); c.moveTo(14, 70); c.lineTo(14, 40); c.lineTo(40, 14); c.lineTo(52, 14); c.stroke();
  for (const [px, py] of [[0, 70], [70, 0], [14, 70], [52, 14]]) { c.beginPath(); c.arc(px, py, 4, 0, 7); c.fill(); }
  c.restore();
}
function seal(c, x, y) { // a gold starburst with two ribbon tails
  c.save(); c.translate(x, y);
  c.fillStyle = "#8f2d24";
  for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 22, 30); c.lineTo(s * 44, 96); c.lineTo(s * 32, 86); c.lineTo(s * 22, 102); c.lineTo(s * 4, 40); c.closePath(); c.fill(); }
  const g = c.createRadialGradient(-20, -24, 6, 0, 0, 78); g.addColorStop(0, "#ffe39a"); g.addColorStop(0.55, "#f1b54a"); g.addColorStop(1, "#b8741a");
  c.fillStyle = g; c.beginPath();
  for (let i = 0; i < 64; i++) { const a = i / 64 * Math.PI * 2, r = i % 2 ? 66 : 74; c.lineTo(Math.sin(a) * r, -Math.cos(a) * r); }
  c.closePath(); c.fill();
  c.strokeStyle = "rgba(90,50,10,.55)"; c.lineWidth = 1.5;
  c.beginPath(); c.arc(0, 0, 60, 0, 7); c.stroke(); c.beginPath(); c.arc(0, 0, 40, 0, 7); c.stroke();
  c.fillStyle = "#5a3208"; c.textAlign = "center"; c.textBaseline = "middle";
  c.font = `700 10.5px ${DISP}`;
  arcText(c, "CERTIFIED-ISH ★ NO EXAM", 50, 0, false);
  arcText(c, "★ NO PROCTOR ★", 50, Math.PI, true);
  c.font = `700 22px ${DISP}`; c.fillText("100%", 0, -5);
  c.font = `700 8.5px ${DISP}`; c.fillText("ATTENDANCE", 0, 13);
  c.restore();
}
function sign(c, x, sig, who, role) {
  const y = 690;
  c.fillStyle = NAVY; c.font = `34px ${HAND}`; c.textAlign = "center"; c.fillText(sig, x, y - 12);
  c.strokeStyle = INK; c.lineWidth = 1.2; c.beginPath(); c.moveTo(x - 130, y); c.lineTo(x + 130, y); c.stroke();
  c.fillStyle = INK; c.font = `600 15px ${BODY}`; c.fillText(who, x, y + 22);
  c.fillStyle = MUTED; c.font = `italic 13px ${SERIF}`; c.fillText(role, x, y + 40);
}
/* Draws the certificate on canvas `cv` (any size with an 11:8.5 shape). o: {name, date (a Date), co (the firm's name)}. */
function draw(cv, o = {}) {
  const c = cv.getContext("2d"), k = cv.width / W, name = clean(o.name) || "Your Name Here", when = today(o.date);
  c.setTransform(k, 0, 0, k, 0, 0); c.textBaseline = "alphabetic"; c.textAlign = "center";
  c.fillStyle = PAPER; c.fillRect(0, 0, W, H);
  // a faint watermark, because it's true
  c.save(); c.translate(W / 2, H / 2 + 30); c.rotate(-0.32); c.fillStyle = "rgba(14,26,35,.035)"; c.font = `700 120px ${DISP}`; c.fillText("NOT ACCREDITED", 0, 40); c.restore();
  // borders: navy frame, gold rule, circuit corners
  c.strokeStyle = NAVY; c.lineWidth = 14; c.strokeRect(22, 22, W - 44, H - 44);
  c.strokeStyle = AMBER; c.lineWidth = 3; c.strokeRect(40, 40, W - 80, H - 80);
  c.strokeStyle = GOLD; c.lineWidth = 1; c.strokeRect(48, 48, W - 96, H - 96);
  corner(c, 62, 62, 1, 1); corner(c, W - 62, 62, -1, 1); corner(c, 62, H - 62, 1, -1); corner(c, W - 62, H - 62, -1, -1);
  if (logo) c.drawImage(logo, W / 2 - 66, 50, 132, 132);
  else { c.fillStyle = NAVY; c.font = `700 36px ${DISP}`; c.fillText("LIFT & SHIFT", W / 2, 130); }
  c.fillStyle = NAVY; c.font = `700 42px ${DISP}`; spaced(c, "CERTIFICATE OF COMPLETION", W / 2, 240, 6);
  c.fillStyle = INK; c.font = `italic 21px ${SERIF}`; c.fillText("This certifies that", W / 2, 306);
  const ns = fit(c, name, s => `${s}px ${SERIF}`, 62, 700);
  c.fillStyle = NAVY; c.font = `${ns}px ${SERIF}`; c.fillText(name, W / 2, 374);
  c.strokeStyle = GOLD; c.lineWidth = 1.5; c.beginPath(); c.moveTo(220, 392); c.lineTo(W - 220, 392); c.stroke();
  c.fillStyle = INK; c.font = `18px ${SERIF}`;
  c.fillText("completed the Hands on Tutorial at Paperclip Supply Co. and is hereby recognized as a", W / 2, 428);
  const cred = "CERTIFIED ASSOCIATE TO THE MIGRATION ENGINEER"; c.fillStyle = GOLD; fit(c, cred, s => `700 ${s}px ${DISP}`, 30, 860); spaced(c, cred, W / 2, 474, 2);
  c.fillStyle = MUTED; c.font = `14px ${BODY}`;
  c.fillText("LS-CAME · Level 0 of 11 · above the intern, below the printer", W / 2, 500);
  c.fillStyle = INK; c.font = `13.5px ${BODY}`;
  const lines = wrap(c, "Skills verified by a paperclip: " + SKILLS, 740);
  lines.forEach((l, i) => c.fillText(l, W / 2, 528 + i * 19));
  sign(c, 245, "P. Clip", "A Senior Paperclip", "Principal Fastening Architect");
  seal(c, W / 2, 636);
  sign(c, W - 245, "VP", "The VP of Strategic Synergies", o.co || "Lift & Shift Consulting Ltd.");
  c.fillStyle = MUTED; c.font = `11.5px ${BODY}`;
  c.fillText(`Issued ${when}  ·  Credential ID ${credId(name, when)}  ·  Verify at: just trust us`, W / 2, 758);
  c.fillText("Valid for 90 days or until the next cloud rebrand, whichever comes first. Renewal: $399 and a 3-question multiple-choice exam.", W / 2, 774);
  c.fillText("Recognized by no accrediting body, including this one. Not a substitute for actually doing it.", W / 2, 790);
  c.setTransform(1, 0, 0, 1, 0, 0);
  return name;
}

/* ==== PDF ==== */
function jpeg(cv) { // the canvas as JPEG bytes
  return new Promise(res => {
    const fromURL = () => { const b = atob(cv.toDataURL("image/jpeg", 0.9).split(",")[1]), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); res(u); };
    if (!cv.toBlob) return fromURL();
    cv.toBlob(b => b ? b.arrayBuffer().then(a => res(new Uint8Array(a)), fromURL) : fromURL(), "image/jpeg", 0.9);
  });
}
/* A one-page PDF showing one JPEG (w x h pixels) over the whole page. Returns its bytes. */
function pdfBytes(img, w, h, title) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = x => { const b = typeof x === "string" ? enc.encode(x) : x; parts.push(b); len += b.length; };
  const str = s => "(" + String(s).replace(/[^\x20-\x7e]/g, "").replace(/[\\()]/g, "\\$&") + ")"; // ASCII only in the Info title
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); for (const b of [].concat(body)) put(b); put("\nendobj\n"); };
  const cmd = `q ${PDF_W} 0 0 ${PDF_H} 0 0 cm /Im0 Do Q`;
  put("%PDF-1.4\n"); put(new Uint8Array([0x25, 0xe2, 0xe3, 0xcf, 0xd3, 0x0a]));
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PDF_W} ${PDF_H}] /Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R >>`);
  obj(4, [`<< /Length ${cmd.length} >>\nstream\n${cmd}\nendstream`]);
  obj(5, [`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${img.length} >>\nstream\n`, img, "\nendstream"]);
  obj(6, `<< /Title ${str(title)} /Author (Lift & Shift Consulting Ltd.) /Producer (Lift & Shift) >>`);
  const xref = len;
  put(`xref\n0 7\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("")}`);
  put(`trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(len); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
/* The certificate as a PDF Blob, drawn at print resolution. */
async function pdf(o = {}) {
  await ready();
  const cv = document.createElement("canvas"); cv.width = Math.round(W * PRINT); cv.height = Math.round(H * PRINT);
  const name = draw(cv, o), img = await jpeg(cv);
  cv.width = cv.height = 0; // let the big canvas go
  return new Blob([pdfBytes(img, Math.round(W * PRINT), Math.round(H * PRINT), `Certificate of Completion: ${name}`)], {type: "application/pdf"});
}
function fileName(name) { // ASCII letters and digits from the name, or just "certificate"
  const slug = clean(name).normalize("NFKD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").replace(/_/g, "").slice(0, 40);
  return `Lift-and-Shift-certificate${slug ? "-" + slug : ""}.pdf`;
}
async function download(o = {}) {
  const blob = await pdf(o), url = URL.createObjectURL(blob), a = document.createElement("a");
  a.href = url; a.download = fileName(o.name); a.rel = "noopener"; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
  return blob;
}
return {W, H, MAX, ready, draw, pdf, pdfBytes, download, clean, credId, fileName};
};
})();
