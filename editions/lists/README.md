# Live Lists

Lists that keep themselves up to date. A Bases view or Dataview query shows its results in Obsidian. Everywhere else it's a code block: AI agents, GitHub, grep and other Markdown apps see the query and not what it found.

![A note listing the books in a folder which updates when a book is added](https://raw.githubusercontent.com/rainpour/obsidian-lists/HEAD/images/1.png)

Live Lists writes the list itself into your note as plain Markdown links and keeps it up to date. Add, rename or remove a note and every list it's in follows.

## List notes

In any note write `List:` followed by the folder or tag to list:

```md
List: folder: books
```

A link to each note in that folder is written in beneath:

```md
List: folder: books
- [Dune](books/Dune.md)
- [Piranesi](books/Piranesi.md)
```

A note's tags are its `#tags` and the `tags` in its properties, as Obsidian has them. A nested tag like `#reading/next` is in `reading` too.

## What you can list

| Directive                        | Lists                                                        |
| -------------------------------- | ------------------------------------------------------------ |
| `List: folder: books`            | Notes in the `books` folder and the folders in it            |
| `List: folder: books/scifi`      | Notes in `books/scifi` and the folders in it                 |
| `List: tags: book`               | Notes tagged `#book` or with `book` in their `tags` property |
| `List: status: reading`          | Notes whose `status` property is `reading`                   |
| `List: tags: book order: rating` | Notes tagged `book`, sorted by their `rating` property       |

Any other property works the same way as `status`.

A `List:` without a property, like `List:` above a shopping list, is left as it is.

## Write out a base

Keep building your views in Obsidian's Bases and write their results into a note with a link to the base:

```md
List: [[Books.base]]
| name | author | rating |
| --- | --- | --- |
| [Piranesi](Books/Piranesi.md) | Susanna Clarke | 5 |
| [Dune](Books/Dune.md) | Frank Herbert | 4 |
```

That's the base's first view. Name another with `List: [[Books.base#Reading]]`. A table view is written as a table of its columns, headed by their display names, and other views as a list of links. Live Lists follows the view's filters, sort and limit, and the base's own filters. It writes the note again when you change the base.

Live Lists reads the filters people use most:

- `file.inFolder()`, `file.hasTag()`, `file.hasLink()` and `file.hasProperty()`
- comparisons like `status == "reading"` or `rating >= 4`
- dates like `file.mtime > now() - "1 week"` or `published >= date("2024-01-01")`
- methods like `file.path.contains("Books/")` or `file.name.endsWith("draft")`
- `&&`, `||` and `!`, and `and`, `or` and `not`

A filter it can't read yet, like a formula, shows a warning naming it. Formula columns are left out.

## Long lists

If you'd like a list's end marked so it never runs into the text below it, wrap `List:` in HTML comment syntax:

```md
<!-- List: folder: books -->
- [Dune](books/Dune.md)
- [Piranesi](books/Piranesi.md)
<!-- :List -->
```

## Why Live Lists

- **AI agents read it.** Claude Code, Cursor and other agents read your notes as files. With Live Lists they read your index and not a query they can't run
- **Git and GitHub show it.** A list in a repo reads the same on GitHub as it does in Obsidian, and changes to it show up in diffs
- **Any app shows it.** Other Markdown apps, static site generators and your computer's search all see real links, even without Live Lists installed
- **Nothing to maintain.** Your index notes and maps of content stay complete as your vault grows

### Live Lists or Bases

If you only ever read your notes in Obsidian then Bases is all you need. Use Live Lists when your notes are also read by agents, git or other apps. They work together: Live Lists writes out the bases you already have.

## Advanced Usage

Live Lists is also a part of [Raindown](https://community.obsidian.md/plugins/raindown), which outputs tables, tables of contents, embeds and charts into your notes too, and runs components written in Markdown, JavaScript or Ruby. **Raindown** does everything Live Lists does and more, so Live Lists turns itself off when Raindown's enabled.
