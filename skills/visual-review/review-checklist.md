# What to look for

Read the change with these five areas in mind, and the extra points after
them. Each item says where a finding belongs in the review (see
`review-format.md`): most become a **risk** on the step whose code shows the
problem; some go into the **test coverage** of a step, the **why**, or the
**risks of the whole change**.

Keep only findings that matter and that you checked against the surrounding
code. Leave out matters of taste and style nits; the project's linters and
style guide handle those.

## 1. Correctness

Does the code do what the change claims?

- Does it match the motivation: the PR description, the issue, the task?
- Are edge cases handled: empty, missing, zero, the boundaries of ranges?
- Are error paths handled, not only the happy path?
- Off-by-one errors, race conditions, state that can get out of sync?
- Did behavior change that callers rely on?

→ A **risk** on the step, with the input that breaks it and the fix.

## 2. Tests

Would the tests catch it if this code broke?

- Which tests cover the step, and do they test behavior rather than
  implementation details?
- Are the edge cases and error paths from above tested?
- For a bug fix: is there a test that failed before the fix?
- If you checked by experiment (in a separate worktree), which change to the
  code no test noticed?

→ The step's **test coverage**: the verdict, the tests by name, what is
missing, and whether that is acceptable here.

## 3. Readability and simplicity

Can another engineer follow the code without the author explaining it?

- Names that say what things are, and match the project's conventions.
- Straightforward control flow; no clever tricks that need a comment to decode.
- Could it be done with clearly less code? Does each abstraction earn its
  place, or is it generalizing before there is a second use?
- A new condition bolted onto an unrelated flow, or the same condition
  repeated in several places: a sign of a missing concept.
- Leftovers: unused code, compatibility shims, commented-out blocks.

→ A **risk** only when it will cause real trouble (bugs, a flow nobody can
follow); otherwise leave it out. For code that became unused, list it in a
risk and suggest removing it; don't decide that for the author.

## 4. Architecture

Does the change fit the system?

- Does it follow existing patterns, or bring a new one, and is that justified?
- Clean boundaries between modules; dependencies pointing the right way, no
  cycles.
- Duplication of an existing helper instead of using it.
- Feature-specific logic placed in a shared or general module.
- Does a refactor reduce complexity, or only move it? Count the concepts a
  reader must hold before and after.
- Type boundaries made explicit, rather than casts, `any` or silent fallbacks
  hiding an unclear rule.
- Does it grow an already large file instead of splitting it first?

→ A **risk** on the step, and **name the remedy**, not only the problem:
replace a chain of conditions with a model or dispatcher, merge duplicate
branches, separate orchestration from business logic, move feature logic to the
module that owns it, use the existing helper, make a type boundary explicit,
remove a wrapper that only adds indirection, split a large file. Prefer the
remedy that removes moving parts.

## 5. Security

Does the change open a hole?

- Input from users, files, other systems or the network is validated where it
  enters, and treated as untrusted afterwards.
- Authentication and authorization are checked where needed, including that
  users can only reach their own data.
- Queries are parameterized; output is encoded where it is rendered.
- Secrets stay out of code, logs and version control; error messages don't
  leak internals.
- New dependencies come from trusted sources and have no known
  vulnerabilities.

→ A **risk** on the step, with severity `critical` when it can be exploited.

## 6. Performance

Does the change make something slow or unbounded?

- Queries in loops (N+1), unbounded loops or fetches, missing pagination.
- Blocking work that should be asynchronous; large objects built in hot paths.
- In UIs, work repeated on every render.

→ A **risk** on the step. Quantify when you can ("one query per todo, so a
list of 500 todos makes 500 queries").

## Also check

**Size.** About 100 changed lines can be reviewed in one sitting, 300 is fine
for a single intention, 1000 or more is too large to review well. A change
that refactors and adds behavior at the same time is two changes. For a change
that is too large, add a **risk of the whole change** that says so and suggests
how to split it: a stack of smaller changes, by file group, shared code first,
or by feature slice.

**Dependencies.** For each added or upgraded dependency: is it needed, or does
the existing stack already do it? How big is it, is it maintained, what
license does it have? For upgrades, what does the changelog say changed? A
lockfile may go into `notReviewed`, but look at what the direct dependency
changes pull in. → A **risk** on the step that adds it, or of the whole change.

**The verification story.** What did the author run? Do the commits or the PR
say how the change was tested? For a UI change, is there a screenshot or a
manual check? → The **test coverage** of the steps it concerns.

## Credits

The areas and several questions above are adapted from the
`code-review-and-quality` skill in
[addyosmani/agent-skills](https://github.com/addyosmani/agent-skills),
Copyright (c) 2025 Addy Osmani, MIT License.
