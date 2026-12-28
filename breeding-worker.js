importScripts('./catalog.js?v=20261228-sort', './breeding.js?v=20261228-sort');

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
