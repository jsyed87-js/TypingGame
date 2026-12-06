'use strict';

/**
 * @fileoverview Zero-dependency in-browser test harness for Sanan's Typing Game.
 */
(function (global) {
  const suites = [];

  const Harness = {
    describe(name, fn) {
      suites.push({ name, fn });
    },

    assert(cond, msg) {
      if (!cond) throw new Error(msg || 'Expected condition to be truthy');
    },

    assertEqual(actual, expected, msg) {
      if (actual !== expected) {
        throw new Error((msg ? msg + ': ' : '') + 'Expected ' + JSON.stringify(expected) + ', got ' + JSON.stringify(actual));
      }
    },

    assertThrows(fn, msg) {
      let threw = false;
      try {
        fn();
      } catch (_err) {
        threw = true;
      }
      if (!threw) {
        throw new Error(msg || 'Expected function to throw an error');
      }
    },

    runAll(reportContainer) {
      let passed = 0;
      let failed = 0;
      const results = [];

      for (let s = 0; s < suites.length; s++) {
        const suite = suites[s];
        const tests = [];
        const it = (title, testFn) => tests.push({ title, testFn });
        suite.fn(it);

        for (let t = 0; t < tests.length; t++) {
          const tc = tests[t];
          try {
            tc.testFn();
            passed += 1;
            results.push({ suite: suite.name, title: tc.title, ok: true });
          } catch (err) {
            failed += 1;
            results.push({ suite: suite.name, title: tc.title, ok: false, error: err && err.message ? err.message : String(err) });
          }
        }
      }

      if (reportContainer) {
        reportContainer.textContent = '';
        const summary = document.createElement('h2');
        summary.id = 'testSummary';
        summary.textContent =
          (failed === 0 ? 'ALL TESTS PASSED: ' : 'TESTS FAILED: ') +
          passed + ' passed, ' + failed + ' failed';
        summary.style.color = failed === 0 ? '#4ade80' : '#ef4444';
        reportContainer.appendChild(summary);

        const list = document.createElement('ul');
        list.style.listStyle = 'none';
        list.style.padding = '0';
        for (let i = 0; i < results.length; i++) {
          const r = results[i];
          const li = document.createElement('li');
          li.style.padding = '6px 10px';
          li.style.marginBottom = '4px';
          li.style.borderRadius = '6px';
          li.style.background = r.ok ? 'rgba(34,197,94,0.14)' : 'rgba(239,68,68,0.2)';
          li.style.color = r.ok ? '#bbf7d0' : '#fecaca';
          li.textContent = (r.ok ? '[PASS] ' : '[FAIL] ') + r.suite + ' > ' + r.title + (r.error ? ' -- ' + r.error : '');
          list.appendChild(li);
        }
        reportContainer.appendChild(list);
      }

      global.__TEST_RESULTS__ = { passed, failed, total: passed + failed, results };
      return global.__TEST_RESULTS__;
    }
  };

  global.TestHarness = Harness;
})(window);
