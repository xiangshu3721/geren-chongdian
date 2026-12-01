// 个人充电历史记录“分享结果”再分享：
// - save 时随记录存下的 shareKey（gcd:<提交记录的 ts>），能在 rk.cloud.links.v1
//   里找到有效链接的记录才显示复制按钮；
// - 点复制拿到的是点击时现查的链接，剪贴板失败时有 textarea 兜底，提示文案分成功/失败；
// - key 公式与云端 gcdOrderKey 一致，交卷保存点用的 rec2.ts 与 mountCloud 交云端
//   用的 submissionKey 是同一值；
// - 本站不配 shareKeyOf：旧记录无法精确恢复（见下面“旧记录”测试的注释），
//   没存 key 的旧记录不显示按钮。
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import vm from "node:vm";

const appSrc = await readFile(new URL("./app.js", import.meta.url), "utf8");
const kitSrc = await readFile(new URL("./result-kit.js", import.meta.url), "utf8");
const clientSrc = await readFile(new URL("./cloud-client.js", import.meta.url), "utf8");

// 按函数名抽取完整函数源码（含嵌套花括号）。
function extractFn(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notEqual(start, -1, `missing ${name}`);
  const brace = source.indexOf("{", start);
  let depth = 0;
  for (let i = brace; i < source.length; i++) {
    if (source[i] === "{") depth++;
    else if (source[i] === "}") {
      depth--;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced braces in ${name}`);
}

function memoryStorage(seed = {}) {
  const data = new Map(Object.entries(seed));
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); },
  };
}

const LINKS_KEY = "rk.cloud.links.v1";
const URL_A = "https://xiangshu3721.github.io/mindtest-web/r/#AAA111.bbb222ccc333ddd444";
const URL_B = "https://xiangshu3721.github.io/mindtest-web/r/#BBB222.ccc333ddd444eee555";
const URL_D = "https://xiangshu3721.github.io/mindtest-web/r/#DDD444.eee555fff666ggg777";

// 载入整份 result-kit.js（仿 5loves tests/result-kit.test.mjs 的桩法）。
// clipboardMode: "ok" | "reject" | "absent"；execResult 是 document.execCommand 的返回值。
async function loadKit({ copied = [], clipboardMode = "ok", execResult = false } = {}) {
  const listeners = {};
  const created = [];
  function makeEl(tag) {
    const el = {
      tagName: String(tag).toUpperCase(),
      className: "", innerHTML: "", textContent: "", value: "",
      style: {}, dataset: {}, children: [],
      setAttribute() {}, getAttribute() { return null; },
      appendChild(child) { this.children.push(child); return child; },
      removeChild() {},
      addEventListener(type, fn) { this._listeners = this._listeners || {}; this._listeners[type] = fn; },
      querySelector(sel) {
        if (sel === ".rk-toast") return created.find((c) => c.className === "rk-toast") || null;
        return null;
      },
      querySelectorAll() { return []; },
      focus() {}, select() {}, click() {},
    };
    created.push(el);
    return el;
  }
  const doc = {
    head: { appendChild() {} },
    body: { appendChild(child) { return child; }, removeChild() {} },
    documentElement: { style: {} },
    createElement: makeEl,
    execCommand() { return execResult; },
    addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
    querySelector(sel) {
      if (sel === ".rk-toast") return created.find((c) => c.className === "rk-toast") || null;
      if (sel === ".rk-dlg") return null;
      return null;
    },
    querySelectorAll() { return []; },
  };
  const navigatorStub = clipboardMode === "absent" ? {}
    : clipboardMode === "reject"
      ? { clipboard: { writeText: async () => { throw new Error("denied"); } } }
      : { clipboard: { writeText: async (t) => { copied.push(t); } } };
  const win = {
    localStorage: memoryStorage(),
    navigator: navigatorStub,
    location: { hostname: "xiangshu3721.github.io", host: "xiangshu3721.github.io", pathname: "/geren-chongdian/" },
  };
  const factory = new Function("window", "document", "localStorage", "navigator", "location", kitSrc + "\n;return window.ResultKit;");
  const RK = factory(win, doc, win.localStorage, win.navigator, win.location);
  return { RK, win, doc, listeners, created };
}

function overlayHtml(created) {
  const ov = created.find((c) => c.className === "rk-ov");
  return ov ? ov.innerHTML : "";
}
function copyButtons(html) {
  return [...html.matchAll(/data-rk-copy="([^"]+)"/g)].map((m) => m[1]);
}
function clickOn(listeners, sel, id) {
  const btn = { getAttribute: () => id };
  const target = { closest: (s) => (s === sel ? btn : null) };
  const ev = { target, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() {} };
  (listeners.click || []).forEach((fn) => fn(ev));
}
async function flush() {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
}

function seedRecords(win) {
  const now = Date.now();
  const recA = { id: "recA", t: now - 86400000, title: "个人充电", nick: "翔叔", shareKey: "gcd:111", s: { headline: "今天的电量 62 / 100 · 恢复中", sub: "", metrics: [], notes: [] } };
  const recB = { id: "recB", t: now - 172800000, title: "个人充电", nick: "翔叔", s: { headline: "今天的电量 45 / 100 · 漏电中", sub: "", metrics: [], notes: [] } };
  const recC = { id: "recC", t: now - 259200000, title: "个人充电", nick: "翔叔", shareKey: "gcd:333", s: { headline: "今天的电量 70 / 100 · 满格", sub: "", metrics: [], notes: [] } };
  const recD = { id: "recD", t: now - 345600000, title: "个人充电", nick: "翔叔", shareKey: "gcd:444", s: { headline: "今天的电量 38 / 100 · 漏电中", sub: "", metrics: [], notes: [] } };
  const recE = { id: "recE", t: now - 432000000, title: "个人充电", nick: "翔叔", shareKey: "gcd:555", s: { headline: "今天的电量 80 / 100 · 满格", sub: "", metrics: [], notes: [] } };
  win.localStorage.setItem("rk.v1.gcd", JSON.stringify({ v: 1, items: [recA, recB, recC, recD, recE] }));
  win.localStorage.setItem(LINKS_KEY, JSON.stringify({ v: 1, items: {
    "gcd:111": { reportId: "rpt_AAA", reportUrl: URL_A, status: "active" },
    "gcd:333": { reportId: "rpt_CCC", reportUrl: URL_A, status: "revoked" },
    "gcd:444": { reportId: "rpt_DDD", reportUrl: URL_D, status: "active" },
    "gcd:555": { reportId: "rpt_EEE", status: "active" },
  } }));
}

function loadGcdOrderKey() {
  const sandbox = {};
  vm.createContext(sandbox);
  vm.runInContext(clientSrc, sandbox, { filename: "cloud-client.js" });
  return sandbox.GcdCloudClient.gcdOrderKey;
}

function loadAppFn(name) {
  const sandbox = {
    document: { getElementById: () => ({}) },
    window: { GcdCloud: { mount(_slot, input) { sandbox.captured = input; } } },
    console,
  };
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext("var RK;", sandbox);
  vm.runInContext(extractFn(appSrc, "dayIndex"), sandbox, { filename: `app.js:dayIndex` });
  vm.runInContext(extractFn(appSrc, name), sandbox, { filename: `app.js:${name}` });
  return sandbox;
}

test("分享 key 与云端 gcdOrderKey 完全一致", () => {
  const gcdOrderKey = loadGcdOrderKey();
  const sb = loadAppFn("gcdShareKey");
  for (const ts of [1790000000000, 0, "1790000000000"]) {
    assert.equal(vm.runInContext(`gcdShareKey(${JSON.stringify(ts)})`, sb), gcdOrderKey(ts));
  }
  assert.equal(vm.runInContext(`gcdShareKey(1790000000000)`, sb), "gcd:1790000000000");
});

test("交卷保存点用 rec2.ts 生成 key，mountCloud 用同一 ts 交云端", () => {
  // 保存点：RK.save 的 shareKey 必须来自 rec2.ts（不是 rec.t，也不是日期拼出来的）。
  assert.match(appSrc, /RK\.save\(summaryOf\(rec2\), \{ shareKey: gcdShareKey\(rec2\.ts\) \}\)/);
  // mountCloud：同一份记录的 rec.ts 进 submissionKey。
  const sb = loadAppFn("mountCloud");
  vm.runInContext(`mountCloud({ date: "2026-12-01", ts: 1790000000000, stateId: "tired", sourceIds: ["a"] })`, sb);
  assert.equal(sb.captured.submissionKey, "1790000000000");
  // 两端拼出的云端 key 相同。
  const gcdOrderKey = loadGcdOrderKey();
  assert.equal(gcdOrderKey(sb.captured.submissionKey), "gcd:1790000000000");
  const sbKey = loadAppFn("gcdShareKey");
  assert.equal(vm.runInContext(`gcdShareKey(1790000000000)`, sbKey), gcdOrderKey(sb.captured.submissionKey));
});

test("app.js 不配 shareKeyOf：旧记录无法精确恢复，不显示按钮", () => {
  // RK 记录的 rec.t 与提交记录的 rec2.ts 是两次不同的 Date.now()，对不上；
  // 按日期查 gcd.v1 也不可行：同一天重做会产生多条 RK 记录，而 gcd.v1 每天只留
  // 最新一条，日期查到的 ts 无法证明属于哪一条 RK 记录。所以不实现日期回退，
  // 没存 key 的旧记录不显示按钮（fail-safe）。
  // 只查 RK.configure(...) 这一处调用：注释里提到 shareKeyOf 不算配置。
  const start = appSrc.indexOf("RK.configure({");
  assert.notEqual(start, -1, "RK.configure call missing");
  const brace = appSrc.indexOf("{", start);
  let depth = 0, end = -1;
  for (let i = brace; i < appSrc.length; i++) {
    if (appSrc[i] === "{") depth++;
    else if (appSrc[i] === "}") { depth--; if (depth === 0) { end = i; break; } }
  }
  assert.notEqual(end, -1, "unbalanced braces in RK.configure");
  assert.doesNotMatch(appSrc.slice(start, end + 1), /shareKeyOf/);
});

test("save 时存下 shareKey", async () => {
  const { RK } = await loadKit();
  RK.configure({ id: "gcd", title: "个人充电" });
  const res = RK.save({ headline: "今天的电量 62 / 100 · 恢复中", sub: "", metrics: [], notes: [] }, { shareKey: "gcd:1790000000000" });
  assert.equal(res.ok, true);
  assert.equal(RK.list()[0].shareKey, "gcd:1790000000000");
  RK.save({ headline: "另一条", sub: "", metrics: [], notes: [] });
  assert.equal("shareKey" in RK.list()[0], false);
});

test("历史列表只给有有效链接的记录显示复制按钮", async () => {
  const { RK, win, created } = await loadKit();
  RK.configure({ id: "gcd", title: "个人充电" });
  seedRecords(win);
  RK.showHistory();
  // recA：存下的 shareKey 有效；recD：存下的 shareKey 有效；
  // recB：旧记录没存 key；recC：存了 key 但链接已失效；
  // recE：链接 active 但没有 reportUrl。
  assert.deepEqual(copyButtons(overlayHtml(created)), ["recA", "recD"]);
});

test("点复制拿到点击时现查的链接并提示已复制", async () => {
  const copied = [];
  const { RK, win, listeners, doc } = await loadKit({ copied });
  RK.configure({ id: "gcd", title: "个人充电" });
  seedRecords(win);
  RK.showHistory();
  // 渲染之后、点击之前换掉链接：复制到的必须是现查的新链接，不是渲染时的旧值。
  win.localStorage.setItem(LINKS_KEY, JSON.stringify({ v: 1, items: {
    "gcd:111": { reportId: "rpt_AAA", reportUrl: URL_B, status: "active" },
  } }));
  clickOn(listeners, "[data-rk-copy]", "recA");
  await flush();
  assert.deepEqual(copied, [URL_B]);
  assert.equal(doc.querySelector(".rk-toast").textContent, "链接已复制");
});

test("剪贴板失败走 textarea 兜底，兜底也失败提示没复制上", async () => {
  const copied = [];
  const kitReject = await loadKit({ copied, clipboardMode: "reject", execResult: true });
  kitReject.RK.configure({ id: "gcd", title: "个人充电" });
  seedRecords(kitReject.win);
  kitReject.RK.showHistory();
  clickOn(kitReject.listeners, "[data-rk-copy]", "recA");
  await flush();
  assert.deepEqual(copied, []);
  assert.equal(kitReject.doc.querySelector(".rk-toast").textContent, "链接已复制");

  const kitFail = await loadKit({ clipboardMode: "absent", execResult: false });
  kitFail.RK.configure({ id: "gcd", title: "个人充电" });
  seedRecords(kitFail.win);
  kitFail.RK.showHistory();
  clickOn(kitFail.listeners, "[data-rk-copy]", "recA");
  await flush();
  assert.equal(kitFail.doc.querySelector(".rk-toast").textContent, "没复制上，再点一次");
});

test("详情页也有复制按钮，没有链接的记录不显示", async () => {
  const { RK, win, listeners, created } = await loadKit();
  RK.configure({ id: "gcd", title: "个人充电" });
  seedRecords(win);
  RK.showHistory();
  clickOn(listeners, "[data-rk-open]", "recA");
  assert.deepEqual(copyButtons(overlayHtml(created)), ["recA"]);
  clickOn(listeners, "[data-rk-back]", "");
  clickOn(listeners, "[data-rk-open]", "recB");
  assert.deepEqual(copyButtons(overlayHtml(created)), []);
});
