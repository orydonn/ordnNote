// Only an empty, closed fence is a query. Preserve any text inside code examples.
export const projectTasksBlock = "```project-tasks\n```";
export const isProjectTasksBlock = (text) =>
  /^```project-tasks[ \t]*\r?\n(?:[ \t]*\r?\n)*```[ \t]*\r?$/.test(text);

// Parse the extra inline syntax with Markdown, so examples in code and escapes stay literal.
export const extras = {
  defineNodes: ["WikiLink", "Highlight", "NoteTag"],
  parseInline: [
    {
      name: "NoteSyntax",
      before: "Link",
      parse(cx, ch, pos) {
        if (ch !== 91 && ch !== 61 && ch !== 35) return -1;
        if (ch === 35 && pos > cx.offset && !/\s/.test(cx.slice(pos - 1, pos))) return -1;
        const [kind, pattern] =
          ch === 91
            ? ["WikiLink", /^\[\[[^\[\]\n]+\]\]/]
            : ch === 61
              ? ["Highlight", /^==[^=\n]+==/]
              : ["NoteTag", /^#[\p{L}\p{N}_\/-]+/u];
        const m = pattern.exec(cx.slice(pos, Math.min(cx.end, pos + 1024)));
        return m ? cx.addElement(cx.elt(kind, pos, pos + m[0].length)) : -1;
      },
    },
  ],
};
