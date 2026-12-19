// Load as a browser init script so it runs before the app in each document.
(() => {
  if (window.top !== window || window.__layoutShiftRegression) return;

  const entries = [];
  let flowStartMs = null;
  const supported = globalThis.PerformanceObserver?.supportedEntryTypes
    ?.includes("layout-shift") === true;

  function nodePath(node) {
    let element = node?.nodeType === 1 ? node : node?.parentElement;
    const ancestors = [];
    while (element && ancestors.length < 4) {
      const parent = element.parentElement;
      const position = parent
        ? Array.prototype.indexOf.call(parent.children, element) + 1
        : 1;
      ancestors.unshift(`${element.localName}:nth-child(${position})`);
      element = parent;
    }
    return ancestors.length ? ancestors.join(" > ") : null;
  }

  function rectangle(rect) {
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height };
  }

  function collect(shifts) {
    for (const shift of shifts) {
      entries.push({
        timeMs: shift.startTime,
        value: shift.value,
        hadRecentInput: shift.hadRecentInput,
        sources: (shift.sources ?? []).map((source) => ({
          node: nodePath(source.node),
          from: rectangle(source.previousRect),
          to: rectangle(source.currentRect),
        })),
      });
    }
  }

  let observer;
  if (supported) {
    observer = new PerformanceObserver((list) => collect(list.getEntries()));
    observer.observe({ type: "layout-shift", buffered: true });
  }

  window.__layoutShiftRegression = {
    markFlow() {
      flowStartMs ??= performance.now();
    },
    read() {
      if (observer) collect(observer.takeRecords());
      return {
        version: 1,
        supported,
        flowStartMs,
        durationMs: performance.now(),
        entries: structuredClone(entries),
      };
    },
  };
})();
