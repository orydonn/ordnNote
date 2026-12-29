import { physics } from "./layout.js";

// Only positions cross the worker boundary. No note content or names go here.
let solver,
  timer,
  generation = 0;
function advance() {
  timer = null;
  const moving = solver.tick();
  const positions = new Float32Array(solver.nodes.length * 2);
  for (const p of solver.nodes) {
    positions[p.index * 2] = p.x;
    positions[p.index * 2 + 1] = p.y;
  }
  self.postMessage({ positions, generation, moving }, [positions.buffer]);
  if (moving) timer = setTimeout(advance, 12);
}
self.onmessage = ({ data }) => {
  generation = data.generation;
  if (data.type === "init") solver = physics(data.graph, data.settings);
  else solver.change(data);
  if (timer === null || timer === undefined) timer = setTimeout(advance, 0);
};
