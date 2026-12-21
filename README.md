# model-switch

A Claude Code mod that overrides the **model** (opus / sonnet / haiku) and **effort** (low / medium / high) on every request of the main conversation.

- `/switch` opens a pane with a button per model and effort level, plus Reset.
- `/switch sonnet high`, `/switch haiku`, `/switch reset` set it from the prompt.
- The status line shows the active override.

It rewrites each request through a `turn.step` hook. It does not change the session's own setting, so the app's model picker and `/model` keep showing the old model. Subagents are not affected.

## Install

At the prompt of a terminal session:

```
/plugin install model-switch --marketplace viper-trick/model-switch
```

From a shell:

```
claude plugin install model-switch --marketplace viper-trick/model-switch
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `viper-trick/model-switch`, then Add plugin.

The repository is private: it installs only for people who can read it on GitHub and whose machine holds a git credential for github.com (an SSH key, or `gh auth login` then `gh auth setup-git`).
