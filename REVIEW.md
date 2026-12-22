# Review instructions

- A change that can leak a secret or personal data, break the published SDK API or package contents, weaken a security header, or leave a map or interface change inaccessible by keyboard or at WCAG 2.2 AA contrast is always Important.
- State a behaviour claim with file:line evidence.
- Say when a bug is part of a pattern that recurs elsewhere in the change.
- Skip lockfiles, generated code and anything CI already checks (lint, typecheck, tests, licence headers, prose, names).
- Style and naming are Nits, at most five.
