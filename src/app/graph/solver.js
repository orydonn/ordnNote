import { inputs, physics } from "./layout.js";

export function solve(scene, settings, frame, reduced, cached) {
  if (cached) {
    // A settled graph costs nothing until the first drag or force adjustment.
    frame(false);
    let live;
    return {
      change(cmd) {
        live ??= solve(scene, settings, frame, reduced, false);
        live.change(cmd);
      },
      close: () => live?.close(),
    };
  }
  frame(true);
  const graph = inputs(scene);
  let worker,
    generation = 0;
  if (scene.list.length > 300 && typeof __ORDN_GRAPH_WORKER__ === "string") {
    const url = URL.createObjectURL(new Blob([__ORDN_GRAPH_WORKER__], { type: "text/javascript" }));
    try {
      worker = new Worker(url);
    } catch {
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  if (worker) {
    const send = (command) => worker.postMessage({ ...command, generation: ++generation });
    worker.onmessage = ({ data }) => {
      if (data.generation !== generation) return;
      const coords = data.positions;
      for (const p of scene.list) {
        p.x = coords[p.index * 2];
        p.y = coords[p.index * 2 + 1];
      }
      if (!reduced || !data.moving) frame(data.moving);
    };
    send({ type: "init", graph, settings });
    return { change: send, close: () => worker.terminate() };
  }
  const sim = physics(graph, settings);
  let tick;
  function advance(steps = 1) {
    const moving = sim.tick(steps);
    for (const p of scene.list) {
      const next = sim.nodes[p.index];
      p.x = next.x;
      p.y = next.y;
    }
    frame(moving);
    tick = moving ? requestAnimationFrame(() => advance()) : null;
  }
  advance(reduced ? 130 : scene.restored ? 1 : scene.list.length <= 80 ? 80 : 8);
  return {
    change(cmd) {
      frame(true);
      sim.change(cmd);
      if (!tick) tick = requestAnimationFrame(() => advance(reduced ? 130 : 1));
    },
    close() {
      cancelAnimationFrame(tick);
    },
  };
}
