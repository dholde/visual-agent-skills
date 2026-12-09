# Visual Agent Skills

Agent skills with a browser UI. The agent does the work; you see it, steer it
and answer it in a local web page.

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
