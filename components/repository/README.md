# Components

Reusable templates for your notes that stay up to date. Write a component once in Markdown and give it different arguments in each note. Edit it and every note that uses it updates.

Components are like templates with variables that don't go stale. A normal template is copied into a note once and never changes again. A component keeps its output in sync with its template, so you can change a layout, a callout or a block of boilerplate across your whole vault in one place.

Use components for book and movie cards, people and contact cards, meeting headers, project status blocks, callouts, badges, footers and any snippet you repeat across notes.

## Define a component

Run **New component** from the command palette. It makes a note in a `Components` folder which you rename to what it's for, like `BookCard`. A component's name starts with a capital letter and has no spaces.

Write the component as a note with default values in front matter:

```md
---
rating: 0
---

**{title}** · {rating}/5
```

Variables are a lowercase or snake case word surrounded by braces `{}`. Front matter properties give them default values.

## Use a component

In any note write the component's name followed by a `:` then any arguments like so:

```md
BookCard: title: Dune rating: 5
```

The component will produce output beneath based on the template you defined:

```md
BookCard: title: Dune rating: 5
**Dune** · 5/5
```

Change a value and output is updated. Edit the `BookCard` component and every note that uses it is updated.

## Multi-line output

If your template contains any empty lines, for example...
```
**{title}**
            <-- Empty space here.
{rating}/5
```

...then the component needs to be used with HTML comment syntax so that the component can tell where its output starts and ends. So that multi-line output becomes:

```md
<!-- BookCard: title: Dune rating: 5 -->
**Dune**

5/5
<!-- :BookCard -->
```

## Conditions and loops

A component can show a part only when a variable has a value:

```md
**{title}**<{ if: author }> by {author}<{ :if }>
```

An empty variable is false, so `BookCard: title: Dune` leaves the author out.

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

## Why Components

- **It's plain Markdown.** What a component writes is in your note. It reads the same on your phone and in other apps. It shows on GitHub and in search even without Components
- **No code.** A component is a note. There's no scripting or template language to learn
- **One place to change.** Edit a component once and every note that uses it updates
- **Works on mobile.** Components runs on desktop, iPhone, iPad and Android

## Components compared to templates

Obsidian's core Templates plugin and Templater insert a template into a note once. After that the note and the template are separate and editing the template changes nothing. Components keeps each note linked to its component. It's closer to transclusion or an embed, except the output is real Markdown saved in the note rather than a view of another file.

Use a template for a note's starting structure. Use a component for a block that should look the same everywhere it's used.

## Advanced usage

Components is part of [Raindown](https://raindown.dev), which also outputs tables, tables of contents, lists and charts into your notes and runs components written in JavaScript or Ruby. **Raindown** does everything Components does and more, so Components turns itself off when Raindown's enabled.
