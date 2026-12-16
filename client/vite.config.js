import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
    plugins: [react()],
    server: {
        // The Cognito app client only allows http://localhost:3000/callback, so never fall back to another port.
        port: 3000,
        strictPort: true,
        // The local API (npm run dev:api) stands in for API Gateway; same-origin like CloudFront.
        proxy: { "/api": "http://localhost:3001" }
    },
    build: {
        // The CDK web stack deploys client/build and gives static/* a long cache lifetime.
        outDir: "build",
        assetsDir: "static",
        emptyOutDir: true
    },
    test: {
        environment: "jsdom",
        setupFiles: ["./src/test-setup.js"]
    }
});
