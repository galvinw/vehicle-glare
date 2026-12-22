importScripts(
  'photometry.js',
  'model.js?v=body1',
  'trace.js?v=body1',
  'fit.js?v=cars1',
  'optimize.js?v=cars1',
);
self.onmessage = ({ data }) => {
  const result = Optimizer.solve(data, (progress) => postMessage({ progress }));
  postMessage({ result });
};
