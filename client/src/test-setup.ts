import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Testing Library only cleans up automatically when the test globals are enabled.
afterEach(cleanup);
// Saved theme choices would otherwise leak from one test into the next.
afterEach(() => window.localStorage.clear());
