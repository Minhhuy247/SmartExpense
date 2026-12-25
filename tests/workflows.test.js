import test from "node:test";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
test("3 workflow, mỗi workflow 12 node nối đúng, HTTP expression và credentials", async () => {
  const folder = new URL("../n8n/", import.meta.url);
  const files = (await readdir(folder)).filter((f) => f.endsWith(".json"));
  assert.equal(files.length, 3);
  for (const file of files) {
    const w = JSON.parse(await readFile(new URL(file, folder), "utf8"));
    assert.equal(w.nodes.length, 12);
    assert.equal(Object.keys(w.connections).length, 11);
    for (let i = 0; i < 11; i++)
      assert.equal(
        w.connections[w.nodes[i].name].main[0][0].node,
        w.nodes[i + 1].name,
      );
    for (const n of w.nodes.filter((n) => n.type.endsWith("httpRequest"))) {
      assert.match(n.parameters.url, /^=\{\{/);
      assert.equal(n.parameters.genericAuthType, "httpHeaderAuth");
    }
    assert.equal(w.active, false);
  }
});
