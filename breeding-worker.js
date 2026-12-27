importScripts('./catalog.js?v=20261227-icons', './breeding.js?v=20261227-icons');

let calculator;
self.onmessage = ({ data }) => {
  try {
    if (data.snapshot) calculator = self.createBreeder(data.snapshot);
    const plans = calculator.recommend(data.target, data.options);
    self.postMessage({ plans });
  } catch {
    self.postMessage({ failed: true });
  }
};
