import js from "@eslint/js";
import react from "eslint-plugin-react";
import reactHooks from "eslint-plugin-react-hooks";
import globals from "globals";

export default [
    { ignores: ["build/**", "node_modules/**"] },
    js.configs.recommended,
    {
        files: ["**/*.{js,jsx}"],
        languageOptions: {
            ecmaVersion: "latest",
            sourceType: "module",
            globals: globals.browser,
            parserOptions: { ecmaFeatures: { jsx: true } }
        },
        plugins: { react, "react-hooks": reactHooks },
        rules: {
            // Marks components used in JSX as used, so no-unused-vars doesn't flag them.
            "react/jsx-uses-vars": "error",
            "react-hooks/rules-of-hooks": "error",
            "react-hooks/exhaustive-deps": "warn"
        }
    },
    {
        files: ["vite.config.js", "eslint.config.js"],
        languageOptions: { globals: globals.node }
    }
];
