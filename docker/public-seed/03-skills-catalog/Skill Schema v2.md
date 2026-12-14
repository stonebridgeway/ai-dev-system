# Skill Schema v2

The skill schema describes the instructions an agent needs to decide whether
to load a skill and how to apply it. Maintain the source `SKILL.md` with a
clear description, triggers and exclusions, an actionable procedure, and
verification steps. Keep generated cards and reports derived from the source.

Call `validate_skill_library` to check the catalogue. Review the quality score,
maturity, and trust separately. A high structural score does not establish that
a skill has been validated in a real task, and trust identifies provenance
rather than certifying safety.

Keep duplicate detection enabled when reviewing overlapping skills. Check the
reported candidates before deleting or consolidating anything, especially
upstream sources. Regenerate the registry after changing sources with
`rebuild_index`, then rerun the validation to confirm the findings.
