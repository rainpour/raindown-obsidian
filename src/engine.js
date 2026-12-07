'use strict';

// Raindown, in Ruby compiled to WebAssembly, in a Web Worker, which src/worker.js runs. The worker can't read the vault,
// and Ruby can't wait for it to, so the vault's files Raindown reads, like notes, data files and .raindown folders, are
// sent to it as it starts, and each change after. The files Raindown writes, like a table's CSV, come back with each
// answer, and are written to the vault.
const MIRRORED = /\.(?:md|rd|raindown|markdown|base|csv|tsv|json|ya?ml|rb|rbx|js|mjs|txt)$/i;
const SKIPPED_FOLDERS = new Set(['.git', '.trash', 'node_modules']);
const LARGEST_FILE = 4 * 1024 * 1024;
// Files read at once, as Obsidian's adapter reads thousands at once three times as slowly.
const READS = 64;
const EDITION = require('./edition');
// The folder of a project's components, which, changed, starts Raindown again: .raindown, or Components'.
const NODES_FOLDER = EDITION.folder;
// How long Raindown has to start and give its first answer, as Ruby starts and loads Raindown first.
const START_TIMEOUT = 60000;
// Ruby's memory, past which it's started again once it's had no request for IDLE_RESTART, or past most, once
// nothing's waiting for it, as WebAssembly's never shrinks: it's about 330 MB once Raindown's written back a few notes,
// as Ruby keeps 280 MB for its shapes, and grows with a heavy note, as Ruby only collects garbage between requests, or
// with each request while a Fiber's left suspended. Starting again takes about 400 ms, which a note asked for
// meanwhile waits for, so it waits for a pause. Phones have less memory to spare so they start it again sooner.
const MB = 1024 * 1024;
const MEMORY = { desktop: { limit: 512 * MB, most: 1024 * MB }, mobile: { limit: 384 * MB, most: 640 * MB } };
const IDLE_RESTART = 30000;
// A link-local host, as a URL has it, like cloud metadata at 169.254.169.254, however it was written, which an
// endpoint can't request, as with curl in Raindown.
const LINK_LOCAL = /^(?:169\.254\.\d+\.\d+|\[(?:fe[89ab][0-9a-f]:[^\]]*|::ffff:a9fe:[0-9a-f]+)\])$/i;

class RaindownEngine {
  // runtime gives what bin/build embeds in main.js: the module, the worker's code and the load path. requestUrl sends
  // endpoints' requests, as Obsidian's does.
  constructor(app, {
    runtime = () => require('./runtime'), Worker = globalThis.Worker, requestUrl = (request) => require('obsidian').requestUrl(request),
    idleRestart = IDLE_RESTART, mobile = false
  } = {}) {
    this.app = app;
    this.runtime = runtime;
    this.Worker = Worker;
    this.requestUrl = requestUrl;
    this.idleRestart = idleRestart;
    this.mobile = mobile;
    this.memory = mobile ? MEMORY.mobile : MEMORY.desktop;
    this.pending = new Map();
    this.nextId = 1;
    this.watchers = [];
  }

  // The note, { path, markdown, bare }, as Raindown writes it back, running its endpoints with execute: true, resolving
  // with { output, warnings, written }, or rejecting with Raindown's error, or when it didn't answer in time.
  rewrite(note, { timeout }) {
    return this.answer({ type: 'rewrite', ...note }, timeout);
  }

  // The note rendered as Markdown, with its <{ }> filled in, for reading view, which Obsidian renders, as { output }.
  render(note, { timeout }) {
    return this.answer({ type: 'render', ...note }, timeout);
  }

  // Its timings are each step's end, in milliseconds from when it was asked: starting, the worker's and Ruby's steps,
  // and in all, with the files it wrote written. Obsidian's console shows them as "Raindown rewrote" or "rendered".
  async answer(request, timeout) {
    const began = performance.now();
    if (await this.nodesChanged()) this.stop();
    await this.start();
    const ready = performance.now() - began;
    const answer = await this.ask(request, timeout);
    await Promise.all(answer.written.map(([file, bytes]) => this.writeFile(file, bytes)));
    this.restartIfBig(answer.memory);
    const offset = (timings) => Object.fromEntries(Object.entries(timings).map(([step, at]) => [step, round(ready + at)]));
    answer.timings = { ready: round(ready), ...offset(answer.timings ?? {}), answered: round(performance.now() - began) };
    console.debug(`Raindown ${request.type === 'render' ? 'rendered' : 'rewrote'} ${request.path}`, answer.timings);
    return answer;
  }

  // Started once, and again after it's stopped, like when a .raindown folder changed, so its nodes load again. The
  // worker starts Ruby while the vault's read, which it's sent once it says it's begun, as it wouldn't get going while
  // this thread reads.
  start() {
    this.starting ??= (async () => {
      const began = performance.now();
      if (!hasJspi()) throw new Error(WITHOUT_JSPI);
      const { wasm, wasmSize, worker, loadPaths, rootFiles, rootData, rootDataSize } = this.runtime();
      this.worker = new this.Worker(URL.createObjectURL(new Blob([worker], { type: 'text/javascript' })));
      this.worker.onmessage = ({ data }) => this.receive(data);
      this.worker.onerror = (event) => this.fail(new Error(`Raindown stopped: ${event.message}`));
      const vault = this.app.vault.getName?.() ?? '';
      const started = this.ask({ type: 'start', wasm, wasmSize, loadPaths, rootFiles, rootData, rootDataSize, vault, edition: EDITION.name }, START_TIMEOUT);
      await Promise.race([new Promise((resolve) => { this.workerBegan = resolve; }), started]);
      const [paths, nodes] = [[], new Map()];
      await this.readFolder('', paths, nodes);
      const files = await this.readFiles(paths);
      this.nodes = nodes;
      this.watchNodes();
      const frontMatters = Object.fromEntries(files.flatMap(([path]) => this.frontMatter(path)));
      const vaultRead = Math.round(performance.now() - began);
      this.worker.postMessage({ type: 'vault', files, frontMatters }, files.map(([, bytes]) => bytes));
      const { timings } = await started;
      // How long starting took, in milliseconds: reading the vault, which the worker's steps overlap, each of those,
      // from when the worker began, and in all.
      this.timings = { vaultRead, ...timings, started: Math.round(performance.now() - began) };
      console.debug('Raindown started', this.timings);
    })();
    this.starting.catch(() => this.stop());

    return this.starting;
  }

  // Started again when Ruby's memory's grown too big, after a pause, or once nothing's waiting for it if it's grown
  // far too big, as each answer gives its size, which never shrinks.
  restartIfBig(memory) {
    clearTimeout(this.restarting);
    if (memory > this.memory.most) return this.restartWhenIdle();
    if (memory > this.memory.limit) this.restarting = setTimeout(() => this.restartWhenIdle(), this.idleRestart);
  }

  // Started again once nothing's waiting for it, as stopping fails what is.
  restartWhenIdle() {
    if (this.pending.size) return;

    console.debug('Raindown starting again, as its memory grew past', this.memory.limit / MB, 'MB');
    this.stop();
    this.start().catch(() => {});
  }

  stop() {
    clearTimeout(this.restarting);
    this.watchers.forEach((watcher) => watcher.close());
    this.watchers = [];
    this.worker?.terminate();
    this.fail(new Error('Raindown stopped'));
    Object.assign(this, { worker: null, starting: null });
  }

  // A file added or changed in the vault, by its path, which Raindown's sent if it reads it. Before it's started, it's
  // read as it starts.
  async fileChanged(path) {
    this.nodeChanged(path);
    if (!this.starting || !mirrored(path)) return;

    const files = [];
    await this.readFile(path, files);
    await this.sendFiles({ changed: files }, files.map(([, bytes]) => bytes));
  }

  // A file or folder removed from the vault, or renamed from the path.
  async fileRemoved(path) {
    this.nodeChanged(path);
    if (this.starting) await this.sendFiles({ removed: [path] });
  }

  // Once it's started, as the worker only has Ruby's folders then.
  async sendFiles(files, transfer = []) {
    const { starting } = this;
    if (starting && await starting.then(() => true, () => false)) this.worker?.postMessage({ type: 'files', ...files }, transfer);
  }

  ask(message, timeout, transfer = []) {
    return new Promise((resolve, reject) => {
      const id = this.nextId++;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        this.stop(); // Stuck, so the next request starts it again.
        reject(new Error(`Raindown didn't answer within ${timeout / 1000} seconds`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.worker.postMessage({ id, ...message }, transfer);
    });
  }

  receive({ id, type, error, ...answer }) {
    if (type === 'fetch') return this.fetch(id, answer.request);
    if (type === 'began') return this.workerBegan?.();

    const request = this.pending.get(id);
    if (!request) return;

    this.pending.delete(id);
    clearTimeout(request.timer);
    if (error) request.reject(new Error(error));
    else request.resolve(answer);
  }

  // An endpoint's request, or a node's, through Raindown's fetch service, which Raindown in the worker waits for, sent
  // with Obsidian's requestUrl, which only the main thread has. Like curl in Raindown, it refuses link-local hosts, but it can't pin a name's address, or stop
  // redirects, as curl does.
  async fetch(id, { method, url, headers, body }) {
    let response;
    try {
      const { hostname } = new URL(url);
      if (LINK_LOCAL.test(hostname)) throw new Error(`Raindown can't request link-local addresses, like cloud metadata at ${hostname}`);

      const started = performance.now();
      const received = await this.requestUrl({ url, method, headers, body: body ?? undefined, throw: false });
      const contentType = Object.entries(received.headers ?? {}).find(([name]) => name.toLowerCase() === 'content-type')?.[1];
      response = {
        body: received.text, status: received.status, headers: received.headers ?? {}, content_type: contentType ?? '',
        milliseconds: Math.round(performance.now() - started)
      };
    } catch (error) {
      response = { error: error.message };
    }
    this.worker?.postMessage({ type: 'fetched', id, response });
  }

  fail(error) {
    this.pending.forEach(({ reject, timer }) => { clearTimeout(timer); reject(error); });
    this.pending.clear();
  }

  // The paths of the files Raindown reads in the folder and its folders, with each .raindown folder's files' modified
  // times. Obsidian's adapter lists hidden folders too, like .raindown, which the vault leaves out.
  async readFolder(folder, paths, nodes) {
    const listed = await this.app.vault.adapter.list(folder);
    const inNodes = folder.split('/').includes(NODES_FOLDER);
    await Promise.all(listed.files.map(async (path) => {
      if (inNodes) nodes.set(path, (await this.app.vault.adapter.stat(path))?.mtime);
      if (mirrored(path)) paths.push(path);
    }));
    const skipped = (path) => SKIPPED_FOLDERS.has(path.split('/').at(-1)) || path === this.app.vault.configDir;
    await Promise.all(listed.folders.filter((path) => !skipped(path)).map((path) => this.readFolder(path, paths, nodes)));
  }

  // The files at the paths, READS at a time.
  async readFiles(paths) {
    const files = [];
    let next = 0;
    await Promise.all(Array.from({ length: READS }, async () => {
      while (next < paths.length) await this.readFile(paths[next++], files);
    }));
    return files;
  }

  // The note's front matter, as [path, front matter], when Obsidian's read it, which is {} without any, so Raindown
  // needn't read it, which takes as long as a list: of thousands of notes. The #tags in its text are among its tags
  // as Raindown reads them itself.
  frontMatter(path) {
    const cache = path.endsWith('.md') && this.app.metadataCache?.getCache(path);
    if (!cache) return [];

    const frontMatter = cache.frontmatter ?? {};
    const inline = (cache.tags ?? []).map(({ tag }) => tag.replace(/^#/, ''));
    if (!inline.length) return [[path, frontMatter]];

    return [[path, { ...frontMatter, tags: [...new Set([...[frontMatter.tags ?? []].flat(), ...inline])] }]];
  }

  // As [path, bytes, [created, modified]] for bases to filter by, with the stat Obsidian keeps unless the file's hidden.
  async readFile(path, files) {
    const stat = this.app.vault.getAbstractFileByPath(path)?.stat ?? await this.app.vault.adapter.stat(path);
    if (!stat || stat.size > LARGEST_FILE) return;

    files.push([path, await this.readBytes(path), [stat.ctime, stat.mtime]]);
  }

  // Node's fs reads about ten times as fast as Obsidian's adapter, which phones only have.
  async readBytes(path) {
    const base = !this.mobile && this.app.vault.adapter.getBasePath?.();
    if (!base) return this.app.vault.adapter.readBinary(path);

    return new Uint8Array(await require('fs/promises').readFile(`${base}/${path}`)).buffer;
  }

  // Obsidian tells of changes to Components and fs.watch of changes to .raindown on desktop so requests needn't list them.
  watchNodes() {
    this.nodesStale = false;
    this.nodesWatched = !NODES_FOLDER.startsWith('.');
    const base = !this.nodesWatched && !this.mobile && this.app.vault.adapter.getBasePath?.();
    if (!base) return;

    try {
      const { watch } = require('fs');
      for (const folder of this.nodeFolders()) this.watchers.push(watch(`${base}/${folder}`, { recursive: true }, () => { this.nodesStale = true; }));
      this.nodesWatched = true;
    } catch (error) {
      console.warn('Raindown checks its nodes each request as it cannot watch them', error);
      this.watchers.forEach((watcher) => watcher.close());
      this.watchers = [];
    }
  }

  nodeChanged(path) {
    if (path.split('/').includes(NODES_FOLDER)) this.nodesStale = true;
  }

  // Each folder of nodes Raindown started with such as .raindown or Projects/.raindown.
  nodeFolders() {
    return [...new Set([...this.nodes.keys()].map((path) => path.slice(0, path.indexOf(NODES_FOLDER) + NODES_FOLDER.length)))];
  }

  // Whether a file in a .raindown folder was added, changed or removed since Raindown started, which Obsidian doesn't
  // say, as they're hidden.
  async nodesChanged() {
    if (!this.nodes) return false;
    if (this.nodesWatched) return this.nodesStale;

    const now = new Map();
    for (const folder of this.nodeFolders()) {
      if (await this.app.vault.adapter.exists(folder)) await this.readFolder(folder, [], now);
    }
    return now.size !== this.nodes.size || [...now].some(([path, mtime]) => this.nodes.get(path) !== mtime);
  }

  // A file Raindown wrote, through the vault, or its adapter when it's in a hidden folder, which the vault leaves out.
  async writeFile(path, bytes) {
    const { vault } = this.app;
    const buffer = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const file = vault.getAbstractFileByPath(path);
    if (file) return vault.modifyBinary(file, buffer);

    const folder = path.split('/').slice(0, -1).join('/');
    if (folder && !await vault.adapter.exists(folder)) await vault.adapter.mkdir(folder);
    if (path.split('/').some((part) => part.startsWith('.'))) return vault.adapter.writeBinary(path, buffer);
    return vault.createBinary(path, buffer);
  }
}

// Milliseconds, to a tenth, as a render takes a few.
function round(milliseconds) {
  return Math.round(milliseconds * 10) / 10;
}

// Ruby's module waits for JavaScript with JSPI which iOS has from iOS 27.
const WITHOUT_JSPI = `${EDITION.title} needs WebAssembly JSPI. Update to iOS 27 or later or update Android System WebView.`;

function hasJspi() {
  return typeof WebAssembly.Suspending === 'function' && typeof WebAssembly.promising === 'function';
}

function mirrored(path) {
  return MIRRORED.test(path);
}

module.exports = { RaindownEngine, hasJspi, WITHOUT_JSPI };
