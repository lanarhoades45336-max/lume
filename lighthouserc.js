module.exports = {
  ci: {
    collect: {
      url: [
        "http://127.0.0.1:12000/",
        "http://127.0.0.1:12000/explore",
        "http://127.0.0.1:12000/login",
        "http://127.0.0.1:12000/offline",
      ],
      numberOfRuns: 3,
      settings: {
        configPath: "./tools/lighthouse.config.cjs",
        preset: "desktop",
        chromeFlags: "--headless=new --no-sandbox --disable-dev-shm-usage",
        onlyCategories: ["performance", "accessibility", "best-practices", "seo"],
      },
    },
    assert: {
      assertions: {
        "largest-contentful-paint": ["error", { maxNumericValue: 1500 }],
        "cumulative-layout-shift": ["error", { maxNumericValue: 0.02 }],
        "interaction-to-next-paint": ["error", { maxNumericValue: 100 }],
        "total-blocking-time": ["error", { maxNumericValue: 200 }],
        interactive: ["error", { maxNumericValue: 1500 }],
        "categories:accessibility": ["error", { minScore: 0.9 }],
      },
    },
    upload: { target: "filesystem", outputDir: ".lighthouseci" },
  },
};
