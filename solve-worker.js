importScripts(
  'photometry.js',
  'model.js?v=solver1',
  'trace.js?v=orbit1',
  'fit.js?v=solver1',
  'optimize.js?v=solver1',
);
self.onmessage = ({ data }) => {
  const result = Optimizer.solve(data, (progress) => postMessage({ progress }));
  postMessage({ result });
};
