// A Roc cell (pronto's docs/roc.md) is a computation like a Jessie module: the
// fixture testdata/long-articles.js is pronto's emission of the .roc beside it,
// and JESSIE below is the same computation, so every answer the service asks
// for is held against the Jessie module's, through the same cages.

import { assertEquals, assertRejects, assertStringIncludes } from "@std/assert";
import { admit, Cage, type Compiled } from "./workers.ts";

const CELL = new URL("./testdata/long-articles.js", import.meta.url).pathname;
const JESSIE = `export const reads = ["article"];
export const queries = {};
export const plan = ({ article }, _seed, outputs) => outputs.length === 0 ? article.map((a) => ({ wasm: "count", input: a.id })) : [];
export const finish = ({ article }) => ({
  long: article.filter((a) => a.words > 100).map((a) => a.id),
  words: article.reduce((sum, a) => sum + a.words, 0),
});
`;

async function run(file: string, compiled: Compiled, inputs: unknown) {
  const cage = new Cage(file);
  try {
    const declared = await cage.load(compiled, []);
    const { jobs } = await cage.ask({ inputs, seed: 7 });
    const outputs = (jobs as { input: string }[]).map((j) => `${j.input}!`);
    const { jobs: more } = await cage.ask({ outputs, plan: true });
    const { out } = await cage.ask({ outputs });
    return { declared, jobs, more, out };
  } finally {
    cage.close();
  }
}

Deno.test("a Roc cell answers the service as the Jessie module it replaces", async () => {
  const jessieFile = await Deno.makeTempFile({ suffix: ".js" });
  await Deno.writeTextFile(jessieFile, JESSIE);
  const cell = await admit(CELL, []);
  const jessie = await admit(jessieFile, []);
  assertEquals([cell.reads, cell.queries], [jessie.reads, jessie.queries]);
  for (
    const inputs of [
      { article: [] },
      { article: [{ id: "a", words: 101 }, { id: "b", words: 100 }, { id: "c", words: 0 }] },
      { article: [{ id: "only", words: 4000 }] },
    ]
  ) {
    assertEquals(await run(CELL, cell.compiled, inputs), await run(jessieFile, jessie.compiled, inputs), JSON.stringify(inputs));
  }
});

const NEAR = new URL("./testdata/near-duplicates.js", import.meta.url).pathname;
const NEAR_JESSIE = `export const reads = ["flashcard"];
export const queries = {};
export const plan = () => [];
const distance = (a, b, limit) => {
  if (Math.abs(a.length - b.length) > limit) return limit + 1;
  let prev = [];
  for (let j = 0; j <= b.length; j++) prev.push(j);
  for (let i = 0; i < a.length; i++) {
    const cur = [i + 1];
    let low = i + 1;
    for (let k = 0; k < b.length; k++) {
      const v = Math.min(prev[k] + (a[i] === b[k] ? 0 : 1), prev[k + 1] + 1, cur[k] + 1);
      if (v < low) low = v;
      cur.push(v);
    }
    if (low > limit) return limit + 1;
    prev = cur;
  }
  return Math.min(prev[b.length], limit + 1);
};
export const finish = ({ flashcard }) => {
  const pairs = [];
  for (let i = 0; i < flashcard.length; i++) {
    for (let j = i + 1; j < flashcard.length; j++) {
      const d = distance(flashcard[i].front, flashcard[j].front, 2);
      if (d <= 2) pairs.push({ a: flashcard[i].id, b: flashcard[j].id, distance: d });
    }
  }
  return { pairs };
};
`;

// A computation bound by its loops, where the cell's cost is no longer the
// boundary's: its answer must still be the Jessie's, pair for pair.
Deno.test("a Roc cell with loops answers as its Jessie on a deck of near copies", async () => {
  const jessieFile = await Deno.makeTempFile({ suffix: ".js" });
  await Deno.writeTextFile(jessieFile, NEAR_JESSIE);
  const cell = await admit(NEAR, []);
  const jessie = await admit(jessieFile, []);
  let s = 7;
  const letter = () => String.fromCharCode(97 + (s = (s * 48271) % 2147483647) % 6);
  const flashcard = Array.from({ length: 120 }, (_, i) => ({ id: `c${i}`, front: Array.from({ length: 2 + (i % 5) }, letter).join("") }));
  const answer = await run(NEAR, cell.compiled, { flashcard });
  assertEquals(answer, await run(jessieFile, jessie.compiled, { flashcard }));
  // Six letters and short fronts: plenty of pairs at each distance.
  const distances = new Set((answer.out as { pairs: { distance: number }[] }).pairs.map((p) => p.distance));
  assertEquals([...distances].sort(), [0, 1, 2]);
});

Deno.test("a Roc cell is endowed with nothing, and its crash names its file", async () => {
  await assertRejects(() => admit(CELL, ["Crypto"]), Error, "endowed with nothing");
  const { compiled } = await admit(CELL, []);
  const cage = new Cage(CELL);
  try {
    await cage.load(compiled, []);
    const refused = await cage.ask({ inputs: { article: [{ id: 1 }] }, seed: 7 }).catch((e) => String(e));
    assertStringIncludes(String(refused), `computation ${CELL}`);
    assertStringIncludes(String(refused), "Roc cell crashed");
  } finally {
    cage.close();
  }
});
