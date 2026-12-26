// Shapes the heart away from the page, so nothing stutters while it forms.

import { buildBody } from '../core/body.js';

self.onmessage = ({ data }) => {
  const body = buildBody(data);
  self.postMessage({ kind: data, body }, Object.values(body).map((list) => list.buffer));
};
