// Works out the ultrasound heart away from the page. Several of these share the job.

import { bake, motion, skin } from '../core/volume.js';

self.onmessage = ({ data: { job, from, to, block } }) => {
  if (job === 'bake') {
    const part = bake(from, to);
    self.postMessage({ part }, [part.buffer]);
  } else {
    const body = skin(block);
    const move = motion();
    self.postMessage({ body, move }, [...Object.values(body), ...Object.values(move)].map((list) => list.buffer));
  }
};
