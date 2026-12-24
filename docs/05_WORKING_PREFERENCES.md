# Working preferences

How the developer wants Claude to work in this lab, gathered from the sessions so far. Decisions about the repo and the tools are in [01_DECISIONS.md](01_DECISIONS.md); this file is about style and communication.

## 1. Documentation

1. Document everything, including the open points. Every project README ends with numbered **Open items** (2026-11-25).
2. Follow the existing doc structure, or adjust it, rather than starting a parallel one (2026-11-25).
3. Say what is estimated, proposed or assumed, and where numbers came from (photos, a web chat, a measurement).

## 2. Design and DIY work

1. DIY projects must still look good; prefer solutions that need only common tools, and say which tools a step needs (2026-11-29).
2. Explain trade-language terms the first time they appear, for example German Baumarkt terms (Leimholzplatte, 3-Schichtplatte, Zuschnitt), with a short meaning (2026-11-29).
3. Structural answers come with the numbers behind them (span, load, sag) and a clear recommendation.
4. The design stays open until the developer closes it: record proposals as proposals.

## 3. Tools

1. Use what already works out of the box (Bonsai, IfcOpenShell's tools such as ifc5d, IfcClash, ifcdiff, IfcTester, Bonsai drawings and sheets, Blender) before writing lab code. Write code only for what no tool does, or as thin glue between tools; check first, and say which tool was considered and why it didn't do (2026-12-24).

## 4. Git and privacy

1. No Claude co-author or attribution lines, ever (decision A5).
2. The repo is public: check every tracked change for names, addresses and districts before committing (decision A3).
3. Ask before committing and pushing; show what changes first.
