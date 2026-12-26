const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");

const root = path.join(__dirname, "../..");
const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { cwd: root, encoding: "utf8" })
  .split("\n")
  .filter((f) => /\.(cjs|js|jsx|json|ya?ml|md|txt|example)$/.test(f) && f !== "package-lock.json")
  .filter((f) => fs.existsSync(path.join(root, f)));

// Returns "file:line" only, so a failure never prints the secret itself.
const find = (regex) =>
  files.flatMap((f) =>
    fs
      .readFileSync(path.join(root, f), "utf8")
      .split("\n")
      .flatMap((line, i) => (regex.test(line) ? [`${f}:${i + 1}`] : [])),
  );

describe("no secrets in the repo", () => {
  test("secret environment variables have no hardcoded fallback", () => {
    expect(find(/process\.env\.\w*(PASS|SECRET|EMAIL_USER|TOKEN)\w*\s*(\|\||\?\?)\s*["'`][^"'`]/)).toEqual([]);
  });

  test("no database URI carries real credentials", () => {
    expect(find(/mongodb(\+srv)?:\/\/(?!<|user(name)?:pass)[^\s"'`/@<]+:[^\s"'`/@<]+@/)).toEqual([]);
  });
});
