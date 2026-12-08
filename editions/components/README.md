# Components

Components are snippets of Markdown you repeat across notes and want to keep the same. Write a component once and give it different arguments in each note. Edit it and every copy updates, so you can change a layout, a callout or a block of boilerplate across your whole vault in one place.

![A Book component written once and used three times in a note](https://raw.githubusercontent.com/rainpour/obsidian-components/HEAD/images/1.png)

Use components for cards, callouts, disclaimers, headers, footers, navigation, project status, badges and any snippet you repeat across notes.

## Define a component

Run **New component** from the command palette. It makes a note in a `Components` folder which you rename to what it's for. A component's name starts with a capital letter and has no spaces.

For example, rename it to `Book` so it's at `Components/Book.md`, and write a template that finds a book's cover from its ISBN:

```md
---
rating: 0
---

![{title}|80](https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg)
★ {rating}/5 · **{title}**
```

Variables are lowercase or <abbr title="Lowercase with underscores instead of spaces">snake case</abbr> and surrounded by braces `{}`. Front matter properties of the same name give your variables default values.

## Use a component

In any note write the component's name followed by a `:` then any arguments like so:

```md
Book: title: Dune isbn: 9780441172719 rating: 5
```

The component will produce output beneath based on the template you defined:

```md
Book: title: Dune isbn: 9780441172719 rating: 5
![Dune|80](https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg)
★ 5/5 · **Dune**
```

Change a value and output is updated. Edit the `Book` component and every note that uses it is updated.

Variables work in the note too so you can do:

```md
---
rating: 4
---

Book: title: Dune isbn: 9780441172719 rating: {rating}
![Dune|80](https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg)
★ 4/5 · **Dune**
```

## Multi-line output

If your template contains any empty lines, for example...
```md
![{title}|80](https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg)
            <-- Empty line here.
★ {rating}/5 · **{title}**
```

...then the component needs to be used with HTML comment syntax so that the component can tell where its output starts and ends. So that multi-line output becomes:

```md
<!-- Book: title: Dune isbn: 9780441172719 rating: 5 -->
![Dune|80](https://covers.openlibrary.org/b/isbn/9780441172719-M.jpg)

★ 5/5 · **Dune**
<!-- :Book -->
```

## Why Components

- **Same output anywhere** - What a component writes is plain Markdown in your note. It reads the same on your phone and in other apps. It shows on GitHub and in search even without Components
- **No vendor lock-in** - Disable Components tomorrow and your notes are still functional
- **One place to change** - Edit a component once and every note that uses it updates
- **Works on mobile** - Components runs on desktop, Android, and iPhone and iPad from iOS 27

## Components compared to templates and embeds

Put simply, components are like embeds (`![[Footer]]`) that take arguments. They write their output into the note itself, so the note reads the same in any app and on GitHub.

- **Templates and Templater** set up a new note. They're copied in once, which is right for a daily note or a meeting note you don't want to change later. Use a component for a block inside notes that should look the same everywhere
- **Embeds** like `![[Footer]]` stay up to date but take no arguments. What they show isn't in the note itself
- **Dataview** stays up to date but needs a query or code. Its results only show inside Obsidian

## Templates

A component template (the `Book.md`) has an optional and additional template syntax available to it.

### Conditions and loops

A component can show a part only when a variable has a value:

```md
**{title}**<{ if: author }> by {author}<{ :if }>
```

An empty variable is false, so `Book: title: Dune` leaves the author out.

A component can repeat a part for each item in a list. Give the list in front matter:

```md
---
genres: [Science fiction, Classic]
---

**{title}**
<{ for: genre in: genres }>
- {genre}
<{ :for }>
```

Lists are only read from front matter for now. A list written in a note like `genres: [Drama]` is read as text.

### Slots

A slot shows content from the note inside the component. Put `<{ :slot }>` in the template where you want the content to go:

```md
---
rating: 0
---

![{title}|80](https://covers.openlibrary.org/b/isbn/{isbn}-M.jpg)
★ {rating}/5 · **{title}**

<{ :slot }>
```

Then use the component with `<{ }>` tags and write the content between them:

```md
<{ Book: title: 'Dune' isbn: '9780441172719' rating: 5 }>
Slow to start, *huge* by the end and worth every page.
<{ :Book }>
```

> **Note:** Now here's where things get weird. Notice that we're now using `<{ }>` syntax in a *note* rather than in a  *template*. The `<{ }>` will not output inline in to a page, it will only appear in HTML output/preview. Just FYI.

Text in `<{ }>` tags needs quotes, like `'Dune'`. A word without quotes is read as a variable.

Slots show in reading view and aren't written into the note. A component used like `Book:` or `<!-- Book: -->` has no slot, so `<{ :slot }>` shows nothing.

## Advanced usage

Components is also a part of [Raindown](https://community.obsidian.md/plugins/raindown), which also outputs tables, tables of contents, lists and charts into your notes and runs components written in JavaScript or Ruby. **Raindown** does everything Components does and more, so Components turns itself off when Raindown's enabled.
