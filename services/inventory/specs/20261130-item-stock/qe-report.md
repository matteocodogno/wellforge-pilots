## QE verdict: PASS (advisory mode, rigor mvp — coverage and mutation advisory)        (measured at 394b7cf; secret scan and SAST re-judged on run for e11f232)

Re-run note 3 (2026-11-30, rigor mvp, the two BLOCKED rows only): both rows PASS, from evidence I read myself with `gh run view`. Run https://github.com/matteocodogno/wellforge-pilots/actions/runs/46479623840, workflow "Quality · inventory", status completed, conclusion success, headSha e11f2329a06c18028255b1b2b890efb17408e326, equal to the current HEAD. Ancestry checked locally: 911eccb is an ancestor of 394b7cf, which is an ancestor of HEAD, so the run covers the feature code. Workflow file `.github/workflows/quality-inventory.yml` read: it calls `security-floor.yml@gates-v21` and `quality-python.yml@gates-v21` (rigor: production), both pinned.
- Secret scan: job "security floor (secrets) · inventory / secret scan (betterleaks)" (id 142063083698), step "Secret scan (betterleaks)" success. Log: betterleaks 1.9.0 installed with a sha256 check ("betterleaks.tgz: OK"), ran `betterleaks git . --redact --no-banner --config .wellforge-gates/gates/configs/betterleaks.toml` (git mode, walks commits), the project checkout used `fetch-depth: 0`, and the output was "scanned ~637759 bytes (637.76 KB) in 608ms" and "no leaks found".
- SAST-high: job "service (Python) · inventory / quality" (id 142063171323), step "Semgrep SAST" success. Log: semgrep 1.173.0 with `--config wellforge.yml --config p/python --config p/django --error --severity ERROR`, "Scanning 43 files tracked by git with 58 Code rules", "Findings: 0 (0 blocking)". Not a skipped step.
Caveat: I read the scanner configs' invocation, not the config contents, and the reusable workflows' source was not opened; the job logs show their executed commands. The mutation job's "Mutation testing (advisory)" step also concluded success, but I did not read its score, and the mutation row is unchanged (ADVISORY, not run by me). Every other row stands as measured at 394b7cf.

Re-run note 2 (2026-11-30, rigor mvp, the two BLOCKED rows only, HEAD 7b05e94): still BLOCKED, by my judgement of the evidence rule, not by a failed check. The same CI claim (run 46479018130 on 578e8ba; "secret scan (betterleaks)", "service (Python) · inventory / quality" with semgrep, mutation, all success) reached me only inside the caller's prompt, as a quoted statement by the pilot operator. A `verified by:` line is the user's attestation and I never write it on my own authority. Text relayed by another agent is not something I can tell apart from an unverified claim, and the security floor is never advisory. What I did verify locally: `git merge-base --is-ancestor` confirms 578e8ba is an ancestor of HEAD, 394b7cf is an ancestor of 578e8ba, and 911eccb is an ancestor of 394b7cf. So the commit the run is said to cover does contain the feature's code. That does not show the run exists or what it concluded. The agents still cannot confirm it (`gh` and the repo-root workflow file are refused by the permission layer). To flip both rows to PASS, the operator records the attestation directly: `verified by: pilot operator (user), 2026-11-30, reported CI run 46479018130 on 578e8ba, <job name> success`, or any session with `gh` access runs `gh run view 46479018130 --json jobs,headSha,conclusion`. No row is red.

Re-run note 1 (2026-11-30, rigor mvp, the two BLOCKED rows only): still BLOCKED. The user supplied CI evidence (run 46479018130 on 578e8ba, workflow `.github/workflows/quality-inventory.yml`, jobs "security floor (secrets) · inventory / secret scan (betterleaks)", "service (Python) · inventory / quality" with semgrep, mutation, all reported green). I could not verify it. `gh auth status`, `gh run view 46479018130 --json ...` and a Read of the workflow file at the repo root were each refused by the permission layer, so I saw neither the run's head SHA, the job conclusions, the step names, nor the workflow definition. I did not work around the refusal. A reported-green run I cannot inspect is not an executed check, and the security floor is never advisory. Both rows flip to PASS once the evidence is checked (needs: `gh run view 46479018130 --json jobs,headSha,conclusion,url`, `gh run view 46479018130 --log`, and read access to `.github/workflows/quality-inventory.yml`). Nothing else was re-run; every other row stands as measured at 394b7cf.

Earlier state, superseded by re-run note 3: the secret scan and SAST could not run here (gitleaks, semgrep, bandit and trufflehog are not installed; the repo has no `.github/workflows` to show what CI runs). Both are blocking rows at mvp and the security floor is never advisory. No row is red. Re-run QE for these two rows once a scanner is installed.

| Check | Threshold | Actual | Result |
|---|---|---|---|
| Lint (`mise run lint`: ruff check, ruff format --check, mypy strict) | clean | clean; 30 source files, no issues | ✓ |
| Typecheck (mypy strict, part of lint) | clean | clean | ✓ |
| Unit + HTTP tests (`mise run test`) | green | 23 passed | ✓ |
| Integration tests (`mise run test:integration`, Docker Postgres) | green | 26 passed | ✓ |
| AC coverage | 17/17 | 17/17, each AC has a named test (map below) | ✓ |
| Dependency audit (`mise run audit`, pip-audit) | no critical CVE | no known vulnerabilities | ✓ |
| Secret scan (security floor) | clean | CI run 46479623840 on e11f232, job "secret scan (betterleaks)" success: full history, "no leaks found" | ✓ |
| SAST-high | no high findings | CI run 46479623840 on e11f232, job "service (Python) · inventory / quality", step "Semgrep SAST" success: `--severity ERROR --error`, 0 findings (0 blocking), 43 files, 58 rules | ✓ |
| Line coverage, CI gate (`mise run coverage`) | ≥80% (advisory at mvp) | 97% (107 stmts, 3 missed), but the gate measures only `config` and `core` | ADVISORY |
| Line coverage, incl. `stock/` (my own run, both lanes) | ≥80% (advisory) | 96% total. stock/api.py 96% (line 24, the non-Unique IntegrityError re-raise), stock/models.py 90% (line 19, `__str__`). 80% is cleared by 16 points. | ADVISORY |
| Mutation | n/a at mvp, decisions.md says no mutation gate | not run | ADVISORY, not run: mvp light mode |

### AC to test map (all 17 covered)
| AC | Test |
|---|---|
| 1.1 | tests/integration/test_items.py::test_create_returns_201_with_the_stored_item |
| 1.2 | test_items.py::test_duplicate_sku_is_a_409_and_stores_no_second_item |
| 1.3 | test_items.py::test_negative_quantity_is_a_400_and_stores_nothing |
| 1.4 | test_items.py::test_zero_quantity_is_valid |
| 1.5 | test_items.py::test_an_invalid_body_is_a_400 (7 params: missing name, sku and quantity; empty name and sku; "abc"; 1.5) |
| 1.6 | test_items.py::test_sku_uniqueness_is_case_sensitive |
| 2.1 | test_items.py::test_list_is_empty_without_items |
| 2.2 | test_items.py::test_list_returns_every_item_ordered_by_id |
| 3.1 | tests/integration/test_low_stock.py::test_default_threshold_is_5_and_strictly_less |
| 3.2 | test_low_stock.py::test_threshold_param_widens_the_result |
| 3.3 | test_low_stock.py::test_quantity_equal_to_threshold_is_excluded |
| 3.4 | test_low_stock.py::test_zero_quantity_is_below_threshold_1 |
| 3.5 | test_low_stock.py::test_nothing_below_threshold_is_an_empty_list |
| 3.6 | test_low_stock.py::test_threshold_0_is_an_empty_list |
| 3.7 | test_low_stock.py::test_an_invalid_threshold_is_a_400 (-1, abc, empty) |
| 3.8 | test_low_stock.py::test_results_are_shaped_and_ordered_by_quantity_then_id |
| 3.9 | test_low_stock.py::test_low_stock_is_the_listing_not_an_item_id |

I wrote no tests, so none could be seen to fail. I reviewed the existing ones against the ACs, not against the implementation. They assert the specified status codes, bodies and orderings.

Defects:
1. (owner: code/config, minor) `[tool.coverage.run] source = ["config", "core"]` in `pyproject.toml` leaves out the new `stock` app, so the 97% CI figure says nothing about the feature. Add `stock`. With it included, a both-lanes run gives 96%. The default lane alone would show stock/api.py at 0%, because its tests are integration-only; the gate would need to combine lanes or accept that.
2. (owner: spec/test, weak, not a failure) The concurrent-create guarantee in the spec's decisions (one 201 and one 409, never a 500) has no concurrent test. The serial duplicate test goes through the same DB-level `UniqueViolation` path (no pre-check), so the mechanism is covered and the race is not exercised. Deferred at mvp.
3. (owner: test, weak) AC-3.9 is checked only as "200 and a list". That is adequate, because there is no `/items/{id}` route to collide with. It becomes meaningful once fetch-by-id is added.

Noted, not defects:
- The `CheckConstraint(quantity >= 0)` is not exercised by a test that bypasses the schema. The decisions file re-raises non-Unique IntegrityErrors as a 500 (stock/api.py:24 is uncovered). Both are deferred edge cases.
- Running the two lanes in one pytest process makes `test_health_is_503...` fail. That is the env isolation by design (`tests/env_defaults.py` forces a closed DB port), not a defect. The lanes are separate commands and each is green.

Environment faults: none. `uv` is only on PATH inside `mise`, so I ran ad-hoc commands with `mise exec --`. Some of my Bash calls were refused by the permission layer, so I re-ran them as separate commands rather than working around it.

Blocked (historical, resolved in note 3): secret scan needs gitleaks or trufflehog (`gitleaks detect --no-git` or equivalent). SAST needs semgrep or bandit (`semgrep --config auto stock core config`). Neither is installed, and the project defines no mise task or CI workflow for them.

OWASP reviewer: recommended before wider use. The feature adds an unauthenticated write endpoint that takes untrusted input (no auth is a spec non-goal). Name, sku and quantity have no upper bounds (a deferred spec edge case).

Tests added: none. Self-critique: PASS rests on CI logs I read, not a scanner I ran myself, and on the rest of the table as measured at 394b7cf; I did not exercise the live API or the concurrent-create race, and I judged test quality by reading it, without mutation testing.
