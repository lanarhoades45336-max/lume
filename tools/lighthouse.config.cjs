const { Audit, Gatherer } = require("lighthouse");

/**
 * Lighthouse only scores INP in timespan mode. LHCI always runs navigation mode,
 * so this gatherer clicks a real control after load and records Event Timing.
 * A missing entry is a failed probe, not a zero-millisecond interaction.
 */
class InpProbeGatherer extends Gatherer {
  constructor() {
    super();
    this.meta = { supportedModes: ["navigation"] };
    this.probe = { timing: 0, entries: 0, interactive: false, error: "probe did not run" };
  }

  getArtifact() {
    return this.probe;
  }

  async startInstrumentation(passContext) {
    try {
      await passContext.driver.executionContext.evaluateOnNewDocument(
        () => {
          globalThis.__lumeInpDurations = [];
          globalThis.__lumeInpError = null;
          try {
            new PerformanceObserver((list) => {
              for (const entry of list.getEntries()) {
                globalThis.__lumeInpDurations.push(entry.duration);
              }
            }).observe({ type: "event", buffered: true, durationThreshold: 0 });
          } catch (error) {
            globalThis.__lumeInpError = String(error);
          }
          // Links and forms would navigate away mid-probe. Keep the page alive.
          document.addEventListener(
            "click",
            (event) => {
              if (event.target instanceof Element && event.target.closest("a")) {
                event.preventDefault();
              }
            },
            true,
          );
          document.addEventListener("submit", (event) => event.preventDefault(), true);
        },
        { args: [] },
      );
    } catch (error) {
      this.probe = { timing: 0, entries: 0, interactive: false, error: String(error) };
    }
  }

  async stopInstrumentation(passContext) {
    const { driver } = passContext;
    try {
      const target = await driver.executionContext.evaluate(
        () => {
          const selectors = ["[data-theme-toggle]", "button", "[role=button]", "a[href]"];
          for (const selector of selectors) {
            const element = document.querySelector(selector);
            if (!element) continue;
            const rect = element.getBoundingClientRect();
            if (rect.width < 2 || rect.height < 2) continue;
            return {
              selector,
              x: Math.max(1, Math.round(rect.left + rect.width / 2)),
              y: Math.max(1, Math.round(rect.top + rect.height / 2)),
            };
          }
          return null;
        },
        { args: [] },
      );

      if (!target) {
        this.probe = { timing: 0, entries: 0, interactive: false, error: null };
        return this.probe;
      }

      await driver.defaultSession.sendCommand("Input.dispatchMouseEvent", {
        type: "mousePressed",
        x: target.x,
        y: target.y,
        button: "left",
        buttons: 1,
        clickCount: 1,
      });
      await new Promise((resolve) => setTimeout(resolve, 30));
      await driver.defaultSession.sendCommand("Input.dispatchMouseEvent", {
        type: "mouseReleased",
        x: target.x,
        y: target.y,
        button: "left",
        buttons: 0,
        clickCount: 1,
      });
      await new Promise((resolve) => setTimeout(resolve, 300));

      const result = await driver.executionContext.evaluate(
        () => ({
          durations: globalThis.__lumeInpDurations ?? [],
          error: globalThis.__lumeInpError ?? null,
        }),
        { args: [] },
      );
      const durations = result.durations.filter((value) => Number.isFinite(value));
      this.probe = {
        timing: durations.length > 0 ? Math.max(...durations) : 0,
        entries: durations.length,
        interactive: true,
        error: result.error,
        target: target.selector,
      };
    } catch (error) {
      this.probe = { timing: 0, entries: 0, interactive: true, error: String(error) };
    }
    return this.probe;
  }
}

class InteractionToNextPaint extends Audit {
  static get meta() {
    return {
      id: "interaction-to-next-paint",
      title: "Interaction to Next Paint",
      description:
        "Interaction to Next Paint measures how long the page takes to visibly respond to one trusted click.",
      scoreDisplayMode: "numeric",
      supportedModes: ["navigation", "timespan"],
      requiredArtifacts: ["InpProbe"],
    };
  }

  static async audit(artifacts, context) {
    const probe = artifacts.InpProbe;
    if (!probe || typeof probe !== "object") {
      return {
        score: 0,
        numericValue: 1000,
        numericUnit: "millisecond",
        displayValue: "Probe did not run",
        errorMessage: "INP probe artifact is missing",
      };
    }
    if (probe.error) {
      return {
        score: 0,
        numericValue: 1000,
        numericUnit: "millisecond",
        displayValue: "Probe failed",
        errorMessage: String(probe.error),
      };
    }
    if (probe.interactive === false) {
      return {
        score: null,
        notApplicable: true,
        explanation: "This page has no interactive control to probe.",
      };
    }
    if (!Number.isFinite(probe.timing) || probe.entries === 0) {
      return {
        score: 0,
        numericValue: 1000,
        numericUnit: "millisecond",
        displayValue: "No Event Timing entry",
        errorMessage: "The click produced no Event Timing entry; the probe is not measuring INP.",
      };
    }
    return {
      score: Audit.computeLogNormalScore(
        { p10: context.options.p10 ?? 100, median: 200 },
        probe.timing,
      ),
      numericValue: probe.timing,
      numericUnit: "millisecond",
      displayValue: `${Math.round(probe.timing)} ms`,
    };
  }
}

module.exports = {
  extends: "lighthouse:default",
  settings: {
    formFactor: "desktop",
    throttling: {
      rttMs: 40,
      throughputKbps: 10 * 1024,
      cpuSlowdownMultiplier: 1,
      requestLatencyMs: 0,
      downloadThroughputKbps: 0,
      uploadThroughputKbps: 0,
    },
    screenEmulation: {
      mobile: false,
      width: 1350,
      height: 940,
      deviceScaleFactor: 1,
      disabled: false,
    },
    emulatedUserAgent:
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Safari/537.36",
  },
  artifacts: [{ id: "InpProbe", gatherer: { implementation: InpProbeGatherer } }],
  audits: [{ implementation: InteractionToNextPaint }],
};
