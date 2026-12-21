# Security

## Report a vulnerability

**A private reporting channel is not active yet.** The maintainer plans to enable GitHub private vulnerability reporting when the repository becomes public.

- If the repository's **Security** tab shows **Report a vulnerability**, the channel is active. Use it.
- If that button is missing, open an issue that says only that you have a security report. Do not include details, a proof of concept or affected data. Wait until a private channel is available.

There is no guaranteed response time. Only the latest release receives fixes.

## What counts

- A request to anything other than the `127.0.0.1` port given to `doctor`
- Execution of a returned tool call
- Response content, credentials, model names or paths in a bundle, report or error message
- Overwriting an existing file, or writing outside the `--out` folder
- A crafted bundle or response that hangs the CLI or uses unbounded memory

A wrong diagnosis is an ordinary bug. Use the bug report template for that.

## What the tool does not protect against

The local server you test may log or forward requests. Your shell may keep the command line. Read any file before you share it.
