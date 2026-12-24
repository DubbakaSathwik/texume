import { hint } from "@/lib/latex-hints";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ago } from "@/lib/ago";
import { ApiError } from "@/lib/api";
import { explain, hasCode } from "@/lib/errors";
import { checkSignIn } from "@/components/sign-in";
import { settingsProblem } from "@/lib/settings-check";
import { plain, sheetSections } from "@/lib/tex";
import { initials } from "@/components/account-menu";
import { checkProfile } from "@/screens/create-profile";
import { fileProblem } from "@/screens/templates";

const filled = readFileSync(new URL("./filled.tex", import.meta.url), "utf8");

describe("reading LaTeX back for the page picture", () => {
  it("finds the sections of a real filled template", () => {
    const sections = sheetSections(filled);
    expect(sections.map((s) => s.title)).toEqual(
      expect.arrayContaining(["Projects", "Experience", "Education", "Tech stack"]),
    );
    expect(sections.every((s) => s.lines.length > 0)).toBe(true);
    expect(sections[0]!.lines[0]!.text).toMatch(/^Weather Desk/);
  });
  it("ignores the preamble and returns nothing for an empty document", () => {
    expect(sheetSections(filled.split("\\section{Projects}")[0]!)).toEqual([]);
    expect(sheetSections("")).toEqual([]);
  });
  it("keeps escaped characters and drops markup", () => {
    expect(plain("C\\# \\& 50\\% of \\textbackslash{}x \\{ok\\}")).toBe("C# & 50% of \\x {ok}");
    expect(
      sheetSections("\\begin{document}\n\\section{A}\n\\entry{X \\{1\\}}{}{2026}")[0]!.lines,
    ).toEqual([{ text: "X {1}", date: "2026" }]);
  });
});

describe("build settings", () => {
  it("stops a build that would not work", () => {
    const check = (url?: string) => settingsProblem({ NEXT_PUBLIC_API_BASE_URL: url });
    expect(check("https://api.example.com")).toBe("");
    expect(check("http://localhost:8000")).toBe("");
    expect(check("same-origin")).toBe("");
    expect(check()).toMatch(/Missing/);
    for (const url of ["http://api.example.com", "https://api.example.com/", "api.example.com"])
      expect(check(url)).toMatch(/https/);
  });
});

describe("sign-in checks", () => {
  it("asks for a real email and a long enough new password", () => {
    expect(checkSignIn("signUp", " asha@example.com ", "long enough")).toEqual({});
    expect(Object.keys(checkSignIn("signUp", "asha", "short"))).toEqual(["email", "password"]);
    expect(checkSignIn("signIn", "asha@example.com", "short")).toEqual({}); // the server decides
    expect(checkSignIn("signIn", "asha@example.com", "").password).toMatch(/Enter/);
  });
});

describe("profile checks", () => {
  const good = {
    profile_name: "Dev",
    target_role: "",
    full_name: "Asha Rao",
    email: "asha@example.com",
    portfolio_url: "asha.example.com",
    github_url: "",
  };
  it("accepts a good profile", () => expect(checkProfile(good)).toEqual({}));
  it("names each problem", () => {
    expect(
      Object.keys(
        checkProfile({
          ...good,
          full_name: "  ",
          email: "asha@",
          github_url: "javascript:alert(1)",
        }),
      ).sort(),
    ).toEqual(["email", "full_name", "github_url"]);
  });
});

describe("small helpers", () => {
  it("explains problems in plain words", () => {
    const invalid = new ApiError(422, "invalid_request", "Check this.", { tex: "Too long" });
    expect(explain(invalid)).toBe("Check this. Too long.");
    expect(explain(new ApiError(429, "ai_limit", "Come back tomorrow."))).toBe(
      "Come back tomorrow.",
    );
    expect(explain(new TypeError("secret detail"))).not.toMatch(/secret/);
    expect(hasCode(new ApiError(409, "a", ""), "a", "b")).toBe(true);
  });
  it("says what common LaTeX errors mean", () => {
    expect(hint("Undefined control sequence.")).toMatch(/misspelt/);
    expect(hint("Misplaced alignment tab character &.")).toBe("Write \\& instead of &.");
    expect(hint("Something new")).toBe("");
  });
  it("checks template files", () => {
    expect(fileProblem({ name: "a.PDF", size: 10 })).toBe("");
    expect(fileProblem({ name: "a.docx", size: 10 })).toMatch(/PNG/);
    expect(fileProblem({ name: "a.png", size: 9e6 })).toMatch(/8 MB/);
    expect(fileProblem({ name: "a.png", size: 0 })).toMatch(/empty/);
  });
  it("says how long ago", () => {
    const at = (minutes: number) => ago(new Date(1e12 - minutes * 60_000).toISOString(), 1e12);
    expect([at(0), at(1), at(59), at(60), at(1440 * 2)]).toEqual([
      "just now",
      "1 minute ago",
      "59 minutes ago",
      "1 hour ago",
      "2 days ago",
    ]);
  });
  it("makes initials", () => {
    expect(["Asha Rao", "asha", "A B C", ""].map(initials)).toEqual(["AR", "A", "AC", ""]);
  });
});
