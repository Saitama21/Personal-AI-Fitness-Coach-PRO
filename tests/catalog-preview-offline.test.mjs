import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = p => readFileSync(new URL("../public"+p,import.meta.url),"utf8");
test("preview shell caches the exact URLs of all module dependencies",()=>{
  const shell=read("/sw.js").match(/const SHELL = \[([\s\S]*?)\];/)[1];
  const modulePath=read("/index.html").match(/type="module" src="([^"]+)"/)[1];
  const paths = new Set([...shell.matchAll(/"([^"]+)"/g)].map(x=>x[1]));
  const queue=[modulePath],seen=new Set();
  for(const v of queue){
    if(seen.has(v))continue;
    seen.add(v);
    assert.ok(paths.has(v),v);
    const src=read(v.split("?")[0]);
    for(const match of src.matchAll(/\bfrom\s+["'](\.[^"']+)["']/g)){
      const u=new URL(match[1],"https://local.test"+v);
      queue.push(u.pathname+u.search);
    }
  }
});
