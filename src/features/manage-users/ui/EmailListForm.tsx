import { useState } from "react";
import { Button, Dialog, Field, Text, Textarea } from "@chakra-ui/react";
import { countLabel } from "../lib/format";
import { parseEmailList } from "../lib/email-list";

/** The body of the paste-emails dialog; it mounts on each open, so the text starts fresh. */
export function EmailListForm({
  emails,
  onApply,
}: {
  emails: string[];
  onApply: (emails: string[]) => void;
}) {
  const [text, setText] = useState(() => emails.join("\n"));
  const parsed = parseEmailList(text);
  const count = parsed.emails.length;

  return (
    <>
      <Dialog.Body display="flex" flexDirection="column" gap={3}>
        <Field.Root id="email-list-text">
          <Field.Label>Emails</Field.Label>
          <Textarea
            autoFocus
            rows={10}
            fontFamily="mono"
            fontSize="sm"
            placeholder={"ana@example.org\nbo@example.org"}
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <Field.HelperText>
            One per line, or separated by commas, semicolons or spaces.
          </Field.HelperText>
        </Field.Root>
        <Text fontSize="sm" aria-live="polite">
          {countLabel(count, "email")} found
        </Text>
        {parsed.glued.length > 0 && (
          <Text fontSize="sm" color="fg.warning">
            {countLabel(parsed.glued.length, "piece has", "pieces have")}{" "}
            several emails run together. Put each email on its own line:{" "}
            <Text as="span" fontFamily="mono" wordBreak="break-all">
              {parsed.glued[0]}
            </Text>
          </Text>
        )}
      </Dialog.Body>
      <Dialog.Footer>
        {emails.length > 0 && (
          <Button variant="ghost" mr="auto" onClick={() => onApply([])}>
            Clear list
          </Button>
        )}
        <Dialog.ActionTrigger asChild>
          <Button variant="outline">Cancel</Button>
        </Dialog.ActionTrigger>
        <Button
          colorPalette="primary"
          disabled={count === 0}
          onClick={() => onApply(parsed.emails)}
        >
          Filter by {countLabel(count, "email")}
        </Button>
      </Dialog.Footer>
    </>
  );
}
