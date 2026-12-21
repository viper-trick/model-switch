# model-switch

A Claude Code mod. Claude recommends a model (opus / sonnet / haiku) and an effort level (low / medium / high / xhigh / max) for what you are asking: at the start of a conversation, when the topic changes, or when something important comes up.

When the recommendation differs from your current setup, a one-click button appears under it, e.g. **Switch to Opus | high**. Clicking it switches the session's model and effort through the app's `set_session_model` and `set_session_effort`. No button means you are already on the right setup.

The app may still ask you to approve the switch, for example when moving to a more expensive model.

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

Works in the Claude desktop app's Code tab, where the session-management tools exist.
