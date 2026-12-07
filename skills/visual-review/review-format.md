# How to write the draft

The draft is one JSON file, `.visual-review/<branch>/draft.json`. It holds the
meaning of the review; `vr build` checks it against the change and adds
everything that comes from git. Write it for a reviewer who knows the codebase
but not this change.

## The shape

```json
{
  "schemaVersion": 1,
  "author": { "agent": "Claude Code", "model": "claude-opus-5-5" },
  "title": "Serve todos from the database",
  "summary": "Users and todos move from in-memory arrays into PostgreSQL. Settings come from environment variables.",
  "motivation": {
    "text": "Every restart lost all data, and host and port were hard-coded.",
    "inferred": false
  },
  "labels": [
    { "id": "config", "name": "config", "description": "Settings and how they are read" },
    { "id": "storage", "name": "storage", "description": "Repositories and SQL" }
  ],
  "changes": [
    { "text": "Reads server and database settings from the environment.", "labels": ["config"] },
    { "text": "Stores users and todos in the database, behind two repositories.", "labels": ["storage"] }
  ],
  "risks": [
    {
      "severity": "required",
      "text": "Existing deployments must set DATABASE_URL, or the server won't start. Mention it in the release notes."
    }
  ],
  "diagram": {
    "title": "How a request reaches the database",
    "nodes": [
      { "id": "handle-request", "label": "handleRequest()", "change": "unchanged" },
      { "id": "todo-repository", "label": "TodoRepository", "change": "added", "step": "add-repositories" }
    ],
    "edges": [{ "from": "handle-request", "to": "todo-repository", "label": "todo id" }]
  },
  "steps": [
    {
      "id": "add-repositories",
      "title": "Add the repositories",
      "summary": "UserRepository and TodoRepository run the SQL and turn rows into typed objects.",
      "before": "Users and todos lived in arrays in routes.ts.",
      "after": "They are read from and written to the users and todos tables.",
      "why": "Keeping SQL in two small classes keeps the request handlers free of queries.",
      "testCoverage": {
        "verdict": "insufficient",
        "text": "No test runs the queries or the row mapping. They are the core of the change, so tests against a test database are needed."
      },
      "labels": ["storage"],
      "anchors": [
        { "file": "src/repositories.ts", "lines": { "start": 1, "end": 48 }, "note": "The row types and UserRepository." },
        { "file": "src/repositories.ts", "lines": { "start": 50, "end": 126 }, "note": "TodoRepository with list, create and complete." }
      ],
      "risks": [
        {
          "severity": "critical",
          "text": "complete() updates by id only, so any logged-in user can complete another user's todo by guessing its id. Pass the user id and add \"and user_id = $2\" to the update.",
          "anchor": 1
        }
      ]
    }
  ],
  "notReviewed": [
    { "file": "package-lock.json", "reason": "Lockfile, follows package.json" }
  ]
}
```

`diagram`, `risks`, `notReviewed`, a step's `before`, `after`, `labels` and
`risks` may be left out. Everything else is required.

## Field by field

**`author`**: your product name and, if you know it, your model id.

**`title`**: the change in a few words, as an imperative ("Serve todos from the
database").

**`summary`**: one or two sentences on what the whole change does.

**`motivation`**: why the change is needed. Take it from what is written down:
the pull request description, commit messages, a linked issue. Set `inferred`
to `true` when you could only conclude it from the code; the reviewer then
sees that it is your reading, not the author's.

**`labels`**: the components, layers or features the change touches, usually
two to five. `id` is kebab-case; `name` is shown on the label; `description`
says what it groups.

**`changes`**: the points of "What changed", one sentence each, each with the
labels it concerns. Three to six points for a typical change.

**`risks`** (top level): risks of the change as a whole, such as a needed
migration, a breaking API, a new required setting, or a change too large to
review well. A risk that sits in one step's code belongs to that step instead;
write each risk once. Each has a `severity` and a `text`, written like step
risks (see below).

**`steps`**: the semantic tour. One step per intention of the change, in the
order a reader can follow: foundations before what builds on them. Typically
four to eight steps; let the change decide and don't pad or merge.

- `id`: kebab-case, describing the intention (`add-repositories`). Keep ids the
  same when you rewrite a review of the same change: the reviewer's approvals
  and comments belong to them.
- `title`: short and imperative.
- `summary`: what this step changes, in one or two sentences.
- `before` / `after`: how the code behaved before and after, one or two
  sentences each.
- `why`: why this step was done this way, in one or two sentences. If it simply
  serves the motivation, say what it enables ("Needed so the handlers can use
  the repositories from step 5").
- `testCoverage`: your assessment of the tests for this step. `verdict` is
  `sufficient`, `insufficient` or `not-applicable` (docs, comments, templates,
  the tests themselves). The `text` names the tests that cover the step and
  what they check, says what is missing, and whether that is acceptable here.
  If you ran the tests or tried an experiment (see `SKILL.md`, step 2), say
  what you found: "Inverting the owner check in complete() leaves all tests
  green."
- `labels`: ids from the top-level `labels`.
- `anchors`: where the step's code is. Never copy code; point at it.
  - `file`: the path exactly as the diff names it (the old path for a deleted
    file).
  - `lines`: `start` and `end`, 1-based line numbers **in the new file**, inside
    the changed hunks (unchanged context lines next to changes are fine). Leave
    `lines` out to show all changes of the file; do that for added, deleted and
    binary files and for small files.
  - `note`: one sentence on what these lines do in this step. When a step has
    several anchors, each note says why that place changed.
- `risks`: problems the reviewer should look at closely in this step (see
  `review-checklist.md`). `anchor` is the index (from 0) of the step's anchor
  that shows the problem.
  - `severity`: `critical` when it must be fixed before merging (an
    exploitable security hole, data loss, broken functionality); `required`
    when it should be fixed before merging; `consider` for a worthwhile
    suggestion that is not required. Be honest in both directions: don't
    downgrade a real bug, don't inflate a preference. The UI shows critical
    risks first and most prominently.
  - `text`: what goes wrong, when, and what it leads to, as concretely as you
    can ("any logged-in user can complete another user's todo by guessing its
    id"), then how to fix it, naming the remedy for structural problems. If
    the problem already exists on the base branch and the change only touches
    it, say so, and use `consider` unless the change makes it worse.

  Leave out style nits and remarks without a consequence.

**`diagram`**: how the pieces of the change connect, read left to right: the
functions, classes, modules or commands it adds or changes and the unchanged
ones it plugs into. Four to ten nodes; leave out helpers.

- A node's `label` is the name as written in the code; `change` is `added`,
  `modified`, `removed` or `unchanged`; `step` is the id of the step that
  makes the change (leave it out for unchanged nodes).
- An edge joins two node ids; its `label` says what passes, in a few words.
- Leave the diagram out when the change has no flow, e.g. documentation only.

**`notReviewed`**: changed files that no step covers on purpose: lockfiles,
generated files, snapshots, vendored code. Give a short reason. Their content
is left out of the review.

## Rules `vr build` checks

- Every changed file is in a step's anchors or in `notReviewed`, not both.
- Every anchor points at lines that are part of the diff.
- Ids are kebab-case and step ids are unique; labels, the anchors of step risks and
  diagram references point at things that exist.

When it reports problems, fix exactly those and build again.
