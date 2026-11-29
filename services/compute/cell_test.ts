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
