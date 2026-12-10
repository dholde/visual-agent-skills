# Visual Agent Skills

Agent skills with a browser UI.

Humans are now the bottleneck in software development. Agents write code in
minutes, and people need hours to read, check and approve it. Visual Agent
Skills is built to save that human time. It's a way to build agent skills that
show their results visually, so the information that matters is quick to take
in and act on.

This repo provides:

- **A generic skill runtime and a browser SDK** to build such skills on. The
  runtime is a small local server and command-line tool that runs on Node, Bun
  or Deno. The SDK lets a skill's web page load its data, save what the user
  does, and talk back to the agent.
- **Visual skills.** Currently there is one, `visual-review`: a semantic code
  review that walks you through a change step by step instead of file by file.
  You approve each part, comment on it and ask the agent questions right where
  the code is shown.

## Skills

| Skill | What it does |
|---|---|
| `visual-review` | Reviews a branch or pull request as a step-by-step tour you approve and comment on in the browser |

## Install

```
npx skills add dholde/visual-agent-skills
```

The installer asks which skills to add; `--skill visual-review` adds only that
one. This works with every agent the `skills` installer supports (Claude Code,
Codex, Cursor, opencode and more). The agent needs to run locally with shell
access, and one of Node 22+, Bun 1.2+ or Deno 2.0+ must be installed.

## visual-review

An agent skill for reviewing a branch or pull request in the browser. The agent
writes a structured review: a summary, the motivation, what changed, risks, and
a step-by-step tour where each step shows only the code it is about, with its
test coverage. You read it in a local web page, approve each part or comment
on it, ask the agent about anything, and send the finished review back to it.

**Find everything that matters at a glance on the overview:** summary,
motivation, what changed, the affected areas and every risk, most severe first.

![The overview of a review](docs/media/overview.gif)

**Jump from a major risk straight to its step** and to the code it is about.

![Opening the step of a critical risk from the overview](docs/media/risks.gif)

**Review the change step by step**, each step with only the code it is about:
approve each part, comment on it and move on.

![Reviewing a step of the semantic tour](docs/media/tour.gif)

**Ask the agent along the way**, right where the code is shown. It sees the
step, the part and its code, and answers in the page.

![Asking the agent about a risk](docs/media/chat.gif)

Ask your agent for a visual review of the current branch or a pull request, or
run `/visual-review`. It writes the review, opens it in your browser and waits
for your questions and your finished review.

Review files live in `.visual-review/<branch>/` in your repository:
`review.json` is meant to be committed with the branch; your approvals,
comments and chat stay on your machine.

## Develop

See `AGENTS.md` for the commands and `docs/decisions.md` for the design.

## License

MIT, see `LICENSE`. `skills/visual-review/review-checklist.md` adapts parts
of [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills)
(MIT), credited at its end.

The built skill (`skills/visual-review/vr.mjs` and `ui/`) bundles open source
libraries, syntax grammars and fonts under their own licenses (MIT, SIL Open
Font License and others). Their notices are in
`skills/visual-review/THIRD-PARTY-NOTICES.md`.
