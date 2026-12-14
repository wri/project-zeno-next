import { useState } from "react";
import {
  Button,
  Dialog,
  Field,
  Portal,
  Text,
  Textarea,
} from "@chakra-ui/react";
import { emailsLabel, formatCount } from "../lib/format";
import { parseEmailList } from "../lib/email-list";

/** The dialog's body; it mounts on each open, so the text starts fresh. */
function EmailListForm({
  emails,
  onApply,
}: {
  emails: string[];
  onApply: (emails: string[]) => void;
}) {
  const [text, setText] = useState(emails.join("\n"));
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
          {emailsLabel(count)} found
        </Text>
        {parsed.glued.length > 0 && (
          <Text fontSize="sm" color="fg.warning">
            {parsed.glued.length === 1
              ? "1 piece has"
              : `${formatCount(parsed.glued.length)} pieces have`}{" "}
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
          Filter by {emailsLabel(count)}
        </Button>
      </Dialog.Footer>
    </>
  );
}

/** Paste a list of emails; the table then shows only those users. */
export function EmailListDialog({
  open,
  emails,
  onApply,
  onClose,
}: {
  open: boolean;
  emails: string[];
  onApply: (emails: string[]) => void;
  onClose: () => void;
}) {
  return (
    <Dialog.Root
      open={open}
      onOpenChange={({ open }) => {
        if (!open) onClose();
      }}
      lazyMount
      unmountOnExit
    >
      <Portal>
        <Dialog.Backdrop />
        <Dialog.Positioner>
          <Dialog.Content>
            <Dialog.Header>
              <Dialog.Title>Find users by email</Dialog.Title>
            </Dialog.Header>
            <EmailListForm emails={emails} onApply={onApply} />
          </Dialog.Content>
        </Dialog.Positioner>
      </Portal>
    </Dialog.Root>
  );
}
