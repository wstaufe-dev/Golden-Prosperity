@AGENTS.md

# Claude-only notes

## Keep the claude.ai artifact up to date

Besides GitHub Pages, the game is published as a private claude.ai artifact:
https://claude.ai/artifact/J2KZPz6TT9BQPLArZJEoFF

After any change that affects the game, in addition to the steps in AGENTS.md:

1. `npm run build:artifact` (writes `dist-artifact/golden-prosperity.html`)
2. Republish that file to the artifact above (read it first if this
   conversation hasn't published or read it yet)

Do this without being asked, and tell the user it was updated.
