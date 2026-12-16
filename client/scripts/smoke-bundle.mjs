// Starts the production bundle in a jsdom page and checks that the app renders without errors.
//
// The unit tests can't catch a dependency that crashes when it loads as a strict ES module (Vitest runs
// dependencies through Node's loader instead), and nothing else runs the built JavaScript before it
// ships. A crash like that leaves a blank page. Run after `npm run build`: `npm run smoke`.
import { readdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const buildDir = resolve(import.meta.dirname, "..", process.argv[2] ?? "build");
const TIMEOUT_MS = 5000;

// Writes to stderr directly: console.error is replaced below to capture the app's own errors.
const fail = (message, details = []) => {
    process.stderr.write([`Smoke test failed: ${message}`, ...details.map(detail => `  ${detail}`)].join("\n") + "\n");
    process.exit(1);
};

const bundle = readdirSync(join(buildDir, "static")).find(name => name.endsWith(".js"));
if (!bundle) fail(`no JavaScript bundle in ${join(buildDir, "static")}. Run \`npm run build\` first.`);

// Give the bundle a page to run in, the way a browser would.
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {
    url: "http://localhost:3000/",
    pretendToBeVisual: true
});
for (const key of Object.getOwnPropertyNames(dom.window)) {
    if (key in globalThis) continue;
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
}
// Node defines its own versions of these, so they need replacing rather than adding.
for (const key of ["navigator", "localStorage", "sessionStorage", "location", "document"]) {
    Object.defineProperty(globalThis, key, { value: dom.window[key], configurable: true, writable: true });
}
Object.defineProperty(globalThis, "window", { value: globalThis, configurable: true, writable: true });

const errors = [];
const record = label => error => errors.push(`${label}: ${error?.message ?? error}`);
process.on("unhandledRejection", record("unhandled rejection"));
dom.window.addEventListener("error", event => record("uncaught error")(event.error ?? event.message));
// React reports render errors and invalid markup through console.error.
console.error = (...args) => errors.push(`console.error: ${args.map(String).join(" ")}`);

try {
    await import(pathToFileURL(join(buildDir, "static", bundle)).href);
} catch (error) {
    fail("the bundle threw while loading, so the page would be blank.", [`${error.name}: ${error.message}`]);
}

// The sign-in check is asynchronous, so wait for the app to put something on the page.
const root = dom.window.document.getElementById("root");
const deadline = Date.now() + TIMEOUT_MS;
while (!root.textContent.trim() && Date.now() < deadline) {
    await new Promise(resolveWait => setTimeout(resolveWait, 50));
}

if (!root.textContent.trim()) fail(`nothing rendered within ${TIMEOUT_MS / 1000}s.`, errors);
if (errors.length) fail("the app rendered but reported errors.", errors);

process.stdout.write(`Smoke test passed: ${bundle} rendered "${root.textContent.trim().slice(0, 60)}".\n`);
process.exit(0);
