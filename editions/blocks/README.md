# Blocks

Embeds that work outside Obsidian. An embed like `![[Meeting notes#^ship]]` shows the block in Obsidian. Everywhere else it's a bare link: AI agents, GitHub, grep and other Markdown apps see the link and not what it points to.

![On GitHub an embed shows only its link while a block copied by Blocks shows its text](https://raw.githubusercontent.com/rainpour/obsidian-blocks/HEAD/images/3.png)

Blocks writes the block itself into your note as plain Markdown and keeps it up to date. Edit the original and every copy follows.

## Copy a block

Give the block you want to copy an ID by adding a `^` and a name to the end of it. This is the same block ID Obsidian already uses for block links:

```md
- Ship v2 on Friday ^ship
  - Tell support first
- Drop the legacy importer
```

In any other note write `Block:` followed by a link to it:

```md
Block: [[Meeting notes#^ship]]
```

The block is copied in beneath:

```md
Block: [[Meeting notes#^ship]]
- Ship v2 on Friday
  - Tell support first
```

A list item comes with the items nested under it. The `^ship` ID stays in the original and is left out of the copy.

Edit the original and the copy is updated. Change the link and the copy changes to match.

The brackets are optional, so `Block: Meeting notes#^ship` works too. Keep them in Obsidian, where they autocomplete your notes' blocks and update when you rename a note.

## What you can copy

| Link                                 | Copies                                                       |
| ------------------------------------ | ------------------------------------------------------------ |
| `Block: [[Meeting notes#^ship]]`     | The paragraph, list item or table that ends with `^ship`     |
| `Block: [[Meeting notes#Decisions]]` | Everything under the heading, up to the next heading as high |
| `Block: [[Meeting notes]]`           | The whole note without its properties                        |

A table or quote takes its ID on the line straight after it:

```md
| Owner | Task |
| ----- | ---- |
| Sam   | Docs |

^owners
```

A block runs from the empty line or heading above it down to its ID. For code with empty lines in it, put it under a heading and copy its section with `#Heading` instead.

## Multi-line blocks

If what you copy has empty lines in it, like a section with a few paragraphs, then wrap `Block:` in HTML comment syntax so that Blocks can tell where the copy starts and ends:

```md
<!-- Block: [[Meeting notes#Decisions]] -->
<!-- :Block -->
```

Which becomes:

```md
<!-- Block: [[Meeting notes#Decisions]] -->
- Ship v2 on Friday
  - Tell support first
- Drop the legacy importer

| Owner | Task |
| ----- | ---- |
| Sam   | Docs |
<!-- :Block -->
```

## Why Blocks

- **AI agents read it.** Claude Code, Cursor and other agents read your notes as files. With Blocks they read the decision and not a link to it
- **Git and GitHub show it.** READMEs, docs folders and pull request reviews show the text. A vault in a repo reads the same on GitHub as it does in Obsidian
- **Any app shows it.** Other Markdown apps, static site generators and your computer's search all see real text, even without Blocks installed
- **One place to change.** Write it once and edit it once. Every copy updates
- **Nothing new to learn.** A block is the same block Obsidian already links to

### Blocks or embeds

If you only ever read your notes in Obsidian then an embed is all you need. Use Blocks when your notes are also read by agents, git or other apps.

## Advanced Usage

Blocks is also a part of [Raindown](https://community.obsidian.md/plugins/raindown), which outputs tables, tables of contents, lists and charts into your notes too, and runs components written in Markdown, JavaScript or Ruby. **Raindown** does everything Blocks does and more, so Blocks turns itself off when Raindown's enabled.
