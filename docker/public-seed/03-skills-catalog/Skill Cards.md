# Skill Cards

Skill cards are short, generated summaries for routing work to a small set
of skills. A card describes when to use a skill, its group, provenance, and
quality signals. The source `SKILL.md` is the authoritative procedure.

1. Call `recommend_skills` with the task and project context.
2. Use `read_skill_card` to inspect a recommended skill's summary.
3. Use `read_skill` to load the full instructions for each skill you select.

To update the routing material after changing a source, run `rebuild_index`.
It regenerates the cards and registries, so update the source rather than
editing a generated card. See [[03-skills-catalog/Skill Schema v2|Skill Schema v2]]
to review quality findings and duplicate candidates.
