(function () {
  'use strict';
  const namespace = 'mcq_google64_trial:';
  const url = new URL(location.href);
  for (const parameter of ['token', 'member', 'name']) url.searchParams.delete(parameter);
  if (url.href !== location.href) history.replaceState(null, '', url.href);

  const values = Object.create(null);
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(namespace) || '{}');
    Object.assign(values, saved);
  } catch (_) {}

  function save() {
    try {
      window.sessionStorage.setItem(namespace, JSON.stringify(values));
    } catch (_) {}
  }

  window.MCQTrialStorage = {
    get length() { return Object.keys(values).length; },
    key(index) { return Object.keys(values)[index] ?? null; },
    getItem(key) { return Object.hasOwn(values, key) ? values[key] : null; },
    setItem(key, value) { values[key] = String(value); save(); },
    removeItem(key) { delete values[key]; save(); },
  };
})();
