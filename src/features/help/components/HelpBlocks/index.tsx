import * as React from "react";

import { HiddenCaption, Note, Table, Terms, WideTable } from "./styles";

export { HelpLink, HelpList, HelpSteps } from "./styles";

type NoteProps = { tone?: "tip" | "warn"; children: React.ReactNode };

export const HelpNote: React.FunctionComponent<NoteProps> = ({ tone = "tip", children }) => (
  <Note $warn={tone === "warn"}>
    <strong>{tone === "warn" ? "Watch out:" : "Tip:"}</strong> {children}
  </Note>
);

type TableProps = {
  /** Read out by screen readers; the section heading does this job on screen. */
  caption: string;
  columns: string[];
  /** The first cell of each row is its heading. */
  rows: string[][];
};

/** Explicit roles keep this a table for screen readers when a phone stacks the cells. */
export const HelpTable: React.FunctionComponent<TableProps> = ({ caption, columns, rows }) => {
  const TableElement = columns.length > 2 ? WideTable : Table;
  return (
    <TableElement role="table">
      <HiddenCaption>{caption}</HiddenCaption>
      <thead role="rowgroup">
        <tr role="row">
          {columns.map((column) => (
            <th key={column} scope="col" role="columnheader">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody role="rowgroup">
        {rows.map(([heading, ...cells]) => (
          <tr key={heading} role="row">
            <th scope="row" role="rowheader">
              {heading}
            </th>
            {cells.map((cell, index) => (
              <td key={columns[index + 1]} role="cell" data-label={columns[index + 1]}>
                {cell}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </TableElement>
  );
};

type TermsProps = { terms: [term: string, meaning: string][] };

export const HelpTerms: React.FunctionComponent<TermsProps> = ({ terms }) => (
  <Terms>
    {terms.map(([term, meaning]) => (
      <React.Fragment key={term}>
        <dt>{term}</dt>
        <dd>{meaning}</dd>
      </React.Fragment>
    ))}
  </Terms>
);
