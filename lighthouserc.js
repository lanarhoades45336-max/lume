module.exports = {
  ci: {
    collect: {
      url: [
        "http://127.0.0.1:12000/",
        "http://127.0.0.1:12000/explore",
        "http://127.0.0.1:12000/login",
        "http://127.0.0.1:12000/offline",
      ],
      numberOfRuns: 1,
      settings: {
        preset: "desktop",
        chromeFlags: "--headless=new --no-sandbox --disable-dev-shm-usage",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      },
    },
    assert: {
      assertions: {
        "largest-contentful-paint": ["error", { maxNumericValue: 2500 }],
        "cumulative-layout-shift": ["error", { maxNumericValue: 0.1 }],
        // Navigation mode cannot collect INP; tools/verify-perf.mjs enforces the 200 ms
        // budget with a real interaction/RAF probe. Keep the budget visible here as a warning.
        "interaction-to-next-paint": ["warn", { maxNumericValue: 200 }],
        "total-blocking-time": ["error", { maxNumericValue: 200 }],
        interactive: ["error", { maxNumericValue: 3500 }],
        "categories:accessibility": ["error", { minScore: 0.9 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
