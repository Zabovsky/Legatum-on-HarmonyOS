# 2026-12-25: JavaScript `\b` does not see Cyrillic

- Cause: JavaScript `\b` is an ASCII word boundary (`[A-Za-z0-9_]`). A Russian token such as `из` is not a `\w` word, so `/\bиз\b/` never matches, even when the string is `7 из 5`.
- Evidence: `cappedGoalLabel('7 из 5')` rewrote the cap as `5 of 5` because the rewrite chose `из` only when `/\bиз\b/` matched. The match regex `(?:of|из)` already found the Russian separator; the later `\b` check threw it away.
- Change: detect a Russian goal count with the spaced token ` из `, not `\b`. Keep English `of` as the rewrite when the source used `of`.
