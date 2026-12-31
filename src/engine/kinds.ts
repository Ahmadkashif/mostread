/** The kinds of part a page can have. */
export const kinds = { H1: "Main heading", H2: "Heading 2", H3: "Heading 3", H4: "Heading 4", H5: "Heading 5", H6: "Heading 6", P: "Text", List: "List", Table: "Table", Figure: "Picture", Field: "Form field", Skip: "Decoration" } as const;
export type Kind = keyof typeof kinds;
