import { readFileSync, existsSync } from "node:fs";

const root = "public/superadobe";
const requiredFiles = [
  `${root}/index.html`,
  `${root}/library.html`,
  `${root}/README.md`,
  `${root}/sw.js`
];
for (const file of requiredFiles) {
  if (!existsSync(file)) throw new Error(`Missing required file: ${file}`);
}
const html = readFileSync(`${root}/index.html`, "utf8");
const library = readFileSync(`${root}/library.html`, "utf8");

if (!/<html[^>]*lang=["']ar["'][^>]*dir=["']rtl["']|<html[^>]*dir=["']rtl["'][^>]*lang=["']ar["']/.test(html)) {
  throw new Error("Studio must declare Arabic language and RTL direction");
}
for (const id of ["plan", "shapes", "labels", "geometryAlerts", "export", "save", "apply", "recalc"]) {
  if (!new RegExp(`id=["']${id}["']`).test(html)) throw new Error(`Missing studio element: ${id}`);
}
if (!html.includes('href="library.html"')) throw new Error("Studio header must link to the resource library");
if (!html.includes('id="dxfBtn"') || !html.includes('id="dxfUnits"')) throw new Error("DXF reference import controls are missing");
if (!html.includes('id="threeView"') || !html.includes("function draw3D")) throw new Error("Interactive 3D dome preview is missing");
if (!html.includes('id="doorWidth"') || !html.includes('id="windowWidth"') || !html.includes('id="windowHeight"')) throw new Error("Opening dimension controls are missing");
if (!html.includes("[[a,r.h,true],[a+r.t,r.h+r.t,false]]")) throw new Error("Inner/outer shell preview is missing");
if (!html.includes('class","inner-wall"') || !html.includes(".inner-wall{")) throw new Error("2D inner wall boundary is missing");
if (!html.includes('navigator.serviceWorker.register("./sw.js"')) throw new Error("Offline service worker is not registered");
if (!/<script[^>]*>[\s\S]*?<\/script>/i.test(html)) throw new Error("No inline application script found");
const scripts = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/gi)].map(m => m[1]).filter(s => s.trim());
for (const [i, source] of scripts.entries()) {
  try { new Function(source); }
  catch (error) { throw new Error(`Inline JavaScript #${i + 1} syntax error: ${error.message}`); }
}
const links = [...library.matchAll(/<a\s+[^>]*href=["']([^"']+)["']/gi)].map(m => m[1]);
if (links.length < 10) throw new Error(`Expected curated source links; found ${links.length}`);
if (!library.includes("One Community") || !library.includes("Natural Building Blog") || !library.includes("Appropedia")) {
  throw new Error("Resource library is missing a required reference category");
}

const appScript = scripts.find(source => source.includes("function parseDXF"));
if (!appScript) throw new Error("Offline DXF parser is missing");
const parserStart = appScript.indexOf("function parseDXF");
let parserDepth = 0, parserEnd = -1;
for (let i = appScript.indexOf("{", parserStart); i < appScript.length; i++) {
  if (appScript[i] === "{") parserDepth++;
  if (appScript[i] === "}" && --parserDepth === 0) { parserEnd = i + 1; break; }
}
const parserSource = parserStart >= 0 && parserEnd > parserStart ? appScript.slice(parserStart, parserEnd) : "";
if (!parserSource) throw new Error("DXF parser function could not be isolated");
const parseDXF = new Function("return (" + parserSource + ")")();
const sampleDXF = [
  "0","SECTION","2","ENTITIES",
  "0","LINE","10","0","20","0","11","1000","21","0",
  "0","CIRCLE","10","1000","20","1000","40","500",
  "0","ARC","10","0","20","0","40","250","50","0","51","90",
  "0","LWPOLYLINE","70","1","10","0","20","0","10","1000","20","0","10","1000","20","1000",
  "0","ENDSEC","0","EOF"
].join("\n");
const parsedDXF = parseDXF(sampleDXF, 0.001);
if (parsedDXF.entities.length !== 4 || Math.abs(parsedDXF.bounds.maxX - 1.5) > 1e-8) {
  throw new Error("DXF parser regression: entity count or millimetre conversion is incorrect");
}
if (!parsedDXF.entities.some(entity => entity.type === "polyline" && entity.closed)) {
  throw new Error("DXF parser regression: closed LWPOLYLINE was not preserved");
}
const openingStart = appScript.indexOf("function openingArea");
let openingDepth = 0, openingEnd = -1;
for (let i = appScript.indexOf("{", openingStart); i < appScript.length; i++) {
  if (appScript[i] === "{") openingDepth++;
  if (appScript[i] === "}" && --openingDepth === 0) { openingEnd = i + 1; break; }
}
if (openingStart < 0 || openingEnd < 0) throw new Error("Opening area function could not be isolated");
const openingArea = new Function("return (" + appScript.slice(openingStart, openingEnd) + ")")();
const openingFixture = { doors: 2, doorWidth: 0.9, door: 2, windows: 3, windowWidth: 1.2, windowHeight: 1 };
if (Math.abs(openingArea(openingFixture) - 7.2) > 1e-8) throw new Error("Opening area regression: expected 7.2 square metres");
if (openingArea({ doors: 0, windows: 0 }) !== 0) throw new Error("Opening area regression: zero openings must total zero");
const relationStart = appScript.indexOf("function circleRelation");
let relationDepth = 0, relationEnd = -1;
for (let i = appScript.indexOf("{", relationStart); i < appScript.length; i++) {
  if (appScript[i] === "{") relationDepth++;
  if (appScript[i] === "}" && --relationDepth === 0) { relationEnd = i + 1; break; }
}
if (relationStart < 0 || relationEnd < 0) throw new Error("Circle relation function could not be isolated");
const circleRelation = new Function("return (" + appScript.slice(relationStart, relationEnd) + ")")();
const room = (x, d = 4) => ({ x, y: 0, d, t: 0.5 });
const relationCases = [[room(0),room(6),"separate"],[room(0),room(5),"tangent"],[room(0),room(4),"intersect"],[room(0),room(0.5,2),"contained"]];
for (const [a,b,expected] of relationCases) {
  const result = circleRelation(a,b);
  if (result.kind !== expected) throw new Error(`Circle relation regression: expected ${expected}, got ${result.kind}`);
}

const visibleStart = appScript.indexOf("function circleVisibleSegments");
let visibleDepth = 0, visibleEnd = -1;
for (let i = appScript.indexOf("{", visibleStart); i < appScript.length; i++) {
  if (appScript[i] === "{") visibleDepth++;
  if (appScript[i] === "}" && --visibleDepth === 0) { visibleEnd = i + 1; break; }
}
if (visibleStart < 0 || visibleEnd < 0) throw new Error("Visible circle segment function could not be isolated");
const circleVisibleSegments = new Function("return (" + appScript.slice(visibleStart, visibleEnd) + ")")();
const roomA = room(0, 4), roomB = room(3, 4);
const visible = circleVisibleSegments(roomA, 2, [roomA, roomB], p => p.d / 2);
const visibleAngle = visible.reduce((sum, segment) => sum + segment[1] - segment[0], 0);
const expectedVisibleAngle = Math.PI * 2 - 2 * Math.acos(0.75);
if (visible.length === 0 || Math.abs(visibleAngle - expectedVisibleAngle) > 1e-6) {
  throw new Error("Visible wall arc regression: overlap clipping angle is incorrect");
}
if (circleVisibleSegments(roomA, 2, [roomA, room(0, 6)], p => p.d / 2).length !== 0) {
  throw new Error("Visible wall arc regression: a fully covered circle boundary must be hidden");
}
const duplicateA = room(0, 4), duplicateB = room(0, 4);
if (circleVisibleSegments(duplicateB, 2, [duplicateA, duplicateB], p => p.d / 2).length !== 0) {
  throw new Error("Visible wall arc regression: duplicate concentric boundaries must be drawn once");
}
const unoccluded = circleVisibleSegments(roomA, 2, [roomA, room(8, 4)], p => p.d / 2);
if (unoccluded.length !== 1 || Math.abs(unoccluded[0][1] - unoccluded[0][0] - Math.PI * 2) > 1e-6) {
  throw new Error("Visible wall arc regression: a disjoint circle must preserve a full boundary");
}
const unionStart = appScript.indexOf("function unionAreaOfCircles");
let unionDepth = 0, unionEnd = -1;
for (let i = appScript.indexOf("{", unionStart); i < appScript.length; i++) {
  if (appScript[i] === "{") unionDepth++;
  if (appScript[i] === "}" && --unionDepth === 0) { unionEnd = i + 1; break; }
}
if (unionStart < 0 || unionEnd < 0) throw new Error("Union footprint function could not be isolated");
const unionAreaOfCircles = new Function("return (" + appScript.slice(unionStart, unionEnd) + ")")();
const unionCases = [
  [[{x:0,y:0,d:2}], Math.PI, "single circle"],
  [[{x:0,y:0,d:2},{x:3,y:0,d:2}], 2*Math.PI, "disjoint circles"],
  [[{x:0,y:0,d:2},{x:0,y:0,d:2}], Math.PI, "coincident circles"],
  [[{x:0,y:0,d:4},{x:0,y:0,d:2}], 4*Math.PI, "contained circle"],
  [[{x:0,y:0,d:2},{x:1,y:0,d:2}], 2*Math.PI-(2*Math.acos(0.5)-Math.sqrt(3)/2), "overlapping circles"]
];
for (const [items, expected, label] of unionCases) {
  if (Math.abs(unionAreaOfCircles(items)-expected) > 1e-6) throw new Error(`Union footprint regression: ${label}`);
}
for (const token of ["id=\"addCorridor\"","id=\"removeCorridor\"","function draw3D()","corridors.forEach","sds.corridors","corridorArea"]) { if (!appHtml.includes(token)) throw new Error(`Missing corridor feature: ${token}`); }
console.log(`Superadobe checks passed: ${requiredFiles.length} files, ${scripts.length} script(s), ${links.length} links.`);
