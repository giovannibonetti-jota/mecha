/// <reference lib="deno.worker" />
// The worker a Roc cell runs in (pronto's docs/roc.md), its directory's bundle
// instantiated for the one entry the module names, in cage.ts's place
// and answering its protocol: started with no permissions like it, and with
// no realm to lock down, because the cell's wasm imports nothing but its own
// crash report — it has no global to reach. One cell answers every message:
// {op: "declare"} its reads and queries, {op: "plan"} its jobs and
// {op: "finish"} its sinks.

import { rocBundle } from "./roc-cell.js";

let cell: (input: unknown) => unknown;
let inputs: unknown;
let seed: number;

addEventListener("message", async (event) => {
  const { data } = event as MessageEvent;
  try {
    if ("cell" in data) {
      if (data.endowments.length > 0) throw new TypeError(`${data.file} is a Roc cell, which is endowed with nothing; it declares ${data.endowments.join(", ")}`);
      cell = (await rocBundle(data.bundle))(data.cell);
      postMessage(cell({ op: "declare" }));
    } else if ("inputs" in data) {
      ({ inputs, seed } = data);
      postMessage({ jobs: cell({ op: "plan", inputs, seed, outputs: [] }) });
    } else if (data.plan) {
      postMessage({ jobs: cell({ op: "plan", inputs, seed, outputs: data.outputs }) });
    } else {
      postMessage({ out: cell({ op: "finish", inputs, outputs: data.outputs }) });
    }
  } catch (e) {
    postMessage({ error: e instanceof Error ? e.stack ?? e.message : String(e) });
  }
});
