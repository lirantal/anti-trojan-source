---
"anti-trojan-source": patch
---

Accept `--file` as an alias of `--files`. It was silently ignored before, so a scan with `--file` exited 0 without checking any file.
