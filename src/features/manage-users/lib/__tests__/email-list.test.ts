import { describe, expect, it } from "vitest";
import { emailsWithoutAccount, parseEmailList } from "../email-list";
import { toManagedUser } from "../managed-user";

describe("parseEmailList", () => {
  it.each<[string, string, string[]]>([
    [
      "one per line",
      "ana@wri.org\nbo@gmail.com\n",
      ["ana@wri.org", "bo@gmail.com"],
    ],
    [
      "commas, semicolons, tabs and spaces",
      "ana@wri.org, bo@gmail.com;cy@example.org\tdi@example.org  ed@example.org",
      [
        "ana@wri.org",
        "bo@gmail.com",
        "cy@example.org",
        "di@example.org",
        "ed@example.org",
      ],
    ],
    [
      "names and angle brackets from a mail client",
      '"Lima, Ana" <ana@wri.org>; Bo Chen (bo@gmail.com)',
      ["ana@wri.org", "bo@gmail.com"],
    ],
    [
      "lower case, each once, in first-pasted order",
      "Bo@Gmail.com\nana@wri.org\nbo@gmail.com",
      ["bo@gmail.com", "ana@wri.org"],
    ],
    [
      "a full stop ending a sentence",
      "Please add ana@wri.org.",
      ["ana@wri.org"],
    ],
    ["nothing that looks like an email", "  \n Ana Lima, \n", []],
  ])("%s", (_, text, emails) => {
    expect(parseEmailList(text)).toEqual({ emails, glued: [] });
  });

  it("flags emails run together and does not guess where they split", () => {
    expect(
      parseEmailList("ana@wri.org\nalexa@mongabay.combhaktila@gmail.com")
    ).toEqual({
      emails: ["ana@wri.org"],
      glued: ["alexa@mongabay.combhaktila@gmail.com"],
    });
  });
});

describe("emailsWithoutAccount", () => {
  const users = [
    toManagedUser({ id: "1", email: "ana@wri.org", userType: "regular" }),
    toManagedUser({
      id: "2",
      email: "LPAUTRAT@KENEAMAZON.NET",
      userType: "regular",
    }),
  ];

  it("lists the emails no user has, in list order, whatever the case", () => {
    expect(
      emailsWithoutAccount(users, [
        "zed@example.org",
        "ana@wri.org",
        "lpautrat@keneamazon.net",
        "bo@gmail.com",
      ])
    ).toEqual(["zed@example.org", "bo@gmail.com"]);
  });
});
