# Security

## Report a vulnerability

Use GitHub's private reporting. Open the repository's **Security** tab and choose [**Report a vulnerability**](https://github.com/ace071203/toolcall-triage/security/advisories/new). You need a GitHub account. Do not post details in a public issue.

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
