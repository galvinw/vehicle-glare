importScripts(
  'photometry.js',
  'model.js?v=curve2',
  'trace.js?v=curve2',
  'fit.js?v=curve2',
  'optimize.js?v=cars1',
);
self.onmessage = ({ data }) => {
  const result = Optimizer.solve(data, (progress) => postMessage({ progress }));
  postMessage({ result });
};
