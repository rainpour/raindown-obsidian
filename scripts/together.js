'use strict';

// Runs the built Components and Blocks and Lists plugins together on one vault as Obsidian would and checks none loses
// the others' writes, as each writes back the same notes. bin/build runs it after building them.
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const assert = require('node:assert/strict');
const { resolveObjectURL } = require('node:buffer');

const PLUGIN = path.join(__dirname, '..');
const EXPORT = "module.exports = load('./plugin');";
const STUBS = { obsidian: path.join(PLUGIN, 'test', 'obsidian.js'), '@codemirror/state': path.join(PLUGIN, 'test', 'codemirror.js'), '@codemirror/view': path.join(PLUGIN, 'test', 'codemirror.js') };

class InProcessWorker {
  constructor(url) {
    this.scope = Object.create(globalThis);
    this.scope.postMessage = (data) => setImmediate(() => this.onmessage({ data }));
    this.started = resolveObjectURL(url).text().then((code) => new Function('self', code)(this.scope));
  }

  postMessage(data) {
    this.started.then(() => this.scope.onmessage({ data: structuredClone(data) }), (error) => this.onerror(error));
  }

  terminate() {}
}
globalThis.Worker = InProcessWorker;

function pluginClass(edition) {
  const source = fs.readFileSync(path.join(PLUGIN, 'build', edition, 'main.js'), 'utf8');
  const load = new Function('require', source.replace(EXPORT, 'return load;'))((name) => require(STUBS[name] ?? name));
  return load('./plugin');
}

// One vault over a folder shared by the plugins, which tells every plugin of each change as Obsidian does.
function vaultApp(folder, enabled) {
  const full = (file) => path.join(folder, file);
  const handlers = { modify: [], create: [], delete: [], rename: [] };
  const fileFor = (at) => ({ path: at, name: path.basename(at), basename: path.basename(at, '.md'), extension: path.extname(at).slice(1), parent: { path: path.dirname(at) === '.' ? '' : path.dirname(at) } });
  const log = [];
  const adapter = {
    async list(at) {
      const entries = fs.readdirSync(full(at), { withFileTypes: true });
      const paths = (kind) => entries.filter((entry) => entry[kind]()).map((entry) => (at ? `${at}/${entry.name}` : entry.name));
      return { files: paths('isFile'), folders: paths('isDirectory') };
    },
    async stat(file) {
      const stat = fs.statSync(full(file), { throwIfNoEntry: false });
      return stat && { size: stat.size, mtime: stat.mtimeMs };
    },
    async readBinary(file) {
      const bytes = fs.readFileSync(full(file));
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    },
    exists: async (file) => fs.existsSync(full(file)),
    mkdir: async (at) => fs.mkdirSync(full(at), { recursive: true }),
    writeBinary: async (file, data) => fs.writeFileSync(full(file), Buffer.from(data))
  };
  const vault = {
    adapter,
    configDir: '.obsidian',
    getName: () => 'together',
    on: (name, handler) => { handlers[name].push(handler); return {}; },
    getAbstractFileByPath: (file) => (fs.existsSync(full(file)) ? fileFor(file) : null),
    getMarkdownFiles: () => fs.readdirSync(folder, { recursive: true }).filter((at) => at.endsWith('.md')).map(fileFor),
    read: async (file) => fs.readFileSync(full(file.path), 'utf8'),
    cachedRead: async (file) => fs.readFileSync(full(file.path), 'utf8'),
    // A change by a plugin or by typing which every plugin hears of after a moment as Obsidian's saves are.
    process: async (file, change) => {
      const before = fs.readFileSync(full(file.path), 'utf8');
      const after = change(before);
      if (after === before) return after;
      fs.writeFileSync(full(file.path), after);
      log.push(file.path);
      setTimeout(() => handlers.modify.forEach((handler) => handler(fileFor(file.path))), 50);
      return after;
    },
    modifyBinary: (file, data) => adapter.writeBinary(file.path, data),
    createBinary: (file, data) => adapter.writeBinary(file, data)
  };
  const ready = [];
  return {
    log,
    fileFor,
    // A note added as Obsidian tells each plugin of it.
    add: (at, text) => {
      fs.mkdirSync(path.dirname(full(at)), { recursive: true });
      fs.writeFileSync(full(at), text);
      handlers.create.forEach((handler) => handler(fileFor(at)));
    },
    type: (at, text) => vault.process(fileFor(at), () => text),
    layoutReady: () => ready.forEach((callback) => callback()),
    app: {
      vault,
      plugins: { enabledPlugins: new Set(enabled) },
      metadataCache: { getFileCache: () => null, getCache: () => null },
      workspace: { onLayoutReady: (callback) => ready.push(callback), updateOptions() {}, on: () => ({}), getLeavesOfType: () => [], getActiveFile: () => null }
    }
  };
}

const settled = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

// Waits until no note has been written for a while.
async function quiet(world, { idle = 3000, limit = 60000 } = {}) {
  const started = Date.now();
  let seen = -1;
  while (Date.now() - started < limit) {
    seen = world.log.length;
    await settled(idle);
    if (world.log.length === seen) return;
  }
  throw new Error(`Notes kept being written for ${limit} ms: ${world.log.slice(-10).join(', ')}`);
}

async function main() {
  // The plugins' timings would bury the checks.
  console.debug = () => {};
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'together-'));
  const write = (at, text) => { fs.mkdirSync(path.dirname(path.join(folder, at)), { recursive: true }); fs.writeFileSync(path.join(folder, at), text); };
  const read = (at) => fs.readFileSync(path.join(folder, at), 'utf8');
  write('Components/Card.md', '**{title}**\n');
  write('Meeting notes.md', '# Meeting\n\n- Ship v2 on Friday ^ship\n  - Tell support first\n\n## Decisions\n\nShip it.\n\nTell support.\n');
  write('Books/Dune.md', '# Dune\n');
  write('Books.base', 'filters: file.inFolder("Books")\nviews:\n  - type: list\n');
  write('both.md', 'Card: title: Dune\n\nBlock: [[Meeting notes#^ship]]\n\n<!-- Block: [[Meeting notes#Decisions]] -->\n<!-- :Block -->\n\nCard: title: Arrakis\n\nList: folder: Books\n\nList: [[Books.base]]\n');

  const editions = ['components', 'blocks', 'lists'];
  const world = vaultApp(folder, editions);
  const plugins = [];
  for (const edition of editions) {
    const Plugin = pluginClass(edition);
    const plugin = new Plugin(world.app);
    await plugin.onload();
    plugins.push(plugin);
  }
  world.layoutReady();
  await Promise.all(plugins.map((plugin) => plugin.engine.start()));

  const books = (...names) => names.map((name) => `- [${name}](Books/${name.replace(' ', '%20')}.md)`).join('\n');
  const expected = (decisions, title = 'Dune', ship = '- Ship v2 on Friday\n  - Tell support first', listed = books('Dune')) => `Card: title: ${title}\n**${title}**\n\nBlock: [[Meeting notes#^ship]]\n${ship}\n\n<!-- Block: [[Meeting notes#Decisions]] -->\n${decisions}\n<!-- :Block -->\n\nCard: title: Arrakis\n**Arrakis**\n\nList: folder: Books\n${listed}\n\nList: [[Books.base]]\n${listed}\n`;
  const results = [];
  const check = async (name, run, want) => {
    await run();
    await quiet(world);
    try {
      assert.equal(read('both.md'), want);
      results.push(`ok   ${name}`);
    } catch (error) {
      results.push(`FAIL ${name}\n${error.message}`);
    }
  };

  const file = world.fileFor('both.md');
  await check('all write back the same note at once', () => Promise.all(plugins.map((plugin) => plugin.writeBack(file, { force: true }))),
    expected('Ship it.\n\nTell support.'));
  await check('typing in the note writes back with all', () => world.type('both.md', read('both.md').replace('title: Dune', 'title: Dune Messiah')),
    expected('Ship it.\n\nTell support.', 'Dune Messiah'));
  await check('editing the source updates the copies and keeps the components', () => world.type('Meeting notes.md', read('Meeting notes.md').replace('Ship it.', 'Ship it on Monday.').replace('Tell support first', 'Tell support and sales first')),
    expected('Ship it on Monday.\n\nTell support.', 'Dune Messiah', '- Ship v2 on Friday\n  - Tell support and sales first'));
  await check('editing the component updates it and keeps the copies', async () => {
    write('Components/Card.md', '*{title}*\n');
    await world.type('Components/Card.md', '_{title}_\n');
  }, expected('Ship it on Monday.\n\nTell support.', 'Dune Messiah', '- Ship v2 on Friday\n  - Tell support and sales first').replaceAll('**Dune Messiah**', '_Dune Messiah_').replace('**Arrakis**', '_Arrakis_'));

  // Many edits in a row to both notes while both plugins race to write them back.
  await check('rapid edits to the note and its source settle', async () => {
    for (let index = 1; index <= 10; index++) {
      await world.type('Meeting notes.md', read('Meeting notes.md').replace(/Ship it on \w+( \d+)?\./, `Ship it on Monday ${index}.`));
      await world.type('both.md', read('both.md').replace(/title: Dune Messiah( \d+)?\n/, `title: Dune Messiah ${index}\n`));
      await settled(150);
    }
  }, expected('Ship it on Monday 10.\n\nTell support.', 'Dune Messiah 10', '- Ship v2 on Friday\n  - Tell support and sales first').replace('**Dune Messiah 10**', '_Dune Messiah 10_').replace('**Arrakis**', '_Arrakis_'));

  const last = expected('Ship it on Monday 10.\n\nTell support.', 'Dune Messiah 10', '- Ship v2 on Friday\n  - Tell support and sales first').replace('**Dune Messiah 10**', '_Dune Messiah 10_').replace('**Arrakis**', '_Arrakis_');
  await check('adding a note updates both lists and keeps the components and copies', () => world.add('Books/Piranesi.md', '# Piranesi\n'),
    last.replaceAll(books('Dune'), books('Dune', 'Piranesi')));

  plugins.forEach((plugin) => plugin.onunload());
  console.log(results.join('\n'));
  console.log(`Together: ${editions.join(' and ')} on one vault, with ${world.log.length} writes`);
  fs.rmSync(folder, { recursive: true, force: true });
  if (results.some((result) => result.startsWith('FAIL'))) process.exitCode = 1;
}

main().then(() => process.exit()).catch((error) => {
  console.error(error);
  process.exit(1);
});
