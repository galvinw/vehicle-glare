importScripts(
  'photometry.js',
  'model.js?v=flux1',
  'trace.js?v=orbit1',
  'fit.js?v=flux1',
  'optimize.js?v=flux1',
);
self.onmessage = ({ data }) => {
  const result = Optimizer.solve(data, (progress) => postMessage({ progress }));
  postMessage({ result });
};
